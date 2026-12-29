import {
  DEFAULT_KEY,
  TRACK_COLORS,
  type Asset,
  type AutomationPoint,
  type Bus,
  type Clip,
  type EditMode,
  type InstrumentSettings,
  type InstrumentType,
  type MidiNote,
  type Playlist,
  type Project,
  type ProjectSummary,
  type ReturnTrack,
  type SelectedClip,
  type SnapDivision,
  type Track,
  type TempoEvent,
  type TrackEffects,
  type TrackSend,
  type VcaGroup,
} from '../types';
import {
  formatMusicalPosition,
  snapToGrid,
  type TempoProject,
} from './tempo';

export function uid(prefix = 'id'): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${random}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function dbToGain(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number): number {
  if (gain <= 0) return -60;
  return 20 * Math.log10(gain);
}

export function formatDb(db: number): string {
  if (db <= -59.95) return '-∞ dB';
  const rounded = Math.round(db * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} dB`;
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function getBeatSeconds(project: Pick<Project, 'bpm'>): number {
  return 60 / project.bpm;
}

export function getBarSeconds(
  project: Pick<Project, 'bpm' | 'timeSigNum' | 'timeSigDen'>,
): number {
  return getBeatSeconds(project) * project.timeSigNum * (4 / project.timeSigDen);
}

export function getGridSeconds(
  project: Pick<Project, 'bpm' | 'timeSigNum' | 'timeSigDen'>,
  division: SnapDivision,
): number {
  const bar = getBarSeconds(project);
  switch (division) {
    case 'bar':
      return bar;
    case '1/2':
      return bar / 2;
    case '1/4':
      return bar / 4;
    case '1/8':
      return bar / 8;
    case '1/16':
      return bar / 16;
    default:
      return bar / 4;
  }
}

export const SNAP_LABELS: Record<SnapDivision, string> = {
  bar: '1 Bar',
  '1/2': '1/2 Note',
  '1/4': '1/4 Note',
  '1/8': '1/8 Note',
  '1/16': '1/16 Note',
};

export function snapTime(
  project: TempoProject,
  time: number,
  editMode: EditMode,
  division: SnapDivision,
): number {
  if (editMode !== 'grid') return Math.max(0, time);
  return snapToGrid(project, time, division);
}

export function formatBarsBeats(project: TempoProject, time: number): string {
  const { bar, beat, tick } = formatMusicalPosition(project, time);
  return `${String(bar).padStart(3, '0')}|${beat}|${String(tick).padStart(3, '0')}`;
}

export function getActivePlaylist(track: Track): Playlist {
  return (
    track.playlists.find((playlist) => playlist.id === track.activePlaylistId) ??
    track.playlists[0]
  );
}

export function getArrangementEnd(project: Project): number {
  let end = 0;
  for (const track of project.tracks) {
    const playlist = getActivePlaylist(track);
    if (!playlist) continue;
    for (const clip of playlist.clips) {
      end = Math.max(end, clip.start + clip.duration);
    }
  }
  return end;
}

export function getTimelineDuration(project: Project): number {
  const barSec = getBarSeconds(project);
  const maxTime = Math.max(
    getArrangementEnd(project),
    project.cycle.enabled ? project.cycle.end : 0,
    16 * barSec,
  );
  const bars = Math.ceil(maxTime / barSec) + 4;
  return bars * barSec;
}

export function findClip(
  project: Project,
  selected: SelectedClip | null,
): { track: Track; playlist: Playlist; clip: Clip } | null {
  if (!selected) return null;
  const track = project.tracks.find((t) => t.id === selected.trackId);
  if (!track) return null;
  const playlist = track.playlists.find((p) => p.id === selected.playlistId);
  if (!playlist) return null;
  const clip = playlist.clips.find((c) => c.id === selected.clipId);
  if (!clip) return null;
  return { track, playlist, clip };
}

export function findAsset(project: Project, assetId: string | undefined): Asset | undefined {
  if (!assetId) return undefined;
  return project.assets.find((asset) => asset.id === assetId);
}

export function findClipAtTime(
  project: Project,
  trackId: string,
  time: number,
): Clip | null {
  const track = project.tracks.find((t) => t.id === trackId);
  if (!track) return null;
  const playlist = getActivePlaylist(track);
  return (
    playlist.clips.find(
      (clip) => time >= clip.start && time <= clip.start + clip.duration,
    ) ?? null
  );
}

export function getAutomationValueAt(
  points: AutomationPoint[],
  time: number,
): number {
  if (points.length === 0) return 0;
  const sorted = [...points].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) return sorted[0].gainDb;
  const last = sorted[sorted.length - 1];
  if (time >= last.time) return last.gainDb;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time;
      if (span <= 0) return b.gainDb;
      const t = (time - a.time) / span;
      return a.gainDb + (b.gainDb - a.gainDb) * t;
    }
  }
  return last.gainDb;
}

export function defaultEffects(): TrackEffects {
  return {
    eqEnabled: false,
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0,
    compEnabled: false,
    compThresholdDb: -18,
    compRatio: 4,
  };
}

export function createPlaylist(name = 'Main'): Playlist {
  return { id: uid('pl'), name, clips: [] };
}

export const DEFAULT_RETURN_IDS = {
  reverb: 'ret-reverb',
  delay: 'ret-delay',
} as const;

export function createDefaultReturns(): ReturnTrack[] {
  return [
    {
      id: DEFAULT_RETURN_IDS.reverb,
      name: 'Reverb',
      gainDb: 0,
      effect: 'reverb',
      params: { delayTime: 0.3, feedback: 0.3 },
    },
    {
      id: DEFAULT_RETURN_IDS.delay,
      name: 'Delay',
      gainDb: -3,
      effect: 'delay',
      params: { delayTime: 0.45, feedback: 0.36 },
    },
  ];
}

export function createDefaultSends(): TrackSend[] {
  return createDefaultReturns().map((ret) => ({
    id: uid('snd'),
    returnId: ret.id,
    gainDb: -60,
    preFader: false,
  }));
}

export const INSTRUMENT_INFO: Record<
  InstrumentType,
  { label: string; short: string; description: string }
> = {
  keys: {
    label: 'Studio Keys',
    short: 'KEYS',
    description: 'Warm polyphonic keys with a soft filter and gentle tremolo.',
  },
  bass: {
    label: 'Sub Bass',
    short: 'BASS',
    description: 'Round low-end bass synth with a sine sub layer.',
  },
  lead: {
    label: 'Pulse Lead',
    short: 'LEAD',
    description: 'Bright detuned saw and square lead for hooks and riffs.',
  },
  drums: {
    label: 'Drum Kit',
    short: 'DRUMS',
    description: 'Synth kit: C2 kick, D2 snare, D#2 clap, F#2 hat, A#2 open hat.',
  },
};

export function defaultInstrument(type: InstrumentType): InstrumentSettings {
  switch (type) {
    case 'bass':
      return { type, gainDb: 0, attack: 0.006, release: 0.14, cutoff: 750 };
    case 'lead':
      return { type, gainDb: -2, attack: 0.01, release: 0.18, cutoff: 3400 };
    case 'drums':
      return { type, gainDb: 0, attack: 0.002, release: 0.08, cutoff: 6000 };
    case 'keys':
    default:
      return { type: 'keys', gainDb: -3, attack: 0.02, release: 0.25, cutoff: 2600 };
  }
}

export function cloneMidiNotes(notes: MidiNote[] | undefined): MidiNote[] {
  return (notes ?? []).map((note) => ({ ...note }));
}

export function createMidiClip(
  name: string,
  start: number,
  duration: number,
  notes: MidiNote[] = [],
): Clip {
  return {
    id: uid('clip'),
    kind: 'midi',
    name,
    start: Math.max(0, start),
    duration: Math.max(0.1, duration),
    offset: 0,
    gainDb: 0,
    fadeIn: 0,
    fadeOut: 0,
    notes,
  };
}

export function createTrack(
  index: number,
  name?: string,
  color?: string,
  overrides: Partial<Track> = {},
): Track {
  const playlist = createPlaylist('Main');
  return {
    id: uid('trk'),
    name: name ?? `Audio ${index}`,
    type: 'audio',
    color: color ?? TRACK_COLORS[(index - 1) % TRACK_COLORS.length],
    gainDb: 0,
    pan: 0,
    muted: false,
    soloed: false,
    armed: false,
    output: 'master',
    effects: defaultEffects(),
    playlists: [playlist],
    activePlaylistId: playlist.id,
    automation: [],
    sends: createDefaultSends(),
    vcaGroupId: null,
    ...overrides,
  };
}

export function createInstrumentTrack(
  index: number,
  instrumentType: InstrumentType,
  name?: string,
  color?: string,
  overrides: Partial<Track> = {},
): Track {
  const info = INSTRUMENT_INFO[instrumentType];
  return createTrack(index, name ?? info.label, color, {
    type: 'instrument',
    instrument: defaultInstrument(instrumentType),
    ...overrides,
  });
}

export function createDefaultBuses(): Bus[] {
  return [
    { id: 'bus-a', name: 'Bus A', gainDb: 0 },
    { id: 'bus-b', name: 'Bus B', gainDb: 0 },
  ];
}

export function createEmptyProject(title = 'Untitled Session'): Project {
  const now = new Date().toISOString();
  const firstTrack = createTrack(1, 'Audio 1');
  return {
    id: uid('prj'),
    schemaVersion: 3,
    title,
    bpm: 92,
    timeSigNum: 4,
    timeSigDen: 4,
    key: DEFAULT_KEY,
    tracks: [firstTrack],
    buses: createDefaultBuses(),
    returns: createDefaultReturns(),
    vcas: [],
    tempoEvents: [],
    assets: [],
    markers: [],
    cycle: { enabled: false, start: 0, end: 0 },
    master: { gainDb: 0, limiter: true },
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeClip(clip: Clip): Clip {
  const legacy = clip as Clip & { kind?: 'audio' | 'midi'; assetId?: string };
  const kind: 'audio' | 'midi' =
    legacy.kind ?? (legacy.assetId ? 'audio' : 'midi');
  const base: Clip = {
    ...clip,
    kind,
    assetId: kind === 'audio' ? legacy.assetId : undefined,
    offset: kind === 'audio' ? clip.offset ?? 0 : 0,
    gainDb: clip.gainDb ?? 0,
    fadeIn: clip.fadeIn ?? 0,
    fadeOut: clip.fadeOut ?? 0,
  };
  if (kind === 'midi') {
    base.notes = (clip.notes ?? []).map((note) => ({ ...note }));
  } else {
    delete base.notes;
  }
  normalizeClipFades(base);
  return base;
}

/** Brings sessions created by earlier schema versions up to the current shape. */
export function migrateProject(input: Project): Project {
  const project = { ...input } as Project;
  project.schemaVersion = 3;
  project.returns =
    Array.isArray(project.returns) && project.returns.length > 0
      ? project.returns.map((ret) => ({
          ...ret,
          params: {
            delayTime: clamp(ret.params?.delayTime ?? 0.45, 0.05, 2),
            feedback: clamp(ret.params?.feedback ?? 0.36, 0, 0.85),
          },
        }))
      : createDefaultReturns();
  project.vcas = Array.isArray(project.vcas) ? project.vcas : [];
  project.tempoEvents = Array.isArray(project.tempoEvents)
    ? project.tempoEvents
        .filter(
          (event: TempoEvent) =>
            event.time > 0.0001 && Number.isFinite(event.bpm) && event.bpm > 0,
        )
        .map((event: TempoEvent) => ({
          id: event.id || uid('tempo'),
          time: event.time,
          bpm: clamp(event.bpm, 30, 300),
        }))
        .sort((a: TempoEvent, b: TempoEvent) => a.time - b.time)
    : [];
  project.buses =
    Array.isArray(project.buses) && project.buses.length > 0
      ? project.buses
      : createDefaultBuses();
  project.assets = Array.isArray(project.assets) ? project.assets : [];
  project.markers = Array.isArray(project.markers) ? project.markers : [];
  project.cycle = project.cycle ?? { enabled: false, start: 0, end: 0 };
  const master = project.master ?? { gainDb: 0, limiter: true };
  project.master = {
    gainDb: master.gainDb ?? 0,
    limiter: master.limiter ?? true,
  };

  project.tracks = (project.tracks ?? []).map((rawTrack) => {
    const legacy = rawTrack as Track & {
      sends?: TrackSend[];
      vcaGroupId?: string | null;
      instrument?: InstrumentSettings;
    };
    const isInstrument = legacy.type === 'instrument';
    const instrument = isInstrument
      ? {
          ...defaultInstrument(legacy.instrument?.type ?? 'keys'),
          ...(legacy.instrument ?? {}),
        }
      : undefined;
    const existingSends = Array.isArray(legacy.sends) ? legacy.sends : [];
    const sends: TrackSend[] = project.returns.map((ret) => {
      const existing = existingSends.find((send) => send.returnId === ret.id);
      return existing
        ? {
            ...existing,
            gainDb: clamp(existing.gainDb ?? -60, -60, 6),
            preFader: Boolean(existing.preFader),
          }
        : {
            id: uid('snd'),
            returnId: ret.id,
            gainDb: -60,
            preFader: false,
          };
    });
    const playlists =
      Array.isArray(rawTrack.playlists) && rawTrack.playlists.length > 0
        ? rawTrack.playlists.map((playlist) => ({
            ...playlist,
            clips: (playlist.clips ?? []).map(normalizeClip),
          }))
        : [createPlaylist('Main')];
    return {
      ...legacy,
      type: isInstrument ? 'instrument' : 'audio',
      effects: { ...defaultEffects(), ...(legacy.effects ?? {}) },
      playlists,
      activePlaylistId: playlists.some(
        (playlist) => playlist.id === legacy.activePlaylistId,
      )
        ? legacy.activePlaylistId
        : playlists[0].id,
      automation: Array.isArray(legacy.automation) ? legacy.automation : [],
      instrument,
      sends,
      vcaGroupId: legacy.vcaGroupId ?? null,
    };
  });
  return project;
}

export function summarizeProject(project: Project): ProjectSummary {
  const clipCount = project.tracks.reduce(
    (sum, track) => sum + getActivePlaylist(track).clips.length,
    0,
  );
  return {
    id: project.id,
    title: project.title,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    isDemo: project.isDemo,
    trackCount: project.tracks.length,
    clipCount,
  };
}

export function normalizeClipFades(clip: Clip): void {
  const maxTotal = Math.max(0, clip.duration);
  clip.fadeIn = clamp(clip.fadeIn, 0, maxTotal);
  clip.fadeOut = clamp(clip.fadeOut, 0, Math.max(0, maxTotal - clip.fadeIn));
}
