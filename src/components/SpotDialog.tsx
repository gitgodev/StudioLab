import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatSpotTime, parseSpotTime } from '../lib/midi';
import { findClip, formatBarsBeats, formatTime } from '../lib/project';
import { useStudioStore } from '../store/useStudioStore';

/** Spot-mode placement dialog: enter an exact bar|beat|tick or time for the clicked clip. */
export function SpotDialog() {
  const spotDialog = useStudioStore((state) => state.spotDialog);
  const project = useStudioStore((state) => state.project);
  const closeSpotDialog = useStudioStore((state) => state.closeSpotDialog);
  const spotClipTo = useStudioStore((state) => state.spotClipTo);
  const [value, setValue] = useState('');

  const found =
    project && spotDialog
      ? findClip(project, {
          trackId: spotDialog.trackId,
          playlistId: spotDialog.playlistId,
          clipId: spotDialog.clipId,
        })
      : null;

  useEffect(() => {
    if (!spotDialog || !project) return;
    const current =
      findClip(project, {
        trackId: spotDialog.trackId,
        playlistId: spotDialog.playlistId,
        clipId: spotDialog.clipId,
      })?.clip.start ?? 0;
    setValue(formatSpotTime(project, current));
  }, [spotDialog, project]);

  if (!spotDialog || !project || !found) return null;

  const parsed = parseSpotTime(project, value);
  const valid = parsed !== null;

  const submit = () => {
    if (parsed === null) return;
    spotClipTo(spotDialog, Math.max(0, parsed));
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSpotDialog();
      }}
    >
      <div
        className="spot-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spot-dialog-title"
      >
        <div className="spot-head">
          <div>
            <span className="spot-kicker">Spot mode</span>
            <h2 id="spot-dialog-title">Place clip at an exact position</h2>
          </div>
          <button
            type="button"
            className="icon-button icon-button-sm"
            title="Cancel (Esc)"
            aria-label="Close spot dialog"
            onClick={closeSpotDialog}
          >
            <X size={16} />
          </button>
        </div>
        <p className="spot-sub">
          <strong>{spotDialog.clipName}</strong> on {found.track.name} · currently{' '}
          {formatBarsBeats(project, found.clip.start)} ({formatTime(found.clip.start)})
        </p>
        <label className="spot-field">
          <span>New start — bar | beat | tick, or seconds</span>
          <input
            autoFocus
            type="text"
            value={value}
            spellCheck={false}
            placeholder="009|1|000 or 20.9"
            onChange={(event) => setValue(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') {
                event.preventDefault();
                submit();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                closeSpotDialog();
              }
            }}
          />
        </label>
        <div className="spot-preview">
          <span>New start</span>
          <strong>{valid ? formatBarsBeats(project, parsed) : '—'}</strong>
          <em>
            {valid
              ? `${formatTime(parsed)} · Spot placement is exact; switch to Grid or Slip to drag clips again.`
              : 'Enter bar|beat|tick (e.g. 009|1|000) or seconds (e.g. 18.5).'}
          </em>
        </div>
        <div className="spot-actions">
          <button type="button" className="btn btn-secondary" onClick={closeSpotDialog}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!valid}
            onClick={submit}
          >
            Place clip
          </button>
        </div>
      </div>
    </div>
  );
}
