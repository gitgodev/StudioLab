import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  clamp,
  formatDb,
  getGridSeconds,
  normalizeClipFades,
  snapTime,
  formatTime,
} from '../../lib/project';
import { useStudioStore } from '../../store/useStudioStore';
import type { Asset, Clip, Playlist, SelectedClip, Track } from '../../types';
import { CLIP_INSET } from './layout';

const MIN_CLIP_DURATION = 0.1;

interface ClipViewProps {
  clip: Clip;
  track: Track;
  playlistId: string;
  asset?: Asset;
  pxPerSec: number;
  laneHeight: number;
  selected: boolean;
}

function drawWaveform(
  canvas: HTMLCanvasElement | null,
  asset: Asset | undefined,
  offset: number,
  duration: number,
  width: number,
  height: number,
): void {
  if (!canvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(1, width);
  const cssH = Math.max(1, height);
  const pixelW = Math.round(cssW * dpr);
  const pixelH = Math.round(cssH * dpr);
  if (canvas.width !== pixelW) canvas.width = pixelW;
  if (canvas.height !== pixelH) canvas.height = pixelH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const peaks = asset?.peaks;
  if (!asset || !peaks || peaks.length === 0 || duration <= 0) return;

  const cssColor = getComputedStyle(canvas).color || 'rgba(255,255,255,0.78)';
  ctx.fillStyle = cssColor;

  const top = 15;
  const usable = Math.max(4, cssH - top - 5);
  const mid = top + usable / 2;
  const amp = usable / 2;
  const startFrac = clamp(offset / asset.duration, 0, 1);
  const endFrac = clamp((offset + duration) / asset.duration, startFrac, 1);
  const columns = Math.max(1, Math.floor(cssW));

  for (let x = 0; x < columns; x += 1) {
    const t0 = startFrac + (x / columns) * (endFrac - startFrac);
    const t1 = startFrac + ((x + 1) / columns) * (endFrac - startFrac);
    let peak = 0;
    const i0 = Math.floor(t0 * peaks.length);
    const i1 = Math.max(i0 + 1, Math.ceil(t1 * peaks.length));
    for (let i = i0; i < i1 && i < peaks.length; i += 1) {
      if (peaks[i] > peak) peak = peaks[i];
    }
    const barHeight = Math.max(1, peak * amp * 2);
    ctx.fillRect(x, mid - barHeight / 2, 1, barHeight);
  }
}

export function ClipView({
  clip,
  track,
  playlistId,
  asset,
  pxPerSec,
  laneHeight,
  selected,
}: ClipViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tool = useStudioStore((state) => state.tool);
  const theme = useStudioStore((state) => state.theme);
  const width = Math.max(8, clip.duration * pxPerSec);
  const height = Math.max(24, laneHeight - CLIP_INSET * 2);

  useEffect(() => {
    drawWaveform(canvasRef.current, asset, clip.offset, clip.duration, width, height);
  }, [asset, clip.offset, clip.duration, width, height, theme]);

  const startMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = useStudioStore.getState();
    const project = state.project;
    if (!project) return;
    const origin: Clip = { ...clip };
    const originTrackId = track.id;
    const pointerStartX = event.clientX;
    state.beginGesture();

    const onMove = (moveEvent: PointerEvent) => {
      const current = useStudioStore.getState();
      const currentProject = current.project;
      if (!currentProject) return;
      const dx = (moveEvent.clientX - pointerStartX) / current.pxPerSec;
      let targetTrackId = originTrackId;

      const under = document.elementFromPoint(
        moveEvent.clientX,
        moveEvent.clientY,
      ) as HTMLElement | null;
      const laneElement = under?.closest('[data-lane-track]') as HTMLElement | null;
      const candidate = laneElement?.dataset.laneTrack;
      if (candidate && currentProject.tracks.some((item) => item.id === candidate)) {
        targetTrackId = candidate;
      }

      const newStart = Math.max(
        0,
        snapTime(currentProject, origin.start + dx, current.editMode, current.snapDivision),
      );
      let pendingSelection: SelectedClip | null = null;

      current.updateLive((draft) => {
        let sourceTrack: Track | null = null;
        let sourcePlaylist: Playlist | null = null;
        let clipIndex = -1;
        for (const item of draft.tracks) {
          for (const playlist of item.playlists) {
            const index = playlist.clips.findIndex((entry) => entry.id === origin.id);
            if (index >= 0) {
              sourceTrack = item;
              sourcePlaylist = playlist;
              clipIndex = index;
              break;
            }
          }
          if (sourcePlaylist) break;
        }
        if (!sourceTrack || !sourcePlaylist || clipIndex < 0) return;

        const targetTrack =
          draft.tracks.find((item) => item.id === targetTrackId) ?? sourceTrack;
        const targetPlaylist =
          targetTrack.playlists.find(
            (playlist) => playlist.id === targetTrack.activePlaylistId,
          ) ?? targetTrack.playlists[0];
        if (!targetPlaylist) return;

        const moving = sourcePlaylist.clips[clipIndex];
        if (sourcePlaylist.id === targetPlaylist.id) {
          moving.start = newStart;
        } else {
          const [removed] = sourcePlaylist.clips.splice(clipIndex, 1);
          const movedClip: Clip = { ...removed, start: newStart };
          targetPlaylist.clips.push(movedClip);
          pendingSelection = {
            trackId: targetTrack.id,
            playlistId: targetPlaylist.id,
            clipId: movedClip.id,
          };
        }
      });

      if (pendingSelection) {
        const selection: SelectedClip = pendingSelection;
        useStudioStore.setState({
          selectedTrackId: selection.trackId,
          selectedClip: selection,
          rangeSelection: null,
        });
      } else if (targetTrackId !== originTrackId) {
        useStudioStore.setState({ selectedTrackId: targetTrackId });
      }
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-dragging-clip');
      useStudioStore.getState().endGesture();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    document.body.classList.add('is-dragging-clip');
  };

  const startTrim = (
    event: ReactPointerEvent<HTMLDivElement>,
    side: 'left' | 'right',
  ) => {
    const state = useStudioStore.getState();
    if (!state.project) return;
    const origin: Clip = { ...clip };
    const assetDuration = asset?.duration ?? origin.offset + origin.duration;
    const pointerStartX = event.clientX;
    state.beginGesture();

    const onMove = (moveEvent: PointerEvent) => {
      const current = useStudioStore.getState();
      if (!current.project) return;
      const dx = (moveEvent.clientX - pointerStartX) / current.pxPerSec;
      current.updateLive((draft) => {
        const draftTrack = draft.tracks.find((item) => item.id === track.id);
        const playlist = draftTrack?.playlists.find((item) => item.id === playlistId);
        const target = playlist?.clips.find((item) => item.id === origin.id);
        if (!target) return;
        const grid = getGridSeconds(draft, current.snapDivision);
        const snapEdge = (value: number) =>
          current.editMode === 'grid' ? Math.round(value / grid) * grid : value;

        if (side === 'left') {
          const lowerBound = Math.max(0, origin.start - origin.offset);
          const upperBound = origin.start + origin.duration - MIN_CLIP_DURATION;
          const nextStart = clamp(
            snapEdge(origin.start + dx),
            Math.min(lowerBound, upperBound),
            Math.max(lowerBound, upperBound),
          );
          const delta = nextStart - origin.start;
          target.start = nextStart;
          target.offset = Math.max(0, origin.offset + delta);
          target.duration = origin.duration - delta;
        } else {
          const lowerBound = origin.start + Math.min(MIN_CLIP_DURATION, origin.duration);
          const upperBound =
            origin.start + Math.max(MIN_CLIP_DURATION, assetDuration - origin.offset);
          const nextEnd = clamp(
            snapEdge(origin.start + origin.duration + dx),
            lowerBound,
            upperBound,
          );
          target.duration = nextEnd - origin.start;
        }
        normalizeClipFades(target);
      });
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-dragging-clip');
      useStudioStore.getState().endGesture();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    document.body.classList.add('is-dragging-clip');
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const current = useStudioStore.getState();
    const activeTool = current.tool;
    // Range and Split operate at lane level; let the event bubble.
    if (activeTool === 'range' || activeTool === 'split') return;
    event.stopPropagation();

    const target = event.target as HTMLElement;
    const handle = target.closest('[data-handle]') as HTMLElement | null;
    const side = handle?.dataset.handle as 'left' | 'right' | undefined;

    current.selectClip(track.id, playlistId, clip.id);

    if (activeTool === 'select') {
      if (side) startTrim(event, side);
      else startMove(event);
    } else if (activeTool === 'grab') {
      startMove(event);
    } else if (activeTool === 'trim' && side) {
      startTrim(event, side);
    }
  };

  const showHandles = tool === 'select' || tool === 'trim';
  const fadeInPx = Math.min(width, Math.max(0, clip.fadeIn * pxPerSec));
  const fadeOutPx = Math.min(width, Math.max(0, clip.fadeOut * pxPerSec));

  return (
    <div
      className={`clip tool-${tool} ${selected ? 'selected' : ''} ${
        width < 54 ? 'is-tiny' : ''
      }`}
      style={{
        left: clip.start * pxPerSec,
        width,
        top: CLIP_INSET,
        height,
        ['--clip-color' as string]: track.color,
      }}
      data-clip-id={clip.id}
      data-playlist-id={playlistId}
      data-track-id={track.id}
      role="button"
      tabIndex={-1}
      aria-label={`${clip.name}, starts at ${formatTime(clip.start)}, ${formatDb(clip.gainDb)}`}
      title={`${clip.name} · ${formatTime(clip.start)}–${formatTime(
        clip.start + clip.duration,
      )} · ${formatDb(clip.gainDb)}`}
      onPointerDown={handlePointerDown}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <canvas ref={canvasRef} className="clip-waveform" aria-hidden="true" />
      <span className="clip-name">{clip.name}</span>

      {fadeInPx > 1 ? (
        <svg
          className="clip-fade clip-fade-in"
          style={{ width: fadeInPx }}
          viewBox="0 0 10 10"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 0 H10 L0 10 Z" className="clip-fade-shade" />
          <path d="M0 10 L10 0" className="clip-fade-line" />
        </svg>
      ) : null}
      {fadeOutPx > 1 ? (
        <svg
          className="clip-fade clip-fade-out"
          style={{ width: fadeOutPx }}
          viewBox="0 0 10 10"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M10 0 H0 L10 10 Z" className="clip-fade-shade" />
          <path d="M0 0 L10 10" className="clip-fade-line" />
        </svg>
      ) : null}

      {clip.gainDb !== 0 ? (
        <span className="clip-gain-flag" title="Clip gain">
          {formatDb(clip.gainDb)}
        </span>
      ) : null}

      {showHandles ? (
        <>
          <div
            className="clip-handle clip-handle-left"
            data-handle="left"
            title="Trim start"
          />
          <div
            className="clip-handle clip-handle-right"
            data-handle="right"
            title="Trim end"
          />
        </>
      ) : null}
    </div>
  );
}

