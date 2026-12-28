import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  clamp,
  formatDb,
  formatTime,
  getGridSeconds,
  normalizeClipFades,
  snapTime,
  uid,
} from '../../lib/project';
import { repackClips, shuffleMoveClip } from '../../lib/arrange';
import { drawPeaks } from '../../audio/waveform';
import { useStudioStore } from '../../store/useStudioStore';
import type {
  Asset,
  Clip,
  MidiNote,
  Playlist,
  SelectedClip,
  Track,
} from '../../types';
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

function drawMidiPreview(
  canvas: HTMLCanvasElement | null,
  notes: MidiNote[] | undefined,
  clipDuration: number,
  width: number,
  height: number,
  color: string,
): void {
  if (!canvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(1, width);
  const cssH = Math.max(1, height);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  if (!notes || notes.length === 0 || clipDuration <= 0) return;

  const pitches = notes.map((note) => note.pitch);
  const maxPitch = Math.max(72, ...pitches) + 2;
  const minPitch = Math.min(48, ...pitches) - 2;
  const span = Math.max(1, maxPitch - minPitch);
  const top = 15;
  const usable = Math.max(6, cssH - top - 5);
  const rowHeight = Math.max(2.4, usable / (span + 1));
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.9;
  for (const note of notes) {
    const x = clamp(note.start / clipDuration, 0, 1) * cssW;
    const w = Math.max(2, (note.duration / clipDuration) * cssW);
    const y = top + ((maxPitch - note.pitch) / span) * (usable - rowHeight);
    ctx.fillRect(x, y, Math.min(w, cssW - x), rowHeight);
  }
  ctx.globalAlpha = 1;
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
  const isMidi = clip.kind === 'midi';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const color = getComputedStyle(canvas).color || 'rgba(255,255,255,0.78)';
    if (isMidi) {
      drawMidiPreview(canvas, clip.notes, clip.duration, width, height, color);
    } else {
      drawPeaks(
        canvas,
        asset?.peaks,
        asset?.duration ?? 0,
        clip.offset,
        clip.duration,
        width,
        height,
        color,
        15,
      );
    }
  }, [
    isMidi,
    clip.notes,
    clip.offset,
    clip.duration,
    asset,
    width,
    height,
    theme,
  ]);

  const startMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = useStudioStore.getState();
    const project = state.project;
    if (!project) return;
    const origin: Clip = { ...clip };
    const originTrackId = track.id;
    const pointerStartX = event.clientX;
    let lastLaneElement =
      (event.currentTarget.closest('[data-lane-track]') as HTMLElement | null) ??
      (event.currentTarget.parentElement as HTMLElement | null);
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
        lastLaneElement = laneElement;
      }

      const laneRect = lastLaneElement?.getBoundingClientRect();
      const insertTime = laneRect
        ? Math.max(0, (moveEvent.clientX - laneRect.left) / current.pxPerSec)
        : Math.max(0, origin.start + dx);
      const shuffle = current.editMode === 'shuffle';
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

        if (shuffle) {
          shuffleMoveClip(sourcePlaylist, targetPlaylist, origin.id, insertTime);
          pendingSelection = {
            trackId: targetTrack.id,
            playlistId: targetPlaylist.id,
            clipId: origin.id,
          };
          return;
        }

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
          const lowerBound = Math.max(
            0,
            origin.kind === 'midi' ? 0 : origin.start - origin.offset,
          );
          const upperBound = origin.start + origin.duration - MIN_CLIP_DURATION;
          const nextStart = clamp(
            snapEdge(origin.start + dx),
            Math.min(lowerBound, upperBound),
            Math.max(lowerBound, upperBound),
          );
          const delta = nextStart - origin.start;
          if (origin.kind === 'midi') {
            // Trim MIDI from the front: drop notes before the new start and
            // shift the remaining notes relative to the new clip start.
            target.start = nextStart;
            target.duration = origin.duration - delta;
            target.offset = 0;
            target.notes = (origin.notes ?? [])
              .filter((note) => note.start + note.duration > delta + 0.005)
              .map((note) => {
                const newStart = Math.max(0, note.start - delta);
                return {
                  ...note,
                  id: uid('note'),
                  start: newStart,
                  duration: Math.max(0.03, note.duration + Math.min(0, note.start - delta)),
                };
              })
              .filter((note) => note.start < target.duration - 0.005)
              .map((note) => ({
                ...note,
                duration: Math.min(note.duration, target.duration - note.start),
              }));
          } else {
            target.start = nextStart;
            target.offset = Math.max(0, origin.offset + delta);
            target.duration = origin.duration - delta;
          }
        } else {
          const lowerBound = origin.start + Math.min(MIN_CLIP_DURATION, origin.duration);
          const upperBound =
            origin.kind === 'midi'
              ? origin.start + origin.duration + 60
              : origin.start +
                Math.max(MIN_CLIP_DURATION, assetDuration - origin.offset);
          const nextEnd = clamp(
            snapEdge(origin.start + origin.duration + dx),
            lowerBound,
            upperBound,
          );
          target.duration = nextEnd - origin.start;
        }
        normalizeClipFades(target);
        if (playlist && current.editMode === 'shuffle') {
          repackClips(playlist.clips);
        }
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

    if (current.editMode === 'spot') {
      current.openSpotDialog({
        trackId: track.id,
        playlistId,
        clipId: clip.id,
        clipName: clip.name,
      });
      return;
    }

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
  const showFades = !isMidi;
  const fadeInPx = showFades ? Math.min(width, Math.max(0, clip.fadeIn * pxPerSec)) : 0;
  const fadeOutPx = showFades ? Math.min(width, Math.max(0, clip.fadeOut * pxPerSec)) : 0;
  const noteCount = clip.notes?.length ?? 0;

  return (
    <div
      className={`clip tool-${tool} ${isMidi ? 'clip-midi' : 'clip-audio'} ${
        selected ? 'selected' : ''
      } ${width < 54 ? 'is-tiny' : ''}`}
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
      aria-label={`${clip.name}, starts at ${formatTime(clip.start)}, ${
        isMidi ? `${noteCount} MIDI notes` : formatDb(clip.gainDb)
      }`}
      title={
        isMidi
          ? `${clip.name} · MIDI clip · ${noteCount} note${noteCount === 1 ? '' : 's'} · double-click to open Piano Roll`
          : `${clip.name} · ${formatTime(clip.start)}–${formatTime(
              clip.start + clip.duration,
            )} · ${formatDb(clip.gainDb)}`
      }
      onPointerDown={handlePointerDown}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if (isMidi) {
          useStudioStore.getState().openPianoRoll(track.id, playlistId, clip.id);
        }
      }}
    >
      <canvas ref={canvasRef} className="clip-waveform" aria-hidden="true" />
      <span className="clip-name">{clip.name}</span>

      {isMidi && noteCount === 0 && width > 64 ? (
        <span className="clip-midi-empty">Empty MIDI · double-click to edit</span>
      ) : null}
      {isMidi && noteCount > 0 && width > 64 ? (
        <span className="clip-gain-flag clip-note-flag">
          {noteCount} note{noteCount === 1 ? '' : 's'}
        </span>
      ) : null}

      {showFades && fadeInPx > 1 ? (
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
      {showFades && fadeOutPx > 1 ? (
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

      {!isMidi && clip.gainDb !== 0 ? (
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
