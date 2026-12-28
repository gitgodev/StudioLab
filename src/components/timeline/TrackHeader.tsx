import { Layers, Music2 } from 'lucide-react';
import { formatDb } from '../../lib/project';
import { useStudioStore } from '../../store/useStudioStore';
import type { Track } from '../../types';
import { EditableText, LiveSlider } from '../common';

function formatPan(pan: number): string {
  if (Math.abs(pan) < 0.01) return 'C';
  return pan < 0 ? `L${Math.round(-pan * 100)}` : `R${Math.round(pan * 100)}`;
}

export function TrackHeader({
  track,
  index,
  playlistName,
  clipCount,
  selected,
}: {
  track: Track;
  index: number;
  playlistName: string;
  clipCount: number;
  selected: boolean;
}) {
  const selectTrack = useStudioStore((state) => state.selectTrack);
  const renameTrack = useStudioStore((state) => state.renameTrack);
  const toggleMute = useStudioStore((state) => state.toggleMute);
  const toggleSolo = useStudioStore((state) => state.toggleSolo);
  const toggleArm = useStudioStore((state) => state.toggleArm);
  const toggleTrackEffect = useStudioStore((state) => state.toggleTrackEffect);
  const openRightTab = useStudioStore((state) => state.openRightTab);
  const automationOpen = useStudioStore((state) => state.automationOpen);
  const toggleAutomationOpen = useStudioStore((state) => state.toggleAutomationOpen);
  const openBottomPanel = useStudioStore((state) => state.openBottomPanel);

  const handleHeaderClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, button')) return;
    selectTrack(track.id);
  };

  return (
    <div
      className={`track-header ${selected ? 'selected' : ''} ${
        track.muted ? 'is-muted' : ''
      } ${track.soloed ? 'is-solo' : ''}`}
      style={{ ['--track-color' as string]: track.color }}
      data-track-header={track.id}
      onClick={handleHeaderClick}
    >
      <div className="th-top">
        <span className="th-index" title={`Track ${index + 1}`}>
          {String(index + 1).padStart(2, '0')}
        </span>
        <span className="th-color" aria-hidden="true" />
        <EditableText
          value={track.name}
          onCommit={(name) => renameTrack(track.id, name)}
          className="th-name"
          ariaLabel={`Track ${index + 1} name`}
          maxLength={64}
          title="Double-click to rename"
        />
        <div className="th-buttons">
          <button
            type="button"
            className={`th-toggle mute ${track.muted ? 'on' : ''}`}
            title="Mute"
            aria-label={`Mute ${track.name}`}
            aria-pressed={track.muted}
            onClick={(event) => {
              event.stopPropagation();
              toggleMute(track.id);
            }}
          >
            M
          </button>
          <button
            type="button"
            className={`th-toggle solo ${track.soloed ? 'on' : ''}`}
            title="Solo"
            aria-label={`Solo ${track.name}`}
            aria-pressed={track.soloed}
            onClick={(event) => {
              event.stopPropagation();
              toggleSolo(track.id);
            }}
          >
            S
          </button>
          {track.type === 'instrument' ? (
            <button
              type="button"
              className="th-toggle midi"
              title="MIDI instrument track — open in Piano Roll"
              aria-label={`Open ${track.name} in Piano Roll`}
              onClick={(event) => {
                event.stopPropagation();
                selectTrack(track.id);
                openBottomPanel('pianoRoll');
              }}
            >
              <Music2 size={11} />
            </button>
          ) : (
            <button
              type="button"
              className={`th-toggle arm ${track.armed ? 'on' : ''}`}
              title="Record arm — record goes to this track"
              aria-label={`Arm ${track.name} for recording`}
              aria-pressed={track.armed}
              onClick={(event) => {
                event.stopPropagation();
                toggleArm(track.id);
              }}
            >
              R
            </button>
          )}
        </div>
      </div>

      <div className="th-row th-mix">
        <span className="th-label">VOL</span>
        <LiveSlider
          value={track.gainDb}
          min={-60}
          max={6}
          step={0.1}
          resetTo={0}
          className="th-fader"
          ariaLabel={`${track.name} volume`}
          title="Volume — double-click to reset to 0 dB"
          apply={(draft, value) => {
            const target = draft.tracks.find((item) => item.id === track.id);
            if (target) target.gainDb = value;
          }}
        />
        <span className="th-readout">{formatDb(track.gainDb)}</span>
        <span className="th-label">PAN</span>
        <LiveSlider
          value={track.pan}
          min={-1}
          max={1}
          step={0.01}
          resetTo={0}
          className="th-pan"
          ariaLabel={`${track.name} pan`}
          title="Pan — double-click to center"
          apply={(draft, value) => {
            const target = draft.tracks.find((item) => item.id === track.id);
            if (target) target.pan = value;
          }}
        />
        <span className="th-readout th-pan-readout">{formatPan(track.pan)}</span>
      </div>

      <div className="th-row th-meta">
        <button
          type="button"
          className="th-pill pl-pill"
          title="Open playlists in the Inspector"
          onClick={(event) => {
            event.stopPropagation();
            selectTrack(track.id);
            openRightTab('inspector');
          }}
        >
          <Layers size={12} />
          <span className="th-pill-text">{playlistName}</span>
          <em>{clipCount}</em>
        </button>
        <button
          type="button"
          className={`th-pill fx-pill ${track.effects.eqEnabled ? 'on' : ''}`}
          title="Toggle 3-band EQ (edit values in the Inspector)"
          aria-pressed={track.effects.eqEnabled}
          onClick={(event) => {
            event.stopPropagation();
            selectTrack(track.id);
            toggleTrackEffect(track.id, 'eqEnabled');
          }}
        >
          EQ
        </button>
        <button
          type="button"
          className={`th-pill fx-pill ${track.effects.compEnabled ? 'on' : ''}`}
          title="Toggle compressor (edit values in the Inspector)"
          aria-pressed={track.effects.compEnabled}
          onClick={(event) => {
            event.stopPropagation();
            selectTrack(track.id);
            toggleTrackEffect(track.id, 'compEnabled');
          }}
        >
          CMP
        </button>
        <button
          type="button"
          className={`th-pill auto-pill ${track.automation.length > 0 ? 'has' : ''}`}
          title="Show volume automation for this track"
          onClick={(event) => {
            event.stopPropagation();
            const state = useStudioStore.getState();
            if (state.selectedTrackId !== track.id) state.selectTrack(track.id);
            if (!automationOpen) toggleAutomationOpen();
          }}
        >
          AUTO{track.automation.length > 0 ? ` ${track.automation.length}` : ''}
        </button>
      </div>
    </div>
  );
}
