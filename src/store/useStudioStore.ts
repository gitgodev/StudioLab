import { create } from 'zustand';
import { produce } from 'immer';
import { audioEngine } from '../audio/engine';
import { createDemoSession } from '../audio/demo';
import { renderProjectToWav, sanitizeFilename } from '../audio/render';
import { computePeaksFromAudioBuffer, encodePcm16Wav } from '../audio/wav';
import { compRangeFromPlaylist, repackClips } from '../lib/arrange';
import { clearRange, duplicateClip, splitClipAt } from '../lib/clipOps';
import { makeMidiNote } from '../lib/midi';
import {
  planLoopRecordSegments,
  sliceAudioBuffer,
} from '../lib/loopRecord';
import { midiInput } from '../lib/midiInput';
import { getTempoAt } from '../lib/tempo';
import {
  clamp,
  createEmptyProject,
  createInstrumentTrack,
  createMidiClip,
  createPlaylist,
  createTrack,
  defaultInstrument,
  findClip,
  findClipAtTime,
  getActivePlaylist,
  getArrangementEnd,
  getBarSeconds,
  getGridSeconds,
  getTimelineDuration,
  INSTRUMENT_INFO,
  migrateProject,
  normalizeClipFades,
  snapTime,
  summarizeProject,
  uid,
} from '../lib/project';
import {
  deleteProjectFromDb,
  getBlob,
  getProjectFromDb,
  listProjects,
  putBlob,
  putProject,
} from '../storage/db';
import {
  TRACK_COLORS,
  type Asset,
  type BottomPanel,
  type Clip,
  type EditMode,
  type InstrumentSettings,
  type InstrumentType,
  type Marker,
  type MidiDeviceInfo,
  type MidiNote,
  type Project,
  type ProjectSummary,
  type RangeSelection,
  type ReturnTrack,
  type RightTab,
  type SaveStatus,
  type SelectedClip,
  type SnapDivision,
  type SpotTarget,
  type TempoEvent,
  type Theme,
  type TimeDisplay,
  type Toast,
  type Tool,
  type Track,
  type TrackEffects,
} from '../types';

const MAX_HISTORY = 50;
const DEMO_ID = 'demo-neon-afterglow';

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let initPromise: Promise<void> | null = null;

let mediaRecorder: MediaRecorder | null = null;
let recordedChunks: BlobPart[] = [];
let recordStream: MediaStream | null = null;
let recordStartPosition = 0;
let recordTrackId: string | null = null;
let recordPlaylistId: string | null = null;
let recordLoop: { start: number; end: number } | null = null;
let recordingCounter = 0;

interface PendingMidiInput {
  pitch: number;
  velocity: number;
  startPos: number;
  passIndex: number;
}

interface MidiRecordingState {
  trackId: string;
  playlistId: string | null;
  clipId: string | null;
  clipStart: number;
  loop: { start: number; end: number } | null;
  pending: Map<number, PendingMidiInput>;
  passIndex: number;
  lastPos: number;
  /** Notes collected per loop pass while loop-recording (flushed into take playlists on stop). */
  passNotes: Map<number, MidiNote[]>;
}

let midiRec: MidiRecordingState | null = null;
const liveNoteTargets = new Map<number, string>();

function nextNumberedName(names: string[], prefix: string): string {
  let highest = 0;
  const pattern = new RegExp(`^${prefix} (\\d+)$`);
  for (const name of names) {
    const match = name.match(pattern);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${prefix} ${highest + 1}`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function initialTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light'
    ? 'light'
    : 'dark';
}

function selectionAfter(
  project: Project,
  selectedTrackId: string | null,
  selectedClip: SelectedClip | null,
): Pick<StudioState, 'selectedTrackId' | 'selectedClip'> {
  const clipStillExists = selectedClip ? findClip(project, selectedClip) : null;
  if (clipStillExists) {
    return { selectedTrackId: selectedClip!.trackId, selectedClip };
  }
  const trackExists =
    selectedTrackId !== null && project.tracks.some((track) => track.id === selectedTrackId);
  return {
    selectedTrackId: trackExists ? selectedTrackId : (project.tracks[0]?.id ?? null),
    selectedClip: null,
  };
}

function findDraftPlaylist(
  draft: Project,
  trackId: string,
  playlistId: string,
) {
  const track = draft.tracks.find((t) => t.id === trackId);
  const playlist = track?.playlists.find((p) => p.id === playlistId);
  return { track, playlist };
}

function findDraftTrack(draft: Project, trackId: string) {
  return draft.tracks.find((t) => t.id === trackId);
}

function selectedMessage(
  selectedTrackId: string | null,
  project: Project,
  groupName: string,
): string {
  const track = selectedTrackId
    ? project.tracks.find((item) => item.id === selectedTrackId)
    : undefined;
  return track
    ? `${groupName} created — “${track.name}” assigned`
    : `${groupName} created`;
}

export interface StudioState {
  // Session + library
  project: Project | null;
  library: ProjectSummary[];
  libraryLoaded: boolean;
  opening: boolean;
  saveStatus: SaveStatus;

  // History + gesture handling
  past: Project[];
  future: Project[];
  gestureBase: Project | null;

  // Selection + tools
  selectedTrackId: string | null;
  selectedClip: SelectedClip | null;
  selectedNoteId: string | null;
  spotDialog: SpotTarget | null;
  rangeSelection: RangeSelection | null;
  tool: Tool;
  editMode: EditMode;
  snapDivision: SnapDivision;
  pxPerSec: number;
  followPlayhead: boolean;
  timeDisplay: TimeDisplay;
  metronome: boolean;
  automationOpen: boolean;
  bottomPanel: BottomPanel | null;
  musicalTyping: boolean;
  keyboardOctave: number;
  midiEnabled: boolean;
  midiInputs: MidiDeviceInfo[];
  rightOpen: boolean;
  rightTab: RightTab;
  theme: Theme;
  toast: Toast | null;

  // Transport
  playhead: number;
  isPlaying: boolean;
  isRecording: boolean;
  isExporting: boolean;

  // Library actions
  initLibrary: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  ensureDemoSession: () => Promise<string | null>;
  createNewProject: () => Promise<string | null>;
  openProject: (id: string) => Promise<boolean>;
  closeProject: () => Promise<void>;
  deleteProject: (id: string) => Promise<void>;

  // Document + history
  mutate: (recipe: (draft: Project) => void) => void;
  beginGesture: () => void;
  updateLive: (recipe: (draft: Project) => void) => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  saveNow: () => Promise<void>;
  updateTitle: (title: string) => void;
  updateBpm: (bpm: number) => void;
  updateTimeSignature: (num: number, den: number) => void;
  updateKey: (key: string) => void;
  addTempoEventAtPlayhead: () => void;
  updateTempoEvent: (id: string, bpm: number) => void;
  removeTempoEvent: (id: string) => void;
  setMasterGain: (db: number) => void;
  toggleLimiter: () => void;

  // Transport + UI
  play: () => Promise<void>;
  pause: () => Promise<void>;
  togglePlay: () => Promise<void>;
  returnToStart: () => Promise<void>;
  toggleCycle: () => void;
  toggleMetronome: () => void;
  toggleMusicalTyping: () => void;
  shiftKeyboardOctave: (delta: number) => void;
  enableMidiInputs: () => Promise<void>;
  liveNoteOn: (pitch: number, velocity?: number) => void;
  liveNoteOff: (pitch: number) => void;
  setPlayhead: (time: number) => void;
  setTool: (tool: Tool) => void;
  setEditMode: (mode: EditMode) => void;
  setSnapDivision: (division: SnapDivision) => void;
  setTimeDisplay: (display: TimeDisplay) => void;
  setTheme: (theme: Theme) => void;
  setPxPerSec: (value: number) => void;
  zoomBy: (factor: number) => void;
  fitProjectToView: () => void;
  toggleFollowPlayhead: () => void;
  toggleAutomationOpen: () => void;
  openBottomPanel: (panel: BottomPanel) => void;
  closeBottomPanel: () => void;
  toggleMixerPanel: () => void;
  openPianoRoll: (trackId: string, playlistId: string, clipId: string) => void;
  openCompPanel: (trackId?: string) => void;
  openSpotDialog: (target: SpotTarget) => void;
  closeSpotDialog: () => void;
  spotClipTo: (target: SpotTarget, time: number) => void;
  openRightTab: (tab: RightTab) => void;
  closeRight: () => void;
  setRangeSelection: (range: RangeSelection | null) => void;
  selectTrack: (trackId: string) => void;
  selectClip: (trackId: string, playlistId: string, clipId: string) => void;
  clearSelection: () => void;
  showToast: (message: string, tone?: Toast['tone']) => void;
  dismissToast: () => void;

  // Tracks + playlists
  addTrack: () => void;
  addInstrumentTrack: (instrumentType: InstrumentType) => void;
  renameTrack: (trackId: string, name: string) => void;
  setTrackColor: (trackId: string, color: string) => void;
  setTrackGain: (trackId: string, db: number) => void;
  setTrackPan: (trackId: string, pan: number) => void;
  toggleMute: (trackId: string) => void;
  toggleSolo: (trackId: string) => void;
  toggleArm: (trackId: string) => void;
  setTrackOutput: (trackId: string, output: string) => void;
  toggleTrackEffect: (trackId: string, key: 'eqEnabled' | 'compEnabled') => void;
  setTrackEffectParams: (trackId: string, patch: Partial<TrackEffects>) => void;
  deleteTrack: (trackId: string) => void;
  duplicateTrack: (trackId: string) => void;
  setBusGain: (busId: string, db: number) => void;
  setTrackInstrumentType: (trackId: string, type: InstrumentType) => void;
  setTrackInstrumentParams: (
    trackId: string,
    patch: Partial<InstrumentSettings>,
  ) => void;

  setSendGain: (trackId: string, sendId: string, db: number) => void;
  setSendPreFader: (trackId: string, sendId: string, preFader: boolean) => void;
  setReturnGain: (returnId: string, db: number) => void;
  setReturnParam: (
    returnId: string,
    patch: Partial<ReturnTrack['params']>,
  ) => void;

  addVcaGroup: () => void;
  renameVcaGroup: (vcaId: string, name: string) => void;
  deleteVcaGroup: (vcaId: string) => void;
  setVcaGain: (vcaId: string, db: number) => void;
  assignTrackToVca: (trackId: string, vcaId: string | null) => void;

  // MIDI notes (piano roll)
  addMidiNote: (
    target: SelectedClip,
    pitch: number,
    start: number,
    duration: number,
    velocity?: number,
  ) => void;
  patchNote: (
    target: SelectedClip,
    noteId: string,
    patch: Partial<Pick<MidiNote, 'pitch' | 'velocity' | 'start' | 'duration'>>,
  ) => void;
  selectNote: (noteId: string | null) => void;
  deleteNote: (target: SelectedClip, noteId: string) => void;
  deleteSelectedNote: () => void;
  quantizeSelectedNotes: () => void;
  transposeSelectedNotes: (semitones: number) => void;

  // Take comping
  createCompPlaylist: (trackId: string) => void;
  createTakePlaylist: (trackId: string) => void;
  compFromTake: (
    trackId: string,
    sourcePlaylistId: string,
    start: number,
    end: number,
  ) => void;
  eraseCompRange: (trackId: string, start: number, end: number) => void;

  setActivePlaylist: (trackId: string, playlistId: string) => void;
  addPlaylist: (trackId: string) => void;
  duplicatePlaylist: (trackId: string, playlistId: string) => void;
  renamePlaylist: (trackId: string, playlistId: string, name: string) => void;
  deletePlaylist: (trackId: string, playlistId: string) => void;

  // Clips
  deleteSelection: () => void;
  splitClip: (trackId: string, playlistId: string, clipId: string, time: number) => void;
  splitSelectedAtPlayhead: () => void;
  duplicateSelectedClip: () => void;
  renameClip: (target: SelectedClip, name: string) => void;
  patchClip: (
    target: SelectedClip,
    patch: Partial<Pick<Clip, 'gainDb' | 'fadeIn' | 'fadeOut'>>,
  ) => void;

  // Import + recording
  importAudioFiles: (files: File[], atTime?: number) => Promise<void>;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;

  // Markers + automation
  addMarkerAtPlayhead: () => void;
  renameMarker: (id: string, name: string) => void;
  deleteMarker: (id: string) => void;
  addAutomationPoint: (trackId: string, time: number, gainDb: number) => void;
  removeAutomationPoint: (trackId: string, pointId: string) => void;

  // Export
  exportWav: () => Promise<void>;
}

export const useStudioStore = create<StudioState>()((set, get) => {
  const scheduleAutosave = () => {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      void persistProject(false);
    }, 650);
  };

  const persistProject = async (manual: boolean) => {
    const snapshot = get().project;
    if (!snapshot) return;
    set({ saveStatus: 'saving' });
    try {
      const saved: Project = { ...snapshot, updatedAt: new Date().toISOString() };
      await putProject(saved);
      if (get().project === snapshot) set({ saveStatus: 'saved' });
      if (manual) get().showToast('Session saved', 'success');
    } catch (error) {
      if (get().project === snapshot) set({ saveStatus: 'error' });
      get().showToast(`Save failed: ${getErrorMessage(error)}`, 'error');
    }
  };

  const refreshLibrary = async () => {
    try {
      const projects = await listProjects();
      const summaries = projects
        .map(summarizeProject)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      set({ library: summaries });
    } catch (error) {
      get().showToast(`Could not read local sessions: ${getErrorMessage(error)}`, 'error');
    }
  };

  // ------------------------------------------------------------ MIDI helpers

  const findMidiTargetTrackId = (): string | null => {
    const project = get().project;
    if (!project) return null;
    const instrumentTracks = project.tracks.filter(
      (track) => track.type === 'instrument',
    );
    if (instrumentTracks.length === 0) return null;
    const armed = instrumentTracks.find((track) => track.armed);
    if (armed) return armed.id;
    const selected = instrumentTracks.find(
      (track) => track.id === get().selectedTrackId,
    );
    return (selected ?? instrumentTracks[0]).id;
  };

  const addNoteToActiveMidiClip = (rec: MidiRecordingState, note: MidiNote): void => {
    if (!rec.playlistId || !rec.clipId) return;
    get().mutate((draft) => {
      const track = draft.tracks.find((item) => item.id === rec.trackId);
      const playlist = track?.playlists.find((item) => item.id === rec.playlistId);
      const clip = playlist?.clips.find((item) => item.id === rec.clipId);
      if (!clip || clip.kind !== 'midi') return;
      const barSec = getBarSeconds(draft);
      const needed = note.start + note.duration;
      if (needed > clip.duration - 0.001) {
        clip.duration = Math.ceil(needed / barSec) * barSec;
      }
      clip.notes = [...(clip.notes ?? []), note];
    });
  };

  const finishPendingMidiInput = (
    rec: MidiRecordingState,
    pending: PendingMidiInput,
    endPos: number,
  ): MidiNote | null => {
    if (rec.loop) {
      const loopLen = rec.loop.end - rec.loop.start;
      let delta = endPos - pending.startPos;
      if (delta < -loopLen * 0.5) delta += loopLen;
      delta = clamp(delta, 0.05, loopLen);
      const rel = clamp(
        pending.startPos - rec.loop.start,
        0,
        Math.max(0, loopLen - 0.03),
      );
      const duration = Math.min(delta, loopLen - rel);
      if (duration <= 0.02) return null;
      return makeMidiNote(pending.pitch, rel, duration, pending.velocity);
    }
    const project = get().project;
    if (!project || !rec.playlistId || !rec.clipId) return null;
    const clip = project.tracks
      .find((track) => track.id === rec.trackId)
      ?.playlists.find((playlist) => playlist.id === rec.playlistId)
      ?.clips.find((item) => item.id === rec.clipId);
    if (!clip || clip.kind !== 'midi') return null;
    let rel = pending.startPos - rec.clipStart;
    if (rel < 0) rel = 0;
    rel = Math.min(rel, Math.max(0, clip.duration - 0.03));
    const duration = Math.max(0.05, Math.min(endPos - pending.startPos, 60));
    return makeMidiNote(pending.pitch, rel, duration, pending.velocity);
  };

  const emitPendingMidiInput = (
    rec: MidiRecordingState,
    pending: PendingMidiInput,
    endPos: number,
  ): void => {
    const note = finishPendingMidiInput(rec, pending, endPos);
    if (!note) return;
    if (rec.loop) {
      const list = rec.passNotes.get(pending.passIndex) ?? [];
      list.push(note);
      rec.passNotes.set(pending.passIndex, list);
    } else {
      addNoteToActiveMidiClip(rec, note);
    }
  };

  const captureMidiNoteOn = (pitch: number, velocity: number): void => {
    const rec = midiRec;
    if (!rec || !get().project || !get().isPlaying) return;
    const passInfo = audioEngine.getCyclePass();
    if (rec.loop && passInfo) rec.passIndex = passInfo.pass;
    const pos = passInfo?.position ?? audioEngine.getPosition();
    rec.lastPos = pos;
    const previousPending = rec.pending.get(pitch);
    if (previousPending) {
      rec.pending.delete(pitch);
      emitPendingMidiInput(rec, previousPending, pos);
    }
    rec.pending.set(pitch, {
      pitch,
      velocity,
      startPos: pos,
      passIndex: rec.passIndex,
    });
  };

  const captureMidiNoteOff = (pitch: number): void => {
    const rec = midiRec;
    if (!rec) return;
    const pending = rec.pending.get(pitch);
    if (!pending) return;
    rec.pending.delete(pitch);
    if (!get().project) return;
    const pos =
      audioEngine.playing || get().isPlaying
        ? audioEngine.getPosition()
        : rec.lastPos;
    emitPendingMidiInput(rec, pending, pos);
  };

  const finishMidiRecording = (): void => {
    const rec = midiRec;
    midiRec = null;
    if (!rec) return;
    const endPos =
      audioEngine.playing || get().isPlaying
        ? audioEngine.getPosition()
        : rec.lastPos;
    for (const pending of rec.pending.values()) {
      emitPendingMidiInput(rec, pending, endPos);
    }
    rec.pending.clear();
    if (!rec.loop) {
      get().showToast('MIDI take recorded', 'success');
      return;
    }
    const loop = rec.loop;
    const passes = [...rec.passNotes.entries()]
      .filter(([, notes]) => notes.length > 0)
      .sort((a, b) => a[0] - b[0]);
    if (passes.length === 0) {
      get().showToast('No MIDI notes recorded.', 'info');
      return;
    }
    const created: string[] = [];
    get().mutate((draft) => {
      const track = draft.tracks.find((item) => item.id === rec.trackId);
      if (!track) return;
      for (const [, notes] of passes) {
        const name = nextNumberedName(
          track.playlists.map((playlist) => playlist.name),
          'Take',
        );
        const playlist = createPlaylist(name);
        const clip = createMidiClip(
          name,
          loop.start,
          loop.end - loop.start,
          notes,
        );
        playlist.clips.push(clip);
        track.playlists.push(playlist);
        created.push(name);
      }
    });
    if (created.length > 0) {
      set({
        selectedTrackId: rec.trackId,
        selectedClip: null,
        selectedNoteId: null,
        rangeSelection: null,
        bottomPanel: 'comp',
        rightOpen: true,
        rightTab: 'inspector',
      });
      get().showToast(
        `Recorded ${created.length} MIDI loop take${created.length === 1 ? '' : 's'} — drag from take lanes to comp`,
        'success',
      );
    } else {
      get().showToast('No MIDI notes recorded.', 'info');
    }
  };

  const startMidiRecordingForTrack = async (trackId: string): Promise<void> => {
    const state = get();
    const project = state.project;
    if (!project) return;
    const cycle = project.cycle;
    const validCycle = cycle.enabled && cycle.end - cycle.start > 0.05;
    const wasPlaying = state.isPlaying;
    let startPos = wasPlaying ? audioEngine.getPosition() : state.playhead;
    if (validCycle) {
      if (startPos < cycle.start || startPos >= cycle.end - 0.02) {
        startPos = cycle.start;
      }
    } else if (!wasPlaying) {
      const end = getArrangementEnd(project);
      if (startPos >= end - 0.01) startPos = 0;
    }
    const track = project.tracks.find((item) => item.id === trackId);
    const playlist = track ? getActivePlaylist(track) : null;
    if (!track || !playlist) return;

    let rec: MidiRecordingState;
    if (validCycle) {
      rec = {
        trackId,
        playlistId: null,
        clipId: null,
        clipStart: cycle.start,
        loop: { start: cycle.start, end: cycle.end },
        pending: new Map(),
        passIndex: 0,
        lastPos: startPos,
        passNotes: new Map(),
      };
      set({
        selectedTrackId: trackId,
        selectedClip: null,
        selectedNoteId: null,
        rangeSelection: null,
      });
    } else {
      const barSec = getBarSeconds(project);
      const existing =
        playlist.clips.find(
          (clip) =>
            clip.kind === 'midi' &&
            startPos >= clip.start - 0.001 &&
            startPos < clip.start + clip.duration - 0.001,
        ) ?? null;
      let clipId: string;
      let clipStart: number;
      if (existing) {
        clipId = existing.id;
        clipStart = existing.start;
      } else {
        clipStart = Math.max(0, Math.floor(startPos / barSec) * barSec);
        const name = nextNumberedName(
          playlist.clips.filter((clip) => clip.kind === 'midi').map((clip) => clip.name),
          'MIDI Take',
        );
        const newClip = createMidiClip(name, clipStart, barSec * 4, []);
        clipId = newClip.id;
        state.mutate((draft) => {
          const draftTrack = draft.tracks.find((item) => item.id === trackId);
          const draftPlaylist = draftTrack?.playlists.find(
            (item) => item.id === playlist.id,
          );
          if (draftPlaylist) {
            draftPlaylist.clips.push({ ...newClip, notes: [] });
          }
        });
      }
      rec = {
        trackId,
        playlistId: playlist.id,
        clipId,
        clipStart,
        loop: null,
        pending: new Map(),
        passIndex: 0,
        lastPos: startPos,
        passNotes: new Map(),
      };
      set({
        selectedTrackId: trackId,
        selectedClip: { trackId, playlistId: playlist.id, clipId },
        selectedNoteId: null,
        rangeSelection: null,
        bottomPanel: 'pianoRoll',
      });
    }
    midiRec = rec;
    state.mutate((draft) => {
      draft.tracks.forEach((item) => {
        item.armed = item.id === trackId;
      });
    });
    if (!get().isPlaying) {
      try {
        await audioEngine.play(get().project!, startPos);
        set({ isPlaying: true, playhead: startPos });
      } catch (error) {
        midiRec = null;
        get().showToast(
          `MIDI recording could not start: ${getErrorMessage(error)}`,
          'error',
        );
        return;
      }
    } else {
      set({ playhead: audioEngine.getPosition() });
    }
    rec.lastPos = startPos;
    set({ isRecording: true });
    get().showToast(
      validCycle
        ? 'MIDI loop recording — each pass becomes its own take'
        : 'MIDI recording — play Musical Typing or a MIDI controller',
      'info',
    );
  };

  return {
    project: null,
    library: [],
    libraryLoaded: false,
    opening: false,
    saveStatus: 'saved',
    past: [],
    future: [],
    gestureBase: null,
    selectedTrackId: null,
    selectedClip: null,
    selectedNoteId: null,
    spotDialog: null,
    rangeSelection: null,
    tool: 'select',
    editMode: 'grid',
    snapDivision: '1/4',
    pxPerSec: 58,
    followPlayhead: true,
    timeDisplay: 'time',
    metronome: false,
    automationOpen: false,
    bottomPanel: 'mixer',
    musicalTyping: false,
    keyboardOctave: 4,
    midiEnabled: false,
    midiInputs: [],
    rightOpen: true,
    rightTab: 'inspector',
    theme: initialTheme(),
    toast: null,
    playhead: 0,
    isPlaying: false,
    isRecording: false,
    isExporting: false,

    // ---------------------------------------------------------------- Library

    initLibrary: () => {
      if (get().libraryLoaded) return Promise.resolve();
      if (initPromise) return initPromise;
      initPromise = (async () => {
        try {
          let projects = await listProjects();
          if (projects.length === 0) {
            const { project, blobs } = createDemoSession();
            for (const [id, blob] of blobs) await putBlob(id, blob);
            await putProject(project);
            projects = [project];
          }
          const summaries = projects
            .map(summarizeProject)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          set({ library: summaries, libraryLoaded: true });
        } catch (error) {
          set({ libraryLoaded: true });
          get().showToast(`Local storage unavailable: ${getErrorMessage(error)}`, 'error');
        } finally {
          initPromise = null;
        }
      })();
      return initPromise;
    },

    refreshLibrary,

    ensureDemoSession: async () => {
      try {
        const existing = await getProjectFromDb(DEMO_ID);
        if (existing) return existing.id;
        const { project, blobs } = createDemoSession();
        for (const [id, blob] of blobs) await putBlob(id, blob);
        await putProject(project);
        await refreshLibrary();
        return project.id;
      } catch (error) {
        get().showToast(`Could not create demo session: ${getErrorMessage(error)}`, 'error');
        return null;
      }
    },

    createNewProject: async () => {
      try {
        const project = createEmptyProject('Untitled Session');
        await putProject(project);
        await refreshLibrary();
        return project.id;
      } catch (error) {
        get().showToast(`Could not create session: ${getErrorMessage(error)}`, 'error');
        return null;
      }
    },

    openProject: async (id) => {
      set({ opening: true });
      try {
        const raw = await getProjectFromDb(id);
        if (!raw) {
          set({ opening: false });
          get().showToast('That session could not be found.', 'error');
          return false;
        }
        const project = migrateProject(raw);
        if (raw.schemaVersion !== project.schemaVersion) {
          await putProject(project);
        }
        const ctx = audioEngine.getContext();
        const buffers = new Map<string, AudioBuffer>();
        for (const asset of project.assets) {
          try {
            const blob = await getBlob(asset.id);
            if (!blob) throw new Error('Audio data is missing.');
            const arrayBuffer = await blob.arrayBuffer();
            const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
            buffers.set(asset.id, audioBuffer);
          } catch (error) {
            get().showToast(
              `Could not load "${asset.name}": ${getErrorMessage(error)}`,
              'error',
            );
          }
        }
        await audioEngine.loadProject(project, buffers);
        const fitWidth = Math.max(
          360,
          window.innerWidth - 252 - 334 - 56,
        );
        const initialZoom = clamp(
          fitWidth / Math.max(1, getTimelineDuration(project)),
          12,
          320,
        );
        set({
          project,
          opening: false,
          saveStatus: 'saved',
          past: [],
          future: [],
          gestureBase: null,
          selectedTrackId: project.tracks[0]?.id ?? null,
          selectedClip: null,
          selectedNoteId: null,
          spotDialog: null,
          rangeSelection: null,
          tool: 'select',
          editMode: 'grid',
          pxPerSec: initialZoom,
          followPlayhead: true,
          timeDisplay: 'time',
          playhead: 0,
          isPlaying: false,
          isRecording: false,
          isExporting: false,
          automationOpen: false,
          bottomPanel: 'mixer',
          rightOpen: true,
          rightTab: 'inspector',
          toast: null,
        });
        return true;
      } catch (error) {
        set({ opening: false });
        get().showToast(`Could not open session: ${getErrorMessage(error)}`, 'error');
        return false;
      }
    },

    closeProject: async () => {
      if (!get().project) return;
      if (get().isRecording) await get().pause();
      if (autosaveTimer) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      audioEngine.pause();
      await persistProject(false);
      audioEngine.dispose();
      set({
        project: null,
        past: [],
        future: [],
        gestureBase: null,
        selectedTrackId: null,
        selectedClip: null,
        selectedNoteId: null,
        spotDialog: null,
        rangeSelection: null,
        playhead: 0,
        isPlaying: false,
        isRecording: false,
        isExporting: false,
        automationOpen: false,
        bottomPanel: 'mixer',
        saveStatus: 'saved',
        toast: null,
      });
      await refreshLibrary();
    },

    deleteProject: async (id) => {
      try {
        await deleteProjectFromDb(id);
        await refreshLibrary();
        get().showToast('Session deleted', 'info');
      } catch (error) {
        get().showToast(`Could not delete session: ${getErrorMessage(error)}`, 'error');
      }
    },

    // ------------------------------------------------------- Document + history

    mutate: (recipe) => {
      const state = get();
      if (!state.project) return;
      const next = produce(state.project, recipe);
      if (next === state.project) return;
      const historyBase =
        state.gestureBase && state.gestureBase !== state.project
          ? state.gestureBase
          : state.project;
      set({
        project: next,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), historyBase],
        future: [],
        gestureBase: null,
        saveStatus: 'dirty',
      });
      scheduleAutosave();
    },

    beginGesture: () => {
      const project = get().project;
      if (project) set({ gestureBase: project });
    },

    updateLive: (recipe) => {
      const state = get();
      if (!state.project) return;
      if (!state.gestureBase) {
        state.mutate(recipe);
        return;
      }
      const next = produce(state.project, recipe);
      if (next === state.project) return;
      set({ project: next, saveStatus: 'dirty' });
    },

    endGesture: () => {
      const state = get();
      const base = state.gestureBase;
      if (!base) return;
      if (state.project && state.project !== base) {
        set({
          past: [...state.past.slice(-(MAX_HISTORY - 1)), base],
          future: [],
          gestureBase: null,
          saveStatus: 'dirty',
        });
        scheduleAutosave();
      } else {
        set({ gestureBase: null });
      }
    },

    undo: () => {
      const state = get();
      if (!state.project || state.past.length === 0) return;
      const previous = state.past[state.past.length - 1];
      set({
        project: previous,
        past: state.past.slice(0, -1),
        future: [state.project, ...state.future].slice(0, MAX_HISTORY),
        gestureBase: null,
        saveStatus: 'dirty',
        selectedNoteId: null,
        spotDialog: null,
        ...selectionAfter(previous, state.selectedTrackId, state.selectedClip),
      });
      scheduleAutosave();
    },

    redo: () => {
      const state = get();
      if (!state.project || state.future.length === 0) return;
      const next = state.future[0];
      set({
        project: next,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.project],
        future: state.future.slice(1),
        gestureBase: null,
        saveStatus: 'dirty',
        selectedNoteId: null,
        spotDialog: null,
        ...selectionAfter(next, state.selectedTrackId, state.selectedClip),
      });
      scheduleAutosave();
    },

    saveNow: async () => {
      if (autosaveTimer) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      await persistProject(true);
    },

    updateTitle: (title) => {
      const cleaned = title.trim() || 'Untitled Session';
      get().mutate((draft) => {
        draft.title = cleaned;
      });
    },

    updateBpm: (bpm) => {
      const value = clamp(Number.isFinite(bpm) ? bpm : 92, 30, 300);
      get().mutate((draft) => {
        draft.bpm = Math.round(value * 10) / 10;
      });
    },

    updateTimeSignature: (num, den) => {
      if (![2, 3, 4, 5, 6, 7].includes(num) || ![2, 4, 8, 16].includes(den)) return;
      get().mutate((draft) => {
        draft.timeSigNum = num;
        draft.timeSigDen = den;
      });
    },

    updateKey: (key) => {
      get().mutate((draft) => {
        draft.key = key.trim() || 'A minor';
      });
    },

    addTempoEventAtPlayhead: () => {
      const state = get();
      if (!state.project) return;
      const time = snapTime(state.project, state.playhead, 'grid', state.snapDivision);
      if (time <= 0.05) {
        state.showToast('Move the playhead past the start to add a tempo change.', 'info');
        return;
      }
      if (state.project.tempoEvents.some((event) => Math.abs(event.time - time) < 0.01)) {
        state.showToast('A tempo change already exists at this position.', 'info');
        return;
      }
      const bpm = Math.round(getTempoAt(state.project, time + 0.001) * 10) / 10;
      state.mutate((draft) => {
        draft.tempoEvents.push({ id: uid('tempo'), time, bpm });
        draft.tempoEvents.sort((a, b) => a.time - b.time);
      });
      state.showToast('Tempo change added — edit its BPM below', 'success');
    },

    updateTempoEvent: (id, bpm) => {
      const value = Math.round(clamp(Number.isFinite(bpm) ? bpm : 120, 30, 300) * 10) / 10;
      get().mutate((draft) => {
        const event = draft.tempoEvents.find((item) => item.id === id);
        if (event) event.bpm = value;
      });
    },

    removeTempoEvent: (id) => {
      get().mutate((draft) => {
        draft.tempoEvents = draft.tempoEvents.filter((event) => event.id !== id);
      });
    },

    setMasterGain: (db) => {
      const value = clamp(db, -60, 6);
      get().updateLive((draft) => {
        draft.master.gainDb = value;
      });
    },

    toggleLimiter: () => {
      get().mutate((draft) => {
        draft.master.limiter = !draft.master.limiter;
      });
    },

    // ---------------------------------------------------------- Transport + UI

    play: async () => {
      const state = get();
      if (!state.project || state.isPlaying) return;
      const end = getArrangementEnd(state.project);
      if (end <= 0.05) {
        state.showToast('Add, import, or record a clip first.', 'info');
        return;
      }
      let start = state.playhead;
      const cycle = state.project.cycle;
      if (cycle.enabled && cycle.end - cycle.start > 0.05) {
        if (start >= cycle.end - 0.02) start = cycle.start;
      } else if (start >= end - 0.01) {
        start = 0;
      }
      try {
        await audioEngine.play(state.project, start);
        set({ isPlaying: true, playhead: start });
      } catch (error) {
        state.showToast(`Playback could not start: ${getErrorMessage(error)}`, 'error');
      }
    },

    pause: async () => {
      const state = get();
      if (state.isRecording) {
        const position = audioEngine.getPosition();
        audioEngine.pause();
        set({ isPlaying: false, playhead: position });
        await state.stopRecording();
        return;
      }
      const position = audioEngine.pause();
      set({ isPlaying: false, playhead: position });
    },

    togglePlay: async () => {
      const state = get();
      if (state.isPlaying) await state.pause();
      else await state.play();
    },

    returnToStart: async () => {
      const state = get();
      if (state.isRecording) {
        await state.pause();
      } else if (state.isPlaying) {
        audioEngine.pause();
        set({ isPlaying: false });
      }
      audioEngine.seek(0);
      set({ playhead: 0 });
    },

    toggleCycle: () => {
      const state = get();
      if (!state.project) return;
      state.mutate((draft) => {
        const cycle = draft.cycle;
        cycle.enabled = !cycle.enabled;
        if (cycle.enabled && cycle.end - cycle.start <= 0.1) {
          const barSec = getBarSeconds(draft);
          const startBar = Math.floor(state.playhead / barSec);
          cycle.start = startBar * barSec;
          cycle.end = (startBar + 4) * barSec;
        }
      });
    },

    toggleMetronome: () => {
      const next = !get().metronome;
      set({ metronome: next });
      audioEngine.setMetronome(next);
    },

    toggleMusicalTyping: () => {
      const next = !get().musicalTyping;
      set({ musicalTyping: next });
      get().showToast(
        next
          ? 'Musical Typing on — play A W S E D F T G Y H U J K… · Z / X shift octave'
          : 'Musical Typing off',
        'info',
      );
    },

    shiftKeyboardOctave: (delta) => {
      set({ keyboardOctave: clamp(get().keyboardOctave + delta, 0, 8) });
    },

    enableMidiInputs: async () => {
      const state = get();
      if (state.midiEnabled) {
        const devices = midiInput.currentDevices ?? [];
        set({ midiInputs: devices });
        state.showToast(
          devices.length > 0
            ? `MIDI In: ${devices.map((device) => device.name).join(', ')}`
            : 'MIDI access is already enabled — connect a controller.',
          devices.length > 0 ? 'success' : 'info',
        );
        return;
      }
      try {
        const devices = await midiInput.enable();
        set({ midiEnabled: true, midiInputs: devices });
        get().showToast(
          devices.length > 0
            ? `MIDI In enabled: ${devices.map((device) => device.name).join(', ')}`
            : 'MIDI In enabled — connect a controller to start playing',
          'success',
        );
      } catch (error) {
        get().showToast(`MIDI In unavailable: ${getErrorMessage(error)}`, 'error');
      }
    },

    liveNoteOn: (pitch, velocity = 100) => {
      const state = get();
      if (!state.project) return;
      let trackId = midiRec?.trackId ?? null;
      if (!trackId) {
        trackId = findMidiTargetTrackId();
      }
      if (!trackId) {
        state.showToast('Add an instrument track from + Track to play MIDI notes.', 'info');
        return;
      }
      const started = audioEngine.liveNoteOn(trackId, pitch, velocity);
      if (!started) return;
      liveNoteTargets.set(pitch, trackId);
      if (midiRec) captureMidiNoteOn(pitch, velocity);
    },

    liveNoteOff: (pitch) => {
      const trackId = liveNoteTargets.get(pitch);
      if (trackId) {
        audioEngine.liveNoteOff(trackId, pitch);
        liveNoteTargets.delete(pitch);
      }
      if (midiRec) captureMidiNoteOff(pitch);
    },

    setPlayhead: (time) => {
      const position = Math.max(0, time);
      audioEngine.seek(position);
      set({ playhead: position });
    },

    setTool: (tool) => set({ tool }),
    setEditMode: (editMode) => set({ editMode }),
    setSnapDivision: (snapDivision) => set({ snapDivision }),
    setTimeDisplay: (timeDisplay) => set({ timeDisplay }),

    setTheme: (theme) => {
      set({ theme });
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', theme);
      }
      try {
        localStorage.setItem('studiolab-theme', theme);
      } catch {
        // Storage can be unavailable in private contexts; theme still applies.
      }
    },

    setPxPerSec: (value) => set({ pxPerSec: clamp(value, 12, 320) }),

    zoomBy: (factor) => {
      set({ pxPerSec: clamp(get().pxPerSec * factor, 12, 320) });
    },

    fitProjectToView: () => {
      const state = get();
      if (!state.project) return;
      const duration = getTimelineDuration(state.project);
      const sidebarSpace = state.rightOpen ? 334 : 0;
      const available = Math.max(360, window.innerWidth - 252 - sidebarSpace - 56);
      set({ pxPerSec: clamp(available / Math.max(1, duration), 12, 320) });
    },

    toggleFollowPlayhead: () => set({ followPlayhead: !get().followPlayhead }),
    toggleAutomationOpen: () => set({ automationOpen: !get().automationOpen }),

    openBottomPanel: (panel) => {
      const state = get();
      if (!state.project) {
        set({ bottomPanel: panel });
        return;
      }
      if (panel === 'comp') {
        state.openCompPanel();
        return;
      }
      if (panel === 'pianoRoll') {
        const found = state.selectedClip
          ? findClip(state.project, state.selectedClip)
          : null;
        if (found && found.clip.kind === 'midi') {
          set({ bottomPanel: 'pianoRoll' });
          return;
        }
        let target: SelectedClip | null = null;
        for (const track of state.project.tracks) {
          const playlist = getActivePlaylist(track);
          const clip = playlist.clips.find((item) => item.kind === 'midi');
          if (clip) {
            target = { trackId: track.id, playlistId: playlist.id, clipId: clip.id };
            break;
          }
        }
        if (target) {
          set({
            bottomPanel: 'pianoRoll',
            selectedTrackId: target.trackId,
            selectedClip: target,
            selectedNoteId: null,
            rangeSelection: null,
          });
        } else {
          set({ bottomPanel: 'pianoRoll' });
        }
        return;
      }
      set({ bottomPanel: panel });
    },

    closeBottomPanel: () => set({ bottomPanel: null }),

    toggleMixerPanel: () =>
      set({ bottomPanel: get().bottomPanel === 'mixer' ? null : 'mixer' }),

    openPianoRoll: (trackId, playlistId, clipId) =>
      set({
        bottomPanel: 'pianoRoll',
        selectedTrackId: trackId,
        selectedClip: { trackId, playlistId, clipId },
        selectedNoteId: null,
        rangeSelection: null,
      }),

    openCompPanel: (trackId) => {
      const state = get();
      if (!state.project) return;
      let track = state.project.tracks.find(
        (item) => item.id === (trackId ?? state.selectedTrackId),
      );
      if (!track || track.type !== 'audio') {
        track = state.project.tracks.find((item) => item.type === 'audio');
      }
      if (!track) {
        state.showToast('Add an audio track to comp takes.', 'info');
        return;
      }
      set({
        bottomPanel: 'comp',
        selectedTrackId: track.id,
        selectedClip:
          state.selectedClip?.trackId === track.id ? state.selectedClip : null,
        selectedNoteId: null,
        rangeSelection: null,
      });
    },

    openSpotDialog: (target) =>
      set({ spotDialog: target, selectedTrackId: target.trackId }),

    closeSpotDialog: () => set({ spotDialog: null }),

    spotClipTo: (target, time) => {
      get().mutate((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        const clip = playlist?.clips.find((item) => item.id === target.clipId);
        if (clip) clip.start = Math.max(0, time);
      });
      set({
        spotDialog: null,
        selectedTrackId: target.trackId,
        selectedClip: {
          trackId: target.trackId,
          playlistId: target.playlistId,
          clipId: target.clipId,
        },
        selectedNoteId: null,
      });
    },

    openRightTab: (tab) => set({ rightOpen: true, rightTab: tab }),
    closeRight: () => set({ rightOpen: false }),

    setRangeSelection: (rangeSelection) => set({ rangeSelection }),

    selectTrack: (trackId) =>
      set({
        selectedTrackId: trackId,
        selectedClip: null,
        selectedNoteId: null,
        rangeSelection: null,
      }),

    selectClip: (trackId, playlistId, clipId) => {
      const previous = get().selectedClip;
      set({
        selectedTrackId: trackId,
        selectedClip: { trackId, playlistId, clipId },
        selectedNoteId: previous?.clipId === clipId ? get().selectedNoteId : null,
        rangeSelection: null,
      });
    },

    clearSelection: () =>
      set({ selectedClip: null, selectedNoteId: null, rangeSelection: null }),

    showToast: (message, tone = 'info') => {
      if (toastTimer) clearTimeout(toastTimer);
      const id = Date.now() + Math.random();
      set({ toast: { id, message, tone } });
      toastTimer = setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 3400);
    },

    dismissToast: () => {
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = null;
      set({ toast: null });
    },

    // ------------------------------------------------------------ Tracks + buses

    addTrack: () => {
      const state = get();
      if (!state.project) return;
      const newTrack = createTrack(state.project.tracks.length + 1);
      state.mutate((draft) => {
        draft.tracks.push(newTrack);
      });
      set({
        selectedTrackId: newTrack.id,
        selectedClip: null,
        selectedNoteId: null,
        rangeSelection: null,
        rightOpen: true,
        rightTab: 'inspector',
      });
    },

    addInstrumentTrack: (instrumentType) => {
      const state = get();
      if (!state.project) return;
      const barSec = getBarSeconds(state.project);
      const start = Math.max(0, Math.floor(state.playhead / barSec)) * barSec;
      const track = createInstrumentTrack(
        state.project.tracks.length + 1,
        instrumentType,
      );
      const playlist = track.playlists[0];
      const clip = createMidiClip(
        `${INSTRUMENT_INFO[instrumentType].label} ${playlist.clips.length + 1}`,
        start,
        barSec * 4,
      );
      playlist.clips.push(clip);
      state.mutate((draft) => {
        draft.tracks.push(track);
      });
      set({
        selectedTrackId: track.id,
        selectedClip: { trackId: track.id, playlistId: playlist.id, clipId: clip.id },
        selectedNoteId: null,
        rangeSelection: null,
        bottomPanel: 'pianoRoll',
        automationOpen: false,
        rightOpen: true,
        rightTab: 'inspector',
      });
      state.showToast(
        `${INSTRUMENT_INFO[instrumentType].label} added — draw notes in the piano roll`,
        'success',
      );
    },

    renameTrack: (trackId, name) => {
      const cleaned = name.trim() || 'Untitled Track';
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.name = cleaned;
      });
    },

    setTrackColor: (trackId, color) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.color = color;
      });
    },

    setTrackGain: (trackId, db) => {
      const value = clamp(db, -60, 6);
      get().updateLive((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.gainDb = value;
      });
    },

    setTrackPan: (trackId, pan) => {
      const value = clamp(pan, -1, 1);
      get().updateLive((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.pan = value;
      });
    },

    toggleMute: (trackId) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.muted = !track.muted;
      });
    },

    toggleSolo: (trackId) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.soloed = !track.soloed;
      });
    },

    toggleArm: (trackId) => {
      const targetTrack = get().project?.tracks.find((track) => track.id === trackId);
      if (!targetTrack) return;
      get().mutate((draft) => {
        const target = findDraftTrack(draft, trackId);
        if (!target) return;
        const next = !target.armed;
        draft.tracks.forEach((track) => {
          track.armed = track.id === trackId ? next : false;
        });
      });
    },

    setTrackOutput: (trackId, output) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        const valid =
          output === 'master' ||
          draft.buses.some((bus) => bus.id === output);
        if (valid) track.output = output;
      });
    },

    toggleTrackEffect: (trackId, key) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.effects[key] = !track.effects[key];
      });
    },

    setTrackEffectParams: (trackId, patch) => {
      get().updateLive((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) Object.assign(track.effects, patch);
      });
    },

    deleteTrack: (trackId) => {
      const state = get();
      if (!state.project) return;
      state.mutate((draft) => {
        draft.tracks = draft.tracks.filter((track) => track.id !== trackId);
      });
      const project = get().project;
      if (project) {
        set({
          ...selectionAfter(project, state.selectedTrackId, state.selectedClip),
          rangeSelection:
            state.rangeSelection?.trackId === trackId ? null : state.rangeSelection,
        });
      }
    },

    duplicateTrack: (trackId) => {
      const state = get();
      if (!state.project) return;
      let newId: string | null = null;
      state.mutate((draft) => {
        const index = draft.tracks.findIndex((track) => track.id === trackId);
        if (index < 0) return;
        const source = draft.tracks[index];
        const playlistIds = new Map<string, string>();
        const playlists = source.playlists.map((playlist) => {
          const id = uid('pl');
          playlistIds.set(playlist.id, id);
          return {
            id,
            name: playlist.name,
            clips: playlist.clips.map((clip) => ({
              ...clip,
              id: uid('clip'),
              notes:
                clip.kind === 'midi'
                  ? (clip.notes ?? []).map((note) => ({ ...note, id: uid('note') }))
                  : undefined,
            })),
          };
        });
        const copy: Track = {
          ...source,
          id: uid('trk'),
          name: `${source.name} copy`,
          armed: false,
          effects: { ...source.effects },
          instrument: source.instrument ? { ...source.instrument } : undefined,
          sends: (source.sends ?? []).map((send) => ({ ...send, id: uid('snd') })),
          playlists,
          activePlaylistId: playlistIds.get(source.activePlaylistId) ?? playlists[0].id,
          automation: source.automation.map((point) => ({ ...point, id: uid('auto') })),
        };
        newId = copy.id;
        draft.tracks.splice(index + 1, 0, copy);
      });
      if (newId) {
        set({
          selectedTrackId: newId,
          selectedClip: null,
          selectedNoteId: null,
          rangeSelection: null,
        });
      }
    },

    setBusGain: (busId, db) => {
      const value = clamp(db, -60, 6);
      get().updateLive((draft) => {
        const bus = draft.buses.find((item) => item.id === busId);
        if (bus) bus.gainDb = value;
      });
    },

    setTrackInstrumentType: (trackId, type) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        const previousType = track.instrument?.type;
        track.type = 'instrument';
        track.instrument = {
          ...defaultInstrument(type),
          // Keep the player's level when switching instruments.
          gainDb: track.instrument?.gainDb ?? defaultInstrument(type).gainDb,
        };
        if (previousType !== type) {
          track.name = track.name.trim() || INSTRUMENT_INFO[type].label;
        }
      });
    },

    setTrackInstrumentParams: (trackId, patch) => {
      get().updateLive((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        track.instrument = {
          ...(track.instrument ?? defaultInstrument('keys')),
          ...patch,
        };
      });
    },

    setSendGain: (trackId, sendId, db) => {
      const value = clamp(db, -60, 6);
      get().updateLive((draft) => {
        const send = findDraftTrack(draft, trackId)?.sends.find(
          (item) => item.id === sendId,
        );
        if (send) send.gainDb = value;
      });
    },

    setSendPreFader: (trackId, sendId, preFader) => {
      get().mutate((draft) => {
        const send = findDraftTrack(draft, trackId)?.sends.find(
          (item) => item.id === sendId,
        );
        if (send) send.preFader = preFader;
      });
    },

    setReturnGain: (returnId, db) => {
      const value = clamp(db, -60, 6);
      get().updateLive((draft) => {
        const ret = draft.returns.find((item) => item.id === returnId);
        if (ret) ret.gainDb = value;
      });
    },

    setReturnParam: (returnId, patch) => {
      get().updateLive((draft) => {
        const ret = draft.returns.find((item) => item.id === returnId);
        if (!ret) return;
        if (patch.delayTime !== undefined) {
          ret.params.delayTime = clamp(patch.delayTime, 0.05, 2);
        }
        if (patch.feedback !== undefined) {
          ret.params.feedback = clamp(patch.feedback, 0, 0.85);
        }
      });
    },

    addVcaGroup: () => {
      const state = get();
      if (!state.project) return;
      const group = {
        id: uid('vca'),
        name: `VCA ${state.project.vcas.length + 1}`,
        gainDb: 0,
      };
      state.mutate((draft) => {
        draft.vcas.push(group);
        const selected = draft.tracks.find((track) => track.id === state.selectedTrackId);
        if (selected) selected.vcaGroupId = group.id;
      });
      state.showToast(
        selectedMessage(state.selectedTrackId, state.project, group.name),
        'success',
      );
    },

    renameVcaGroup: (vcaId, name) => {
      const cleaned = name.trim() || 'VCA';
      get().mutate((draft) => {
        const group = draft.vcas.find((item) => item.id === vcaId);
        if (group) group.name = cleaned;
      });
    },

    deleteVcaGroup: (vcaId) => {
      get().mutate((draft) => {
        draft.vcas = draft.vcas.filter((item) => item.id !== vcaId);
        draft.tracks.forEach((track) => {
          if (track.vcaGroupId === vcaId) track.vcaGroupId = null;
        });
      });
    },

    setVcaGain: (vcaId, db) => {
      const value = clamp(db, -60, 6);
      get().updateLive((draft) => {
        const group = draft.vcas.find((item) => item.id === vcaId);
        if (group) group.gainDb = value;
      });
    },

    assignTrackToVca: (trackId, vcaId) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        track.vcaGroupId =
          vcaId && draft.vcas.some((group) => group.id === vcaId) ? vcaId : null;
      });
    },

    // ------------------------------------------------------------- MIDI notes

    addMidiNote: (target, pitch, start, duration, velocity = 100) => {
      let noteId: string | null = null;
      get().mutate((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        const clip = playlist?.clips.find((item) => item.id === target.clipId);
        if (!clip || clip.kind !== 'midi') return;
        const safeStart = clamp(start, 0, Math.max(0, clip.duration - 0.05));
        const safeDuration = clamp(duration, 0.03, Math.max(0.03, clip.duration - safeStart));
        const note = makeMidiNote(pitch, safeStart, safeDuration, velocity);
        clip.notes = [...(clip.notes ?? []), note];
        noteId = note.id;
      });
      if (noteId) set({ selectedNoteId: noteId, rangeSelection: null });
    },

    patchNote: (target, noteId, patch) => {
      get().updateLive((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        const clip = playlist?.clips.find((item) => item.id === target.clipId);
        const note = clip?.notes?.find((item) => item.id === noteId);
        if (!clip || !note) return;
        if (patch.pitch !== undefined) {
          note.pitch = clamp(Math.round(patch.pitch), 0, 127);
        }
        if (patch.velocity !== undefined) {
          note.velocity = clamp(Math.round(patch.velocity), 1, 127);
        }
        if (patch.start !== undefined) {
          note.start = clamp(patch.start, 0, Math.max(0, clip.duration - note.duration));
        }
        if (patch.duration !== undefined) {
          note.duration = clamp(
            patch.duration,
            0.03,
            Math.max(0.03, clip.duration - note.start),
          );
        }
      });
    },

    selectNote: (noteId) => set({ selectedNoteId: noteId }),

    deleteNote: (target, noteId) => {
      get().mutate((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        const clip = playlist?.clips.find((item) => item.id === target.clipId);
        if (!clip?.notes) return;
        clip.notes = clip.notes.filter((note) => note.id !== noteId);
      });
      if (get().selectedNoteId === noteId) set({ selectedNoteId: null });
    },

    deleteSelectedNote: () => {
      const state = get();
      if (!state.project || !state.selectedClip || !state.selectedNoteId) return;
      const found = findClip(state.project, state.selectedClip);
      if (!found || !found.clip.notes?.some((note) => note.id === state.selectedNoteId)) {
        set({ selectedNoteId: null });
        return;
      }
      state.mutate((draft) => {
        const { playlist } = findDraftPlaylist(
          draft,
          state.selectedClip!.trackId,
          state.selectedClip!.playlistId,
        );
        const clip = playlist?.clips.find((item) => item.id === state.selectedClip!.clipId);
        if (clip?.notes) {
          clip.notes = clip.notes.filter((note) => note.id !== state.selectedNoteId);
        }
      });
      set({ selectedNoteId: null });
    },

    quantizeSelectedNotes: () => {
      const state = get();
      if (!state.project || !state.selectedClip) {
        state.showToast('Select a MIDI clip to quantize its notes.', 'info');
        return;
      }
      const found = findClip(state.project, state.selectedClip);
      if (!found || found.clip.kind !== 'midi') {
        state.showToast('Quantize works on MIDI clips — open one in the Piano Roll.', 'info');
        return;
      }
      const targetNoteId = state.selectedNoteId;
      let changed = 0;
      state.mutate((draft) => {
        const { playlist } = findDraftPlaylist(
          draft,
          found.track.id,
          found.playlist.id,
        );
        const clip = playlist?.clips.find((item) => item.id === found.clip.id);
        if (!clip || clip.kind !== 'midi' || !clip.notes) return;
        clip.notes = clip.notes.map((note) => {
          if (targetNoteId && note.id !== targetNoteId) return note;
          const snappedAbs = snapTime(
            draft,
            clip.start + note.start,
            'grid',
            state.snapDivision,
          );
          const newStart = clamp(
            snappedAbs - clip.start,
            0,
            Math.max(0, clip.duration - 0.03),
          );
          const newDuration = clamp(
            note.duration,
            0.03,
            Math.max(0.03, clip.duration - newStart),
          );
          if (
            Math.abs(newStart - note.start) > 1e-4 ||
            Math.abs(newDuration - note.duration) > 1e-4
          ) {
            changed += 1;
          }
          return { ...note, start: newStart, duration: newDuration };
        });
      });
      state.showToast(
        changed > 0
          ? `Quantized ${changed} note${changed === 1 ? '' : 's'} to ${state.snapDivision}`
          : 'Notes are already on the grid.',
        changed > 0 ? 'success' : 'info',
      );
    },

    transposeSelectedNotes: (semitones) => {
      const state = get();
      if (!state.project || !state.selectedClip) return;
      const found = findClip(state.project, state.selectedClip);
      if (!found || found.clip.kind !== 'midi') return;
      const targetNoteId = state.selectedNoteId;
      state.mutate((draft) => {
        const { playlist } = findDraftPlaylist(
          draft,
          found.track.id,
          found.playlist.id,
        );
        const clip = playlist?.clips.find((item) => item.id === found.clip.id);
        if (!clip || clip.kind !== 'midi' || !clip.notes) return;
        clip.notes = clip.notes.map((note) => {
          if (targetNoteId && note.id !== targetNoteId) return note;
          return {
            ...note,
            pitch: clamp(note.pitch + semitones, 0, 127),
          };
        });
      });
    },

    // ------------------------------------------------------------ Take comping

    createCompPlaylist: (trackId) => {
      let created: string | null = null;
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        const playlist = createPlaylist(`Comp ${track.playlists.length + 1}`);
        created = playlist.name;
        track.playlists.push(playlist);
        track.activePlaylistId = playlist.id;
      });
      if (created) {
        set({
          selectedTrackId: trackId,
          selectedClip: null,
          selectedNoteId: null,
          rangeSelection: null,
          bottomPanel: 'comp',
        });
        get().showToast(`${created} active — drag ranges from a take lane to build it`, 'info');
      }
    },

    createTakePlaylist: (trackId) => {
      let created: string | null = null;
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        const playlist = createPlaylist(
          nextNumberedName(track.playlists.map((item) => item.name), 'Take'),
        );
        created = playlist.name;
        track.playlists.push(playlist);
        track.activePlaylistId = playlist.id;
        draft.tracks.forEach((item) => {
          item.armed = item.id === trackId && item.type === 'audio';
        });
      });
      if (created) {
        set({
          selectedTrackId: trackId,
          selectedClip: null,
          selectedNoteId: null,
          rangeSelection: null,
          bottomPanel: 'comp',
        });
        get().showToast(`${created} active — arm is set, press R to record`, 'info');
      }
    },

    compFromTake: (trackId, sourcePlaylistId, start, end) => {
      let sourceName = '';
      let targetName = '';
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        const comp =
          track.playlists.find((playlist) => playlist.id === track.activePlaylistId) ??
          track.playlists[0];
        const source = track.playlists.find(
          (playlist) => playlist.id === sourcePlaylistId,
        );
        if (!comp || !source || source.id === comp.id) return;
        const copied = compRangeFromPlaylist(source, comp, start, end);
        if (copied > 0) {
          sourceName = source.name;
          targetName = comp.name;
        }
      });
      if (sourceName && targetName) {
        set({ selectedClip: null, selectedNoteId: null, selectedTrackId: trackId });
        get().showToast(`Comped ${sourceName} into ${targetName}`, 'success');
      } else {
        get().showToast('That range had no clips to comp.', 'info');
      }
    },

    eraseCompRange: (trackId, start, end) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        const comp =
          track.playlists.find((playlist) => playlist.id === track.activePlaylistId) ??
          track.playlists[0];
        if (comp) clearRange(comp.clips, start, end);
      });
      set({ selectedClip: null, selectedNoteId: null });
    },

    // ---------------------------------------------------------------- Playlists

    setActivePlaylist: (trackId, playlistId) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track || !track.playlists.some((playlist) => playlist.id === playlistId)) return;
        track.activePlaylistId = playlistId;
      });
      const state = get();
      set({
        selectedTrackId: trackId,
        selectedClip: state.selectedClip?.trackId === trackId ? null : state.selectedClip,
        selectedNoteId: state.selectedClip?.trackId === trackId ? null : state.selectedNoteId,
        rangeSelection: state.rangeSelection?.trackId === trackId ? null : state.rangeSelection,
      });
    },

    addPlaylist: (trackId) => {
      let playlistId: string | null = null;
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (!track) return;
        const playlist = createPlaylist(`Playlist ${track.playlists.length + 1}`);
        playlistId = playlist.id;
        track.playlists.push(playlist);
        track.activePlaylistId = playlist.id;
      });
      if (playlistId) {
        set({
          selectedTrackId: trackId,
          selectedClip: null,
          selectedNoteId: null,
          rangeSelection: null,
        });
      }
    },

    duplicatePlaylist: (trackId, playlistId) => {
      let newPlaylistId: string | null = null;
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        const source = track?.playlists.find((playlist) => playlist.id === playlistId);
        if (!track || !source) return;
        const copy = {
          id: uid('pl'),
          name: `${source.name} copy`,
          clips: source.clips.map((clip) => ({
            ...clip,
            id: uid('clip'),
            notes:
              clip.kind === 'midi'
                ? (clip.notes ?? []).map((note) => ({ ...note, id: uid('note') }))
                : undefined,
          })),
        };
        newPlaylistId = copy.id;
        track.playlists.push(copy);
        track.activePlaylistId = copy.id;
      });
      if (newPlaylistId) {
        set({
          selectedTrackId: trackId,
          selectedClip: null,
          selectedNoteId: null,
          rangeSelection: null,
        });
      }
    },

    renamePlaylist: (trackId, playlistId, name) => {
      const cleaned = name.trim() || 'Playlist';
      get().mutate((draft) => {
        const playlist = findDraftPlaylist(draft, trackId, playlistId).playlist;
        if (playlist) playlist.name = cleaned;
      });
    },

    deletePlaylist: (trackId, playlistId) => {
      const state = get();
      if (!state.project) return;
      const track = state.project.tracks.find((item) => item.id === trackId);
      if (!track) return;
      if (track.playlists.length <= 1) {
        state.showToast('A track needs at least one playlist.', 'error');
        return;
      }
      state.mutate((draft) => {
        const draftTrack = findDraftTrack(draft, trackId);
        if (!draftTrack) return;
        draftTrack.playlists = draftTrack.playlists.filter(
          (playlist) => playlist.id !== playlistId,
        );
        if (draftTrack.activePlaylistId === playlistId) {
          draftTrack.activePlaylistId = draftTrack.playlists[0].id;
        }
      });
      const project = get().project;
      if (project) {
        set({
          ...selectionAfter(project, state.selectedTrackId, state.selectedClip),
          selectedNoteId: null,
        });
      }
    },

    // ------------------------------------------------------------------- Clips

    deleteSelection: () => {
      const state = get();
      if (!state.project) return;
      const shuffle = state.editMode === 'shuffle';

      const range = state.rangeSelection;
      if (range && range.end - range.start > 0.005) {
        const { start, end, trackId } = range;
        state.mutate((draft) => {
          const tracks = trackId
            ? draft.tracks.filter((track) => track.id === trackId)
            : draft.tracks;
          for (const track of tracks) {
            const playlist = getActivePlaylist(track);
            clearRange(playlist.clips, start, end);
            if (shuffle) repackClips(playlist.clips);
          }
        });
        const project = get().project;
        if (project) {
          set({
            rangeSelection: null,
            selectedNoteId: null,
            ...selectionAfter(project, get().selectedTrackId, state.selectedClip),
          });
        }
        return;
      }

      const target = state.selectedClip;
      if (!target) return;
      state.mutate((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        if (!playlist) return;
        const index = playlist.clips.findIndex((clip) => clip.id === target.clipId);
        if (index >= 0) playlist.clips.splice(index, 1);
        if (shuffle) repackClips(playlist.clips);
      });
      set({ selectedClip: null, selectedNoteId: null });
    },

    splitClip: (trackId, playlistId, clipId, time) => {
      let rightId: string | null = null;
      get().mutate((draft) => {
        const { playlist } = findDraftPlaylist(draft, trackId, playlistId);
        if (!playlist) return;
        rightId = splitClipAt(playlist.clips, clipId, time);
      });
      if (rightId) {
        set({
          selectedTrackId: trackId,
          selectedClip: { trackId, playlistId, clipId: rightId },
          selectedNoteId: null,
          rangeSelection: null,
        });
      }
    },

    splitSelectedAtPlayhead: () => {
      const state = get();
      if (!state.project) return;
      const time = snapTime(
        state.project,
        state.playhead,
        state.editMode,
        state.snapDivision,
      );
      let target = state.selectedClip;
      const found = target ? findClip(state.project, target) : null;
      if (
        !target ||
        !found ||
        time <= found.clip.start + 0.02 ||
        time >= found.clip.start + found.clip.duration - 0.02
      ) {
        const trackId = state.selectedTrackId ?? state.project.tracks[0]?.id ?? null;
        const clip = trackId ? findClipAtTime(state.project, trackId, time) : null;
        const track = clip
          ? state.project.tracks.find((item) => item.id === trackId)
          : null;
        if (clip && track) {
          target = {
            trackId: track.id,
            playlistId: getActivePlaylist(track).id,
            clipId: clip.id,
          };
        } else {
          target = null;
        }
      }
      if (!target) {
        state.showToast('Move the playhead inside a clip to split it.', 'info');
        return;
      }
      const before = findClip(state.project, target);
      if (
        !before ||
        time <= before.clip.start + 0.02 ||
        time >= before.clip.start + before.clip.duration - 0.02
      ) {
        state.showToast('Playhead is too close to the clip edge.', 'info');
        return;
      }
      state.splitClip(target.trackId, target.playlistId, target.clipId, time);
    },

    duplicateSelectedClip: () => {
      const state = get();
      if (!state.project || !state.selectedClip) return;
      const target = state.selectedClip;
      const found = findClip(state.project, target);
      if (!found) return;
      const end = found.clip.start + found.clip.duration;
      let newStart = end;
      if (state.editMode === 'grid') {
        const grid = getGridSeconds(state.project, state.snapDivision);
        newStart = Math.ceil((end - 0.0001) / grid) * grid;
      }
      let newClipId: string | null = null;
      state.mutate((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        if (!playlist) return;
        let start = newStart;
        if (state.editMode === 'shuffle') {
          start =
            playlist.clips.reduce(
              (max, clip) => Math.max(max, clip.start + clip.duration),
              0,
            ) + 0.1;
        }
        const copy = duplicateClip(playlist.clips, target.clipId, start);
        if (copy) {
          newClipId = copy.id;
          if (state.editMode === 'shuffle') repackClips(playlist.clips);
        }
      });
      if (newClipId) {
        set({
          selectedClip: { ...target, clipId: newClipId },
          selectedTrackId: target.trackId,
          selectedNoteId: null,
          rangeSelection: null,
        });
      }
    },

    renameClip: (target, name) => {
      const cleaned = name.trim() || 'Clip';
      get().mutate((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        const clip = playlist?.clips.find((item) => item.id === target.clipId);
        if (clip) clip.name = cleaned;
      });
    },

    patchClip: (target, patch) => {
      get().updateLive((draft) => {
        const { playlist } = findDraftPlaylist(draft, target.trackId, target.playlistId);
        const clip = playlist?.clips.find((item) => item.id === target.clipId);
        if (!clip) return;
        Object.assign(clip, patch);
        normalizeClipFades(clip);
      });
    },

    // ------------------------------------------------------------ Import + record

    importAudioFiles: async (files, atTime) => {
      const state = get();
      if (!state.project || files.length === 0) return;
      const projectId = state.project.id;
      let startAt = Math.max(0, atTime ?? state.playhead);
      if (state.editMode === 'shuffle') {
        startAt = 0;
      } else if (atTime === undefined && state.editMode === 'grid') {
        startAt = snapTime(state.project, state.playhead, state.editMode, state.snapDivision);
      }
      const ctx = audioEngine.getContext();
      type Imported = {
        asset: Asset;
        track: Track;
        clip: Clip;
        playlistId: string;
      };
      const imported: Imported[] = [];
      for (const file of files) {
        try {
          const arrayBuffer = await file.arrayBuffer();
          const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
          const assetId = uid('asset');
          const asset: Asset = {
            id: assetId,
            name: file.name || 'Imported Audio',
            mimeType: file.type || 'audio/wav',
            duration: audioBuffer.duration,
            sampleRate: audioBuffer.sampleRate,
            channels: audioBuffer.numberOfChannels,
            peaks: computePeaksFromAudioBuffer(audioBuffer),
          };
          audioEngine.registerBuffer(assetId, audioBuffer);
          await putBlob(assetId, file);
          const playlist = createPlaylist('Main');
          const track = createTrack(
            1,
            (file.name || 'Audio').replace(/\.[^.]+$/, '').slice(0, 32),
            undefined,
            { playlists: [playlist], activePlaylistId: playlist.id },
          );
          const clip: Clip = {
            id: uid('clip'),
            kind: 'audio',
            assetId,
            name: file.name || asset.name,
            start: startAt,
            duration: audioBuffer.duration,
            offset: 0,
            gainDb: 0,
            fadeIn: 0,
            fadeOut: 0,
          };
          imported.push({ asset, track, clip, playlistId: playlist.id });
        } catch (error) {
          get().showToast(
            `Could not import "${file.name}": ${getErrorMessage(error)}`,
            'error',
          );
        }
      }
      if (imported.length === 0) return;
      if (get().project?.id !== projectId) return;

      get().mutate((draft) => {
        for (const item of imported) {
          draft.assets.push(item.asset);
          item.track.playlists[0].clips.push(item.clip);
          draft.tracks.push(item.track);
        }
      });
      const last = imported[imported.length - 1];
      set({
        selectedTrackId: last.track.id,
        selectedClip: {
          trackId: last.track.id,
          playlistId: last.playlistId,
          clipId: last.clip.id,
        },
        selectedNoteId: null,
        rangeSelection: null,
        rightOpen: true,
        rightTab: 'inspector',
      });
      get().showToast(
        `${imported.length} audio file${imported.length > 1 ? 's' : ''} imported`,
        'success',
      );
    },

    startRecording: async () => {
      const state = get();
      if (!state.project || state.isRecording) return;
      const candidateTrack =
        state.project.tracks.find(
          (track) => track.armed && track.type === 'instrument',
        ) ??
        state.project.tracks.find(
          (track) => track.id === state.selectedTrackId && track.type === 'instrument',
        ) ??
        state.project.tracks.find((track) => track.armed) ??
        state.project.tracks.find((track) => track.id === state.selectedTrackId) ??
        state.project.tracks[0] ??
        null;
      if (candidateTrack?.type === 'instrument') {
        await startMidiRecordingForTrack(candidateTrack.id);
        return;
      }
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        state.showToast('Microphone recording is not supported in this browser.', 'error');
        return;
      }

      const audioTracks = state.project.tracks.filter(
        (track) => track.type === 'audio',
      );
      let trackId =
        audioTracks.find((track) => track.armed)?.id ??
        audioTracks.find((track) => track.id === state.selectedTrackId)?.id ??
        audioTracks[0]?.id ??
        null;
      if (!trackId) {
        const newTrack = createTrack(state.project.tracks.length + 1);
        trackId = newTrack.id;
        state.mutate((draft) => {
          draft.tracks.push(newTrack);
        });
        set({ selectedTrackId: trackId });
      }
      state.mutate((draft) => {
        draft.tracks.forEach((track) => {
          track.armed = track.id === trackId;
        });
      });

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      } catch {
        get().showToast('Microphone permission was denied or no input is available.', 'error');
        return;
      }

      const current = get();
      if (!current.project || current.project.id !== state.project.id) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? mimeCandidates.find((candidate) => MediaRecorder.isTypeSupported(candidate))
          : undefined;
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        get().showToast('Could not initialise the microphone recorder.', 'error');
        return;
      }

      recordedChunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) recordedChunks.push(event.data);
      };

      try {
        recorder.start(200);
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        get().showToast('Could not start recording.', 'error');
        return;
      }

      const project = current.project;
      const track = project.tracks.find((item) => item.id === trackId) ?? project.tracks[0];
      if (!track) {
        recorder.stop();
        stream.getTracks().forEach((item) => item.stop());
        return;
      }
      recordPlaylistId = getActivePlaylist(track).id;
      recordTrackId = track.id;
      mediaRecorder = recorder;
      recordStream = stream;

      const cycleValid =
        project.cycle.enabled && project.cycle.end - project.cycle.start > 0.05;
      if (!get().isPlaying) {
        const end = getArrangementEnd(project);
        let start = get().playhead;
        if (cycleValid) {
          if (start >= project.cycle.end - 0.02) start = project.cycle.start;
          recordLoop = { start: project.cycle.start, end: project.cycle.end };
        } else {
          if (start >= end - 0.01) start = 0;
          recordLoop = null;
        }
        recordStartPosition = start;
        try {
          await audioEngine.play(project, start);
          set({ isPlaying: true, playhead: start });
        } catch (error) {
          recorder.stop();
          stream.getTracks().forEach((item) => item.stop());
          mediaRecorder = null;
          recordStream = null;
          recordLoop = null;
          get().showToast(`Could not start recording: ${getErrorMessage(error)}`, 'error');
          return;
        }
      } else {
        recordStartPosition = audioEngine.getPosition();
        recordLoop = cycleValid
          ? { start: project.cycle.start, end: project.cycle.end }
          : null;
      }

      set({ isRecording: true });
      get().showToast(
        recordLoop
          ? 'Loop recording started — each pass becomes a take'
          : 'Recording started',
        'info',
      );
    },

    stopRecording: async () => {
      if (midiRec) {
        finishMidiRecording();
        set({ isRecording: false });
        return;
      }
      const recorder = mediaRecorder;
      if (!recorder) {
        recordLoop = null;
        set({ isRecording: false });
        return;
      }
      const stream = recordStream;
      const trackId = recordTrackId;
      const playlistId = recordPlaylistId;
      const startPos = recordStartPosition;
      const loop = recordLoop;
      recordLoop = null;
      mediaRecorder = null;
      recordStream = null;
      recordTrackId = null;
      recordPlaylistId = null;
      set({ isRecording: false });

      const stopped = new Promise<void>((resolve) => {
        if (recorder.state === 'inactive') {
          resolve();
          return;
        }
        recorder.addEventListener('stop', () => resolve(), { once: true });
      });
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Recorder already stopped.
        }
      }
      await stopped;
      stream?.getTracks().forEach((track) => track.stop());

      const chunks = recordedChunks;
      recordedChunks = [];
      if (chunks.length === 0) {
        get().showToast('Recording was empty.', 'error');
        return;
      }

      try {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const ctx = audioEngine.getContext();
        const audioBuffer = await ctx.decodeAudioData(await blob.arrayBuffer());

        if (loop) {
          const segments = planLoopRecordSegments(audioBuffer.duration, startPos, loop);
          if (segments.length === 0) {
            get().showToast('Recording was too short for a loop take.', 'info');
            return;
          }
          const prepared: Array<{
            asset: Asset;
            segment: (typeof segments)[number];
          }> = [];
          for (const segment of segments) {
            const sliced = sliceAudioBuffer(
              ctx,
              audioBuffer,
              segment.bufferStart,
              segment.bufferEnd,
            );
            recordingCounter += 1;
            const assetId = uid('asset');
            const channels: Float32Array[] = [];
            for (let channel = 0; channel < sliced.numberOfChannels; channel += 1) {
              channels.push(sliced.getChannelData(channel));
            }
            const wavBlob = encodePcm16Wav(channels, sliced.sampleRate);
            const asset: Asset = {
              id: assetId,
              name: `Loop Take ${recordingCounter}`,
              mimeType: 'audio/wav',
              duration: sliced.duration,
              sampleRate: sliced.sampleRate,
              channels: sliced.numberOfChannels,
              peaks: computePeaksFromAudioBuffer(sliced),
            };
            audioEngine.registerBuffer(assetId, sliced);
            await putBlob(assetId, wavBlob);
            prepared.push({ asset, segment });
          }
          if (!get().project) return;
          let createdCount = 0;
          let targetTrackId: string | null = trackId ?? null;
          get().mutate((draft) => {
            let track =
              draft.tracks.find((item) => item.id === trackId) ??
              draft.tracks.find((item) => item.type === 'audio') ??
              draft.tracks[0];
            if (!track) {
              track = createTrack(draft.tracks.length + 1);
              draft.tracks.push(track);
            }
            targetTrackId = track.id;
            for (const item of prepared) {
              draft.assets.push(item.asset);
              const name = nextNumberedName(
                track.playlists.map((playlist) => playlist.name),
                'Take',
              );
              const playlist = createPlaylist(name);
              playlist.clips.push({
                id: uid('clip'),
                kind: 'audio',
                assetId: item.asset.id,
                name,
                start: Math.max(0, item.segment.timelineStart),
                duration: item.asset.duration,
                offset: 0,
                gainDb: 0,
                fadeIn: 0,
                fadeOut: 0,
              });
              track.playlists.push(playlist);
              createdCount += 1;
            }
          });
          if (createdCount > 0 && targetTrackId) {
            set({
              selectedTrackId: targetTrackId,
              selectedClip: null,
              selectedNoteId: null,
              rangeSelection: null,
              bottomPanel: 'comp',
              rightOpen: true,
              rightTab: 'inspector',
            });
            get().showToast(
              `Recorded ${createdCount} loop take${createdCount === 1 ? '' : 's'} — drag from take lanes to comp`,
              'success',
            );
          }
          return;
        }

        recordingCounter += 1;
        const assetId = uid('asset');
        const asset: Asset = {
          id: assetId,
          name: `Recording ${recordingCounter}`,
          mimeType: blob.type || 'audio/webm',
          duration: audioBuffer.duration,
          sampleRate: audioBuffer.sampleRate,
          channels: audioBuffer.numberOfChannels,
          peaks: computePeaksFromAudioBuffer(audioBuffer),
        };
        audioEngine.registerBuffer(assetId, audioBuffer);
        await putBlob(assetId, blob);

        if (!get().project) return;
        let clipId = '';
        let targetTrackId: string | null = trackId;
        let targetPlaylistId: string | null = playlistId;
        get().mutate((draft) => {
          draft.assets.push(asset);
          let track = draft.tracks.find((item) => item.id === trackId) ?? draft.tracks[0];
          if (!track) {
            track = createTrack(draft.tracks.length + 1);
            draft.tracks.push(track);
          }
          const playlist =
            track.playlists.find((item) => item.id === playlistId) ??
            getActivePlaylist(track);
          const clip: Clip = {
            id: uid('clip'),
            kind: 'audio',
            assetId,
            name: asset.name,
            start: Math.max(0, startPos),
            duration: audioBuffer.duration,
            offset: 0,
            gainDb: 0,
            fadeIn: 0,
            fadeOut: 0,
          };
          playlist.clips.push(clip);
          if (get().editMode === 'shuffle') repackClips(playlist.clips);
          clipId = clip.id;
          targetTrackId = track.id;
          targetPlaylistId = playlist.id;
        });
        if (clipId && targetTrackId && targetPlaylistId) {
          set({
            selectedTrackId: targetTrackId,
            selectedClip: {
              trackId: targetTrackId,
              playlistId: targetPlaylistId,
              clipId,
            },
            selectedNoteId: null,
            rangeSelection: null,
            rightOpen: true,
            rightTab: 'inspector',
          });
        }
        get().showToast('Take added to the timeline', 'success');
      } catch (error) {
        get().showToast(
          `Could not decode the recording: ${getErrorMessage(error)}`,
          'error',
        );
      }
    },

    // ----------------------------------------------------------- Markers + automation

    addMarkerAtPlayhead: () => {
      const state = get();
      if (!state.project) return;
      const time = snapTime(
        state.project,
        state.playhead,
        state.editMode,
        state.snapDivision,
      );
      state.mutate((draft) => {
        let index = draft.markers.length + 1;
        while (draft.markers.some((marker) => marker.name === `Marker ${index}`)) {
          index += 1;
        }
        const marker: Marker = {
          id: uid('mrk'),
          time,
          name: `Marker ${index}`,
          color: TRACK_COLORS[draft.markers.length % TRACK_COLORS.length],
        };
        draft.markers.push(marker);
      });
      set({ rightOpen: true, rightTab: 'markers' });
      state.showToast('Marker added', 'success');
    },

    renameMarker: (id, name) => {
      const cleaned = name.trim() || 'Marker';
      get().mutate((draft) => {
        const marker = draft.markers.find((item) => item.id === id);
        if (marker) marker.name = cleaned;
      });
    },

    deleteMarker: (id) => {
      get().mutate((draft) => {
        draft.markers = draft.markers.filter((marker) => marker.id !== id);
      });
    },

    addAutomationPoint: (trackId, time, gainDb) => {
      const point = {
        id: uid('auto'),
        time: Math.max(0, time),
        gainDb: clamp(gainDb, -60, 6),
      };
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) track.automation.push(point);
      });
    },

    removeAutomationPoint: (trackId, pointId) => {
      get().mutate((draft) => {
        const track = findDraftTrack(draft, trackId);
        if (track) {
          track.automation = track.automation.filter((point) => point.id !== pointId);
        }
      });
    },

    // ------------------------------------------------------------------ Export

    exportWav: async () => {
      const state = get();
      if (!state.project || state.isExporting) return;
      set({ isExporting: true });
      try {
        const buffers = new Map<string, AudioBuffer>();
        for (const asset of state.project.assets) {
          const buffer = audioEngine.getBuffer(asset.id);
          if (buffer) buffers.set(asset.id, buffer);
        }
        const blob = await renderProjectToWav(state.project, buffers);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${sanitizeFilename(state.project.title)}.wav`;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        get().showToast('WAV mixdown exported', 'success');
      } catch (error) {
        get().showToast(`Export failed: ${getErrorMessage(error)}`, 'error');
      } finally {
        set({ isExporting: false });
      }
    },
  };
});

// Keep the audio engine in sync with every document change, including undo/redo and live gestures.
useStudioStore.subscribe((state, previous) => {
  if (
    state.project &&
    previous.project &&
    state.project.id === previous.project.id &&
    state.project !== previous.project
  ) {
    audioEngine.updateProject(state.project);
  }
});
