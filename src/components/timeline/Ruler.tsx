import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  formatBarsBeats,
  getBarSeconds,
  getBeatSeconds,
  getTimelineDuration,
  snapTime,
} from '../../lib/project';
import { getGridLines, getTempoEventsSorted } from '../../lib/tempo';
import { useStudioStore } from '../../store/useStudioStore';

export function Ruler({
  width,
  timelineDuration,
}: {
  width: number;
  timelineDuration: number;
}) {
  const project = useStudioStore((state) => state.project);
  const pxPerSec = useStudioStore((state) => state.pxPerSec);
  const playhead = useStudioStore((state) => state.playhead);
  const rulerRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef(false);

  if (!project) return null;

  const barPxAtStart = getBarSeconds(project) * pxPerSec;
  const beatPxAtStart = getBeatSeconds(project) * pxPerSec;
  const gridLines = getGridLines(project, 0, timelineDuration, '1/4', false);
  const barLines = gridLines.filter((line) => line.kind === 'bar');
  const beatLines = gridLines.filter((line) => line.kind === 'beat');

  // Skip bar labels that would collide at low zoom.
  const labelBars: typeof barLines = [];
  let lastLabelX = -Infinity;
  for (const line of barLines) {
    const x = line.time * pxPerSec;
    if (x - lastLabelX >= 30) {
      labelBars.push(line);
      lastLabelX = x;
    }
  }

  const timeFromClientX = (clientX: number): number => {
    const ruler = rulerRef.current;
    if (!ruler) return 0;
    const rect = ruler.getBoundingClientRect();
    const state = useStudioStore.getState();
    const currentProject = state.project;
    if (!currentProject) return 0;
    const raw = Math.max(0, (clientX - rect.left) / state.pxPerSec);
    const maxTime = getTimelineDuration(currentProject);
    const snapped = snapTime(currentProject, raw, state.editMode, state.snapDivision);
    return Math.min(maxTime, Math.max(0, snapped));
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    scrubbing.current = true;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail for synthetic events.
    }
    useStudioStore.getState().setPlayhead(timeFromClientX(event.clientX));
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrubbing.current) return;
    useStudioStore.getState().setPlayhead(timeFromClientX(event.clientX));
  };

  const stopScrubbing = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrubbing.current) return;
    scrubbing.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if capture was not set.
    }
  };

  const beginCycleDrag = (
    edge: 'start' | 'end',
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    const ruler = rulerRef.current;
    if (!ruler) return;
    const rect = ruler.getBoundingClientRect();
    const state = useStudioStore.getState();
    state.beginGesture();

    const onMove = (moveEvent: PointerEvent) => {
      const current = useStudioStore.getState();
      const currentProject = current.project;
      if (!currentProject) return;
      const raw = Math.max(0, (moveEvent.clientX - rect.left) / current.pxPerSec);
      const snapped = snapTime(
        currentProject,
        raw,
        current.editMode,
        current.snapDivision,
      );
      current.updateLive((draft) => {
        const minLength = Math.min(0.25, getBarSeconds(draft) / 16);
        const maxTime = getTimelineDuration(draft);
        if (edge === 'start') {
          draft.cycle.start = Math.max(
            0,
            Math.min(snapped, draft.cycle.end - minLength),
          );
        } else {
          draft.cycle.end = Math.max(
            draft.cycle.start + minLength,
            Math.min(snapped, Math.max(maxTime, draft.cycle.start + minLength)),
          );
        }
      });
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-dragging-cycle');
      useStudioStore.getState().endGesture();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    document.body.classList.add('is-dragging-cycle');
  };

  const cycle = project.cycle;
  const cycleVisible = cycle.end - cycle.start > 0.01;
  const tempoEvents = getTempoEventsSorted(project);

  return (
    <div
      className="timeline-ruler"
      ref={rulerRef}
      style={{ width }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopScrubbing}
      onPointerCancel={stopScrubbing}
      role="slider"
      aria-label="Timeline ruler — click or drag to move the playhead"
      aria-valuemin={0}
      aria-valuemax={Math.round(timelineDuration)}
      aria-valuenow={Math.round(playhead)}
      tabIndex={-1}
    >
      {cycleVisible ? (
        <div
          className={`cycle-region ${cycle.enabled ? 'enabled' : 'disabled'}`}
          style={{
            left: cycle.start * pxPerSec,
            width: (cycle.end - cycle.start) * pxPerSec,
          }}
          title={
            cycle.enabled
              ? 'Cycle region — drag either edge to resize'
              : 'Cycle region (enable with C)'
          }
        >
          {cycle.enabled ? (
            <>
              <div
                className="cycle-handle cycle-handle-left"
                onPointerDown={(event) => beginCycleDrag('start', event)}
              />
              <div
                className="cycle-handle cycle-handle-right"
                onPointerDown={(event) => beginCycleDrag('end', event)}
              />
            </>
          ) : null}
        </div>
      ) : null}

      {barLines.map((line) => (
        <div
          key={`bar-${line.index}`}
          className={`ruler-bar-tick ${line.bar % 4 === 1 ? 'major' : ''}`}
          style={{ left: line.time * pxPerSec }}
        />
      ))}
      {labelBars.map((line) => (
        <span
          key={`label-${line.index}`}
          className="ruler-bar-label"
          style={{ left: line.time * pxPerSec + 5, top: 10 }}
        >
          {line.bar}
        </span>
      ))}
      {beatPxAtStart >= 10 || barPxAtStart > 90
        ? beatLines.map((line) => (
            <div
              key={`beat-${line.index}`}
              className="ruler-beat-tick"
              style={{ left: line.time * pxPerSec }}
            />
          ))
        : null}

      {tempoEvents.map((event) => (
        <button
          key={event.id}
          type="button"
          className="tempo-flag"
          style={{ left: event.time * pxPerSec }}
          title={`Tempo ${event.bpm} BPM — ${formatBarsBeats(project, event.time)}`}
          aria-label={`Jump to tempo change ${event.bpm} BPM`}
          onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
          onClick={(clickEvent) => {
            clickEvent.stopPropagation();
            useStudioStore.getState().setPlayhead(event.time);
          }}
        >
          <span>♩ {Math.round(event.bpm * 10) / 10}</span>
        </button>
      ))}

      {project.markers.map((marker) => (
        <button
          key={marker.id}
          type="button"
          className="marker-flag"
          style={{
            left: marker.time * pxPerSec,
            ['--marker-color' as string]: marker.color,
          }}
          title={`${marker.name} — ${formatBarsBeats(project, marker.time)}`}
          aria-label={`Jump to marker ${marker.name}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            useStudioStore.getState().setPlayhead(marker.time);
          }}
        >
          <span className="marker-pin" />
          <span className="marker-label">{marker.name}</span>
        </button>
      ))}

      <div
        className="ruler-playhead"
        style={{ left: playhead * pxPerSec }}
        aria-hidden="true"
      >
        <span className="ruler-playhead-cap" />
      </div>
    </div>
  );
}
