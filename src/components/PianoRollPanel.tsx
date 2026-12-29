import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Eraser, Magnet, Music2, Pencil, Trash2 } from 'lucide-react';
import {
  clamp,
  findClip,
  INSTRUMENT_INFO,
  snapTime,
} from '../lib/project';
import {
  getBeatsPerBar,
  getGridLines,
  getGridStepAt,
  getTempoAt,
  secondsToBeats,
} from '../lib/tempo';
import { isBlackKey, pitchName } from '../lib/midi';
import { useStudioStore } from '../store/useStudioStore';
import {
  PIANO_MAX_PITCH,
  PIANO_MIN_PITCH,
  type Clip,
  type InstrumentType,
  type MidiNote,
  type SelectedClip,
  type Track,
} from '../types';
import { DockHeader } from './DockHeader';
import { LiveSlider } from './common';

const ROW_H = 12;
const PX_PER_SEC = 64;
const MIN_NOTE_DURATION = 0.04;
const DRUM_LABELS: Record<number, string> = {
  36: 'Kick',
  38: 'Snare',
  39: 'Clap',
  42: 'Hat',
  46: 'Open Hat',
};
const PITCHES: number[] = Array.from(
  { length: PIANO_MAX_PITCH - PIANO_MIN_PITCH + 1 },
  (_, index) => PIANO_MAX_PITCH - index,
);

function EmptyMidiPanel() {
  const project = useStudioStore((state) => state.project);
  const openPianoRoll = useStudioStore((state) => state.openPianoRoll);
  if (!project) return null;
  const clips: Array<{ track: Track; target: SelectedClip; clipName: string; notes: number }> = [];
  for (const track of project.tracks) {
    const playlist =
      track.playlists.find((item) => item.id === track.activePlaylistId) ??
      track.playlists[0];
    for (const clip of playlist?.clips ?? []) {
      if (clip.kind === 'midi') {
        clips.push({
          track,
          target: { trackId: track.id, playlistId: playlist.id, clipId: clip.id },
          clipName: clip.name,
          notes: clip.notes?.length ?? 0,
        });
      }
    }
  }
  return (
    <section className="mixer-panel midi-panel" aria-label="Piano Roll">
      <DockHeader info={<span className="dock-context-text">No MIDI clip selected</span>} />
      <div className="dock-empty">
        <div className="dock-empty-icon">
          <Music2 size={22} />
        </div>
        <strong>Select or create a MIDI clip</strong>
        <span>
          Use the <b>+ Track</b> menu to add an instrument track, or double-click any
          purple MIDI clip on the timeline.
        </span>
        {clips.length > 0 ? (
          <div className="dock-empty-list">
            {clips.map((item) => (
              <button
                key={item.target.clipId}
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() =>
                  openPianoRoll(
                    item.target.trackId,
                    item.target.playlistId,
                    item.target.clipId,
                  )
                }
              >
                <Music2 size={12} />
                {item.clipName} · {item.track.name} · {item.notes} notes
              </button>
            ))}
          </div>
        ) : (
          <span className="dock-empty-note">No MIDI clips in this session yet.</span>
        )}
      </div>
    </section>
  );
}

function PianoRollEditor({
  track,
  clip,
  target,
}: {
  track: Track;
  clip: Clip;
  target: SelectedClip;
}) {
  const project = useStudioStore((state) => state.project);
  const selectedNoteId = useStudioStore((state) => state.selectedNoteId);
  const snapDivision = useStudioStore((state) => state.snapDivision);
  const editMode = useStudioStore((state) => state.editMode);
  const selectNote = useStudioStore((state) => state.selectNote);
  const addMidiNote = useStudioStore((state) => state.addMidiNote);
  const deleteNote = useStudioStore((state) => state.deleteNote);
  const deleteSelectedNote = useStudioStore((state) => state.deleteSelectedNote);
  const setTrackInstrumentType = useStudioStore((state) => state.setTrackInstrumentType);
  const quantizeSelectedNotes = useStudioStore((state) => state.quantizeSelectedNotes);
  const transposeSelectedNotes = useStudioStore((state) => state.transposeSelectedNotes);
  const [eraseMode, setEraseMode] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const keyboardRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const instrument = track.instrument;

  useEffect(() => {
    setEraseMode(false);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 138;
      scrollRef.current.scrollLeft = 0;
    }
    if (keyboardRef.current) {
      keyboardRef.current.style.transform = 'translateY(-138px)';
    }
  }, [target.clipId, target.trackId, target.playlistId]);

  if (!project || !instrument) return null;

  const clipEnd = clip.start + clip.duration;
  const gridLines = getGridLines(
    project,
    clip.start,
    clipEnd + 0.001,
    snapDivision,
    true,
  );
  const barLines = gridLines.filter((line) => line.kind === 'bar');
  const clipBeats =
    secondsToBeats(project, clipEnd) - secondsToBeats(project, clip.start);
  const totalBars = Math.max(1, Math.ceil(clipBeats / getBeatsPerBar(project) - 1e-6));
  const gridWidth = Math.max(180, clip.duration * PX_PER_SEC);
  const gridHeight = PITCHES.length * ROW_H;
  const notes = clip.notes ?? [];
  const selectedNote = selectedNoteId
    ? notes.find((note) => note.id === selectedNoteId)
    : undefined;
  const snapLocal = (value: number): number => {
    const state = useStudioStore.getState();
    if (state.editMode !== 'grid') return Math.max(0, value);
    const absolute = clip.start + Math.max(0, value);
    return Math.max(0, snapTime(project, absolute, 'grid', snapDivision) - clip.start);
  };
  const defaultNoteLength = (startLocal: number): number => {
    if (editMode === 'grid') {
      return Math.max(
        0.1,
        getGridStepAt(project, clip.start + startLocal, snapDivision),
      );
    }
    return Math.max(0.15, (60 / getTempoAt(project, clip.start)) * 0.5);
  };

  const applyNoteLive = (noteId: string, patch: Partial<MidiNote>) => {
    const state = useStudioStore.getState();
    state.updateLive((draft) => {
      const draftTrack = draft.tracks.find((item) => item.id === target.trackId);
      const playlist = draftTrack?.playlists.find(
        (item) => item.id === target.playlistId,
      );
      const draftClip = playlist?.clips.find((item) => item.id === target.clipId);
      const note = draftClip?.notes?.find((item) => item.id === noteId);
      if (!draftClip || !note) return;
      if (patch.pitch !== undefined) {
        note.pitch = clamp(Math.round(patch.pitch), 0, 127);
      }
      if (patch.velocity !== undefined) {
        note.velocity = clamp(Math.round(patch.velocity), 1, 127);
      }
      if (patch.start !== undefined) {
        note.start = clamp(patch.start, 0, Math.max(0, draftClip.duration - note.duration));
      }
      if (patch.duration !== undefined) {
        note.duration = clamp(
          patch.duration,
          MIN_NOTE_DURATION,
          Math.max(MIN_NOTE_DURATION, draftClip.duration - note.start),
        );
      }
    });
  };

  const startNoteDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    note: MidiNote,
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const state = useStudioStore.getState();
    state.selectNote(note.id);
    if (eraseMode || event.altKey) {
      state.deleteNote(target, note.id);
      return;
    }
    const targetElement = event.target as HTMLElement;
    const resizing = targetElement.dataset.resize === 'true';
    const origin: MidiNote = { ...note };
    const startX = event.clientX;
    const startY = event.clientY;
    const clipDuration = clip.duration;
    state.beginGesture();

    const onMove = (moveEvent: PointerEvent) => {
      const current = useStudioStore.getState();
      const dx = (moveEvent.clientX - startX) / PX_PER_SEC;
      const dy = moveEvent.clientY - startY;
      if (resizing) {
        let nextDuration = origin.duration + dx;
        if (current.editMode === 'grid' && current.project) {
          const anchor = clip.start + origin.start;
          const snappedEnd = snapTime(
            current.project,
            anchor + nextDuration,
            'grid',
            current.snapDivision,
          );
          nextDuration = Math.max(MIN_NOTE_DURATION, snappedEnd - anchor);
        }
        nextDuration = clamp(
          nextDuration,
          MIN_NOTE_DURATION,
          Math.max(MIN_NOTE_DURATION, clipDuration - origin.start),
        );
        applyNoteLive(origin.id, { duration: nextDuration });
      } else {
        const snappedStart = snapLocal(origin.start + dx);
        const nextStart = clamp(
          snappedStart,
          0,
          Math.max(0, clipDuration - origin.duration),
        );
        const pitchDelta = Math.round(dy / ROW_H);
        const nextPitch = Math.min(
          PIANO_MAX_PITCH,
          Math.max(PIANO_MIN_PITCH, origin.pitch - pitchDelta),
        );
        applyNoteLive(origin.id, { start: nextStart, pitch: nextPitch });
      }
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-dragging-note');
      useStudioStore.getState().endGesture();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    document.body.classList.add('is-dragging-note');
  };

  const handleGridPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const grid = gridRef.current;
    if (!grid) return;
    const rect = grid.getBoundingClientRect();
    const x = Math.max(0, event.clientX - rect.left);
    const y = event.clientY - rect.top;
    const state = useStudioStore.getState();
    let start = snapLocal(x / PX_PER_SEC);
    start = clamp(start, 0, Math.max(0, clip.duration - MIN_NOTE_DURATION));
    const pitch = clamp(
      PIANO_MAX_PITCH - Math.floor(y / ROW_H),
      PIANO_MIN_PITCH,
      PIANO_MAX_PITCH,
    );
    const duration = Math.min(
      Math.max(defaultNoteLength(start), MIN_NOTE_DURATION),
      Math.max(MIN_NOTE_DURATION, clip.duration - start),
    );
    state.addMidiNote(target, pitch, start, duration, 100);
  };

  const rowsHeight = gridHeight;
  const rowLines = `repeating-linear-gradient(to bottom, transparent 0, transparent ${
    ROW_H - 1
  }px, var(--pr-row-line) ${ROW_H - 1}px, var(--pr-row-line) ${ROW_H}px)`;

  return (
    <section className="mixer-panel midi-panel" aria-label="Piano Roll">
      <DockHeader
        info={
          <div className="pr-info">
            <strong>{clip.name}</strong>
            <span>
              {track.name} · {totalBars} bar{totalBars === 1 ? '' : 's'} ·{' '}
              {notes.length} note{notes.length === 1 ? '' : 's'} ·{' '}
              {INSTRUMENT_INFO[instrument.type].label}
            </span>
          </div>
        }
      />

      <div className="pr-toolbar">
        <div className="segmented pr-tools" role="group" aria-label="Piano roll tool">
          <button
            type="button"
            className={`seg-button ${!eraseMode ? 'active' : ''}`}
            onClick={() => setEraseMode(false)}
            title="Draw tool: click the grid to add notes, drag notes to move, drag the right edge to resize"
          >
            <Pencil size={12} />
            Draw
          </button>
          <button
            type="button"
            className={`seg-button ${eraseMode ? 'active' : ''}`}
            onClick={() => setEraseMode(true)}
            title="Erase tool: click a note to remove it"
          >
            <Eraser size={12} />
            Erase
          </button>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-xs pr-quantize"
          title={
            selectedNote
              ? `Quantize the selected note start to ${snapDivision} (Q)`
              : `Quantize all note starts in this clip to ${snapDivision} (Q)`
          }
          onClick={quantizeSelectedNotes}
        >
          <Magnet size={12} />
          Quantize
        </button>

        <label className="pr-preset">
          <span>Inst</span>
          <select
            value={instrument.type}
            aria-label="Instrument preset"
            onChange={(event) =>
              setTrackInstrumentType(track.id, event.currentTarget.value as InstrumentType)
            }
          >
            {(Object.keys(INSTRUMENT_INFO) as InstrumentType[]).map((type) => (
              <option key={type} value={type}>
                {INSTRUMENT_INFO[type].label}
              </option>
            ))}
          </select>
        </label>

        <label className="pr-param" title="Instrument output level">
          <span>Level</span>
          <LiveSlider
            value={instrument.gainDb}
            min={-24}
            max={6}
            step={0.1}
            resetTo={0}
            ariaLabel="Instrument level"
            apply={(draft, value) => {
              const item = draft.tracks.find((entry) => entry.id === track.id);
              if (item?.instrument) item.instrument.gainDb = value;
            }}
          />
          <em>{instrument.gainDb.toFixed(1)} dB</em>
        </label>

        <label className={`pr-param ${instrument.type === 'drums' ? 'is-disabled' : ''}`}>
          <span>Attack</span>
          <LiveSlider
            value={instrument.attack}
            min={0.001}
            max={1.5}
            step={0.005}
            resetTo={0.01}
            disabled={instrument.type === 'drums'}
            ariaLabel="Instrument amp attack"
            apply={(draft, value) => {
              const item = draft.tracks.find((entry) => entry.id === track.id);
              if (item?.instrument) item.instrument.attack = value;
            }}
          />
          <em>{instrument.attack.toFixed(2)} s</em>
        </label>

        <label className={`pr-param ${instrument.type === 'drums' ? 'is-disabled' : ''}`}>
          <span>Release</span>
          <LiveSlider
            value={instrument.release}
            min={0.02}
            max={2}
            step={0.01}
            resetTo={0.2}
            disabled={instrument.type === 'drums'}
            ariaLabel="Instrument amp release"
            apply={(draft, value) => {
              const item = draft.tracks.find((entry) => entry.id === track.id);
              if (item?.instrument) item.instrument.release = value;
            }}
          />
          <em>{instrument.release.toFixed(2)} s</em>
        </label>

        <label className={`pr-param ${instrument.type === 'drums' ? 'is-disabled' : ''}`}>
          <span>Cutoff</span>
          <LiveSlider
            value={instrument.cutoff}
            min={200}
            max={10000}
            step={10}
            resetTo={2500}
            disabled={instrument.type === 'drums'}
            ariaLabel="Instrument filter cutoff"
            apply={(draft, value) => {
              const item = draft.tracks.find((entry) => entry.id === track.id);
              if (item?.instrument) item.instrument.cutoff = value;
            }}
          />
          <em>{Math.round(instrument.cutoff)} Hz</em>
        </label>

        <span className="pr-divider" />

        {selectedNote ? (
          <div className="pr-note-info">
            <span className="pr-note-chip">{pitchName(selectedNote.pitch)}</span>
            <label className="pr-param pr-vel">
              <span>Vel</span>
              <LiveSlider
                value={selectedNote.velocity}
                min={1}
                max={127}
                step={1}
                resetTo={100}
                ariaLabel="Note velocity"
                apply={(draft, value) => {
                  const draftTrack = draft.tracks.find((item) => item.id === target.trackId);
                  const playlist = draftTrack?.playlists.find(
                    (item) => item.id === target.playlistId,
                  );
                  const note = playlist?.clips
                    .find((item) => item.id === target.clipId)
                    ?.notes?.find((item) => item.id === selectedNote.id);
                  if (note) note.velocity = Math.round(value);
                }}
              />
              <em>{selectedNote.velocity}</em>
            </label>
            <div className="pr-transpose" role="group" aria-label="Transpose selected note">
              <button
                type="button"
                title="Transpose down an octave (Shift + ↓)"
                aria-label="Transpose down an octave"
                onClick={() => transposeSelectedNotes(-12)}
              >
                −12
              </button>
              <button
                type="button"
                title="Transpose down one semitone (↓)"
                aria-label="Transpose down one semitone"
                onClick={() => transposeSelectedNotes(-1)}
              >
                −1
              </button>
              <button
                type="button"
                title="Transpose up one semitone (↑)"
                aria-label="Transpose up one semitone"
                onClick={() => transposeSelectedNotes(1)}
              >
                +1
              </button>
              <button
                type="button"
                title="Transpose up an octave (Shift + ↑)"
                aria-label="Transpose up an octave"
                onClick={() => transposeSelectedNotes(12)}
              >
                +12
              </button>
            </div>
            <button
              type="button"
              className="icon-button icon-button-xs danger-hover"
              title="Delete selected note (Delete)"
              aria-label="Delete selected note"
              onClick={deleteSelectedNote}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ) : (
          <span className="pr-inline-hint">
            Click the grid to draw · drag notes to move · drag the right edge to resize ·
            Alt-click or Erase to remove
          </span>
        )}
      </div>

      <div className="pr-main">
        <div className="pr-keyboard-wrap" aria-hidden="true">
          <div className="pr-keyboard" ref={keyboardRef}>
            {PITCHES.map((pitch) => {
              const black = isBlackKey(pitch);
              const label =
                instrument.type === 'drums' && DRUM_LABELS[pitch]
                  ? DRUM_LABELS[pitch]
                  : pitch % 12 === 0
                    ? pitchName(pitch)
                    : '';
              return (
                <div
                  key={pitch}
                  className={`pr-key ${black ? 'black' : 'white'} ${
                    DRUM_LABELS[pitch] && instrument.type === 'drums' ? 'drum' : ''
                  }`}
                  style={{ height: ROW_H }}
                >
                  {label ? <span>{label}</span> : null}
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="pr-scroll"
          ref={scrollRef}
          onScroll={(event) => {
            if (keyboardRef.current) {
              keyboardRef.current.style.transform = `translateY(${-event.currentTarget.scrollTop}px)`;
            }
          }}
        >
          <div
            className="pr-grid"
            ref={gridRef}
            style={{
              width: gridWidth,
              height: rowsHeight,
              backgroundImage: rowLines,
            }}
            onPointerDown={handleGridPointerDown}
          >
            {PITCHES.filter(isBlackKey).map((pitch) => (
              <div
                key={`band-${pitch}`}
                className="pr-black-band"
                style={{
                  top: (PIANO_MAX_PITCH - pitch) * ROW_H,
                  height: ROW_H,
                }}
                aria-hidden="true"
              />
            ))}
            {gridLines.map((line) => {
              const relLeft = (line.time - clip.start) * PX_PER_SEC;
              if (relLeft < -0.01) return null;
              return (
                <div
                  key={`grid-${line.kind}-${line.index}`}
                  className={`pr-vline pr-vline-${line.kind}`}
                  style={{ left: Math.max(0, relLeft) }}
                  aria-hidden="true"
                />
              );
            })}
            {barLines.map((line) => {
              const relLeft = (line.time - clip.start) * PX_PER_SEC;
              if (relLeft < -0.01) return null;
              return (
                <span
                  key={`bar-${line.index}`}
                  className="pr-bar-label"
                  style={{ left: Math.max(0, relLeft) + 4 }}
                  aria-hidden="true"
                >
                  {line.bar}
                </span>
              );
            })}
            {notes.map((note) => (
              <div
                key={note.id}
                className={`pr-note ${selectedNote?.id === note.id ? 'selected' : ''} ${
                  eraseMode ? 'erase-mode' : ''
                }`}
                style={{
                  left: note.start * PX_PER_SEC,
                  top: (PIANO_MAX_PITCH - note.pitch) * ROW_H + 1,
                  width: Math.max(6, note.duration * PX_PER_SEC - 1),
                  height: ROW_H - 2,
                  ['--note-color' as string]: track.color,
                }}
                title={`${pitchName(note.pitch)} · velocity ${note.velocity} · ${note.start.toFixed(
                  2,
                )}s for ${note.duration.toFixed(2)}s`}
                onPointerDown={(event) => startNoteDrag(event, note)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  useStudioStore.getState().deleteNote(target, note.id);
                }}
              >
                <span className="pr-note-label">{pitchName(note.pitch)}</span>
                <span className="pr-note-resize" data-resize="true" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function PianoRollPanel() {
  const project = useStudioStore((state) => state.project);
  const selectedClip = useStudioStore((state) => state.selectedClip);

  if (!project) return null;
  const found = findClip(project, selectedClip);
  if (!found || found.clip.kind !== 'midi' || found.track.type !== 'instrument') {
    return <EmptyMidiPanel />;
  }
  return (
    <PianoRollEditor
      track={found.track}
      clip={found.clip}
      target={selectedClip!}
    />
  );
}
