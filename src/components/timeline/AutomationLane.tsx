import { useRef, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { clamp, formatDb, snapTime } from '../../lib/project';
import { useStudioStore } from '../../store/useStudioStore';
import type { AutomationPoint, Track } from '../../types';
import { AUTO_H, AUTO_MAX_DB, AUTO_MIN_DB } from './layout';

const PAD = 9;
const INNER = AUTO_H - PAD * 2;

function autoY(db: number): number {
  const ratio =
    (clamp(db, AUTO_MIN_DB, AUTO_MAX_DB) - AUTO_MIN_DB) /
    (AUTO_MAX_DB - AUTO_MIN_DB);
  return PAD + (1 - ratio) * INNER;
}

function autoDbFromY(y: number): number {
  const ratio = clamp((y - PAD) / INNER, 0, 1);
  return AUTO_MAX_DB - ratio * (AUTO_MAX_DB - AUTO_MIN_DB);
}

export function AutomationLane({
  track,
  pxPerSec,
  width,
}: {
  track: Track;
  pxPerSec: number;
  width: number;
}) {
  const laneRef = useRef<HTMLDivElement>(null);
  const points = [...track.automation].sort((a, b) => a.time - b.time);
  const timelineEnd = width / pxPerSec;

  let linePoints: Array<[number, number]>;
  if (points.length === 0) {
    linePoints = [
      [0, autoY(0)],
      [width, autoY(0)],
    ];
  } else {
    linePoints = [[0, autoY(points[0].gainDb)]];
    for (const point of points) {
      linePoints.push([point.time * pxPerSec, autoY(point.gainDb)]);
    }
    linePoints.push([width, autoY(points[points.length - 1].gainDb)]);
  }
  const polyline = linePoints.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

  const addPoint = (event: MouseEvent<HTMLDivElement>) => {
    const lane = laneRef.current;
    if (!lane) return;
    const rect = lane.getBoundingClientRect();
    const x = Math.max(0, event.clientX - rect.left);
    const y = clamp(event.clientY - rect.top, 0, AUTO_H);
    const state = useStudioStore.getState();
    const project = state.project;
    if (!project) return;
    let time = Math.max(0, x / state.pxPerSec);
    if (state.editMode === 'grid') {
      time = snapTime(project, time, state.editMode, state.snapDivision);
    }
    time = Math.min(time, timelineEnd);
    const gainDb = Math.round(autoDbFromY(y) * 10) / 10;
    state.addAutomationPoint(track.id, time, gainDb);
  };

  const startPointDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
    point: AutomationPoint,
  ) => {
    event.stopPropagation();
    if (event.button !== 0) return;
    const state = useStudioStore.getState();
    if (event.altKey) {
      state.removeAutomationPoint(track.id, point.id);
      return;
    }
    const lane = laneRef.current;
    if (!lane) return;
    const rect = lane.getBoundingClientRect();
    state.selectTrack(track.id);
    state.beginGesture();

    const onMove = (moveEvent: PointerEvent) => {
      const current = useStudioStore.getState();
      const project = current.project;
      if (!project) return;
      const x = Math.max(0, moveEvent.clientX - rect.left);
      const y = clamp(moveEvent.clientY - rect.top, 0, AUTO_H);
      let time = Math.max(0, x / current.pxPerSec);
      if (current.editMode === 'grid') {
        time = snapTime(project, time, current.editMode, current.snapDivision);
      }
      time = Math.min(time, timelineEnd);
      const gainDb = Math.round(autoDbFromY(y) * 10) / 10;
      current.updateLive((draft) => {
        const target = draft.tracks
          .find((item) => item.id === track.id)
          ?.automation.find((item) => item.id === point.id);
        if (!target) return;
        target.time = time;
        target.gainDb = clamp(gainDb, AUTO_MIN_DB, AUTO_MAX_DB);
      });
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-dragging-point');
      useStudioStore.getState().endGesture();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    document.body.classList.add('is-dragging-point');
  };

  return (
    <div
      className="automation-lane"
      ref={laneRef}
      style={{ height: AUTO_H, width }}
      data-automation-track={track.id}
      onClick={addPoint}
      title="Volume automation — click to add a point, drag to shape, Alt-click a point to remove"
    >
      <svg
        className="automation-svg"
        width={width}
        height={AUTO_H}
        viewBox={`0 0 ${width} ${AUTO_H}`}
        aria-hidden="true"
      >
        <line
          x1={0}
          y1={autoY(0)}
          x2={width}
          y2={autoY(0)}
          className="automation-unity"
        />
        <polyline points={polyline} className="automation-line" />
      </svg>
      <span className="automation-label">
        VOL · {points.length === 0 ? 'click to add a point' : `${points.length} point${points.length === 1 ? '' : 's'}`}
      </span>
      {points.map((point) => (
        <button
          key={point.id}
          type="button"
          className="automation-point"
          style={{
            left: point.time * pxPerSec,
            top: autoY(point.gainDb),
            ['--track-color' as string]: track.color,
          }}
          title={`${formatDb(point.gainDb)} at ${point.time.toFixed(2)}s — drag to shape, Alt-click to remove`}
          aria-label={`Volume automation point ${formatDb(point.gainDb)}`}
          onPointerDown={(event) => startPointDrag(event, point)}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => {
            event.stopPropagation();
            useStudioStore.getState().removeAutomationPoint(track.id, point.id);
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            useStudioStore.getState().removeAutomationPoint(track.id, point.id);
          }}
        />
      ))}
    </div>
  );
}
