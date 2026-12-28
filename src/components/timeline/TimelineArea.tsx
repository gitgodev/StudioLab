import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Plus, Upload } from 'lucide-react';
import { STUDIO_IMPORT_INPUT_ID } from '../../lib/constants';
import {
  formatTime,
  getActivePlaylist,
  getBarSeconds,
  getBeatSeconds,
  getTimelineDuration,
  snapTime,
} from '../../lib/project';
import { useStudioStore } from '../../store/useStudioStore';
import type { Asset, Clip, Playlist, Track } from '../../types';
import { AutomationLane } from './AutomationLane';
import { ClipView } from './ClipView';
import { AUTO_H, HEADER_W, RULER_H, TRACK_H } from './layout';
import { Ruler } from './Ruler';
import { TrackHeader } from './TrackHeader';

function TrackLane({
  track,
  playlist,
  assets,
  pxPerSec,
  width,
  gridImages,
  showEmptyHint,
  selected,
  selectedClip,
}: {
  track: Track;
  playlist: Playlist;
  assets: Map<string, Asset>;
  pxPerSec: number;
  width: number;
  gridImages: string;
  showEmptyHint: boolean;
  selected: boolean;
  selectedClip: { clipId: string; trackId: string } | null;
}) {
  const laneRef = useRef<HTMLDivElement>(null);
  const rangeSelection = useStudioStore((state) => state.rangeSelection);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const state = useStudioStore.getState();
    const project = state.project;
    const lane = laneRef.current;
    if (!project || !lane) return;

    const rect = lane.getBoundingClientRect();
    const pointerStartX = event.clientX;
    const rawTime = Math.max(0, (event.clientX - rect.left) / state.pxPerSec);

    if (state.tool === 'split') {
      const currentTrack = project.tracks.find((item) => item.id === track.id);
      if (!currentTrack) return;
      const activePlaylist = getActivePlaylist(currentTrack);
      const clip = activePlaylist.clips.find(
        (item) => rawTime >= item.start && rawTime <= item.start + item.duration,
      );
      if (!clip) return;
      const splitTime =
        state.editMode === 'grid'
          ? snapTime(project, rawTime, state.editMode, state.snapDivision)
          : rawTime;
      if (
        splitTime > clip.start + 0.02 &&
        splitTime < clip.start + clip.duration - 0.02
      ) {
        state.splitClip(track.id, activePlaylist.id, clip.id, splitTime);
      }
      return;
    }

    const allowRange = state.tool === 'select' || state.tool === 'range';
    const startTime =
      state.editMode === 'grid'
        ? snapTime(project, rawTime, state.editMode, state.snapDivision)
        : rawTime;
    let moved = false;
    let rangeActive = false;

    const onMove = (moveEvent: PointerEvent) => {
      if (!allowRange) return;
      const dx = moveEvent.clientX - pointerStartX;
      if (!moved && Math.abs(dx) < 4) return;
      moved = true;
      const current = useStudioStore.getState();
      const currentProject = current.project;
      if (!currentProject) return;
      const x = Math.max(0, moveEvent.clientX - rect.left);
      let time = x / current.pxPerSec;
      if (current.editMode === 'grid') {
        time = snapTime(currentProject, time, current.editMode, current.snapDivision);
      }
      time = Math.min(time, getTimelineDuration(currentProject));
      const start = Math.min(startTime, time);
      const end = Math.max(startTime, time);
      if (end - start > 0.004) {
        rangeActive = true;
        useStudioStore.setState({
          rangeSelection: { start, end, trackId: track.id },
          selectedClip: null,
        });
      }
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-selecting-range');
      const current = useStudioStore.getState();
      if (!moved) {
        current.clearSelection();
        current.setPlayhead(startTime);
        return;
      }
      if (!rangeActive) {
        current.setPlayhead(startTime);
        return;
      }
      const range = current.rangeSelection;
      if (!range || range.end - range.start < 0.01) {
        current.setRangeSelection(null);
        current.setPlayhead(startTime);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    if (allowRange) document.body.classList.add('is-selecting-range');
  };

  const laneRange =
    rangeSelection && rangeSelection.trackId === track.id ? rangeSelection : null;

  return (
    <div
      className={`track-lane ${selected ? 'selected' : ''}`}
      ref={laneRef}
      data-lane-track={track.id}
      style={{
        width,
        height: TRACK_H,
        backgroundImage: gridImages,
      }}
      onPointerDown={handlePointerDown}
    >
      {playlist.clips.map((clip: Clip) => (
        <ClipView
          key={clip.id}
          clip={clip}
          track={track}
          playlistId={playlist.id}
          asset={clip.assetId ? assets.get(clip.assetId) : undefined}
          pxPerSec={pxPerSec}
          laneHeight={TRACK_H}
          selected={
            Boolean(selectedClip) &&
            selectedClip?.clipId === clip.id &&
            selectedClip?.trackId === track.id
          }
        />
      ))}

      {showEmptyHint ? (
        <div className="lane-empty-hint" aria-hidden="true">
          <Upload size={14} />
          Drop audio files here, use <b>Import</b>, or press <kbd>R</kbd> to record into
          the armed track.
        </div>
      ) : null}

      {laneRange ? (
        <div
          className="range-selection"
          style={{
            left: laneRange.start * pxPerSec,
            width: Math.max(2, (laneRange.end - laneRange.start) * pxPerSec),
          }}
          title="Range selection — press Delete to remove this time range"
        >
          <span>{formatTime(laneRange.end - laneRange.start)}</span>
        </div>
      ) : null}
    </div>
  );
}

function EmptyTimeline() {
  const addTrack = useStudioStore((state) => state.addTrack);
  return (
    <div className="timeline-empty">
      <div className="timeline-empty-card">
        <div className="timeline-empty-icon">
          <Plus size={22} />
        </div>
        <h2>This session is empty</h2>
        <p>
          Add an audio track, drop in a WAV or MP3, or arm a track and record with your
          microphone.
        </p>
        <div className="timeline-empty-actions">
          <button type="button" className="btn btn-primary" onClick={addTrack}>
            <Plus size={16} />
            Add first track
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              document.getElementById(STUDIO_IMPORT_INPUT_ID)?.click()
            }
          >
            <Upload size={16} />
            Import audio
          </button>
        </div>
      </div>
    </div>
  );
}

export function TimelineArea() {
  const project = useStudioStore((state) => state.project);
  const pxPerSec = useStudioStore((state) => state.pxPerSec);
  const playhead = useStudioStore((state) => state.playhead);
  const isPlaying = useStudioStore((state) => state.isPlaying);
  const followPlayhead = useStudioStore((state) => state.followPlayhead);
  const selectedTrackId = useStudioStore((state) => state.selectedTrackId);
  const selectedClip = useStudioStore((state) => state.selectedClip);
  const automationOpen = useStudioStore((state) => state.automationOpen);
  const tool = useStudioStore((state) => state.tool);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!followPlayhead || !isPlaying) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const x = HEADER_W + playhead * pxPerSec;
    const visibleLeft = scroller.scrollLeft + HEADER_W;
    const visibleRight = scroller.scrollLeft + scroller.clientWidth;
    if (x > visibleRight - 56) {
      scroller.scrollLeft = x - scroller.clientWidth + 130;
    } else if (x < visibleLeft + 4) {
      scroller.scrollLeft = Math.max(0, x - HEADER_W - 18);
    }
  }, [playhead, followPlayhead, isPlaying, pxPerSec]);

  if (!project) return null;

  const timelineDuration = getTimelineDuration(project);
  const timelineWidth = Math.max(360, timelineDuration * pxPerSec);
  const barPx = getBarSeconds(project) * pxPerSec;
  const beatPx = getBeatSeconds(project) * pxPerSec;

  const barGradient = `repeating-linear-gradient(to right, transparent 0, transparent ${Math.max(
    1,
    barPx - 1,
  )}px, var(--grid-bar) ${Math.max(1, barPx - 1)}px, var(--grid-bar) ${barPx}px)`;
  const beatGradient =
    beatPx >= 10
      ? `repeating-linear-gradient(to right, transparent 0, transparent ${Math.max(
          1,
          beatPx - 1,
        )}px, var(--grid-beat) ${Math.max(1, beatPx - 1)}px, var(--grid-beat) ${beatPx}px)`
      : '';
  const gridImages = beatGradient ? `${barGradient}, ${beatGradient}` : barGradient;

  const assetMap = new Map<string, Asset>();
  for (const asset of project.assets) assetMap.set(asset.id, asset);
  const anyClips = project.tracks.some(
    (track) => getActivePlaylist(track).clips.length > 0,
  );
  const cycle = project.cycle;
  const cycleActive = cycle.enabled && cycle.end - cycle.start > 0.01;

  return (
    <section className="timeline-area" aria-label="Timeline">
      <div className="timeline-scroll" ref={scrollRef}>
        <div
          className="timeline-content"
          style={{ width: HEADER_W + timelineWidth }}
        >
          <div className="ruler-row" style={{ height: RULER_H }}>
            <div className="ruler-corner">
              <span className="ruler-corner-title">Tracks</span>
              <span className="ruler-corner-meta">bars</span>
            </div>
            <Ruler width={timelineWidth} timelineDuration={timelineDuration} />
          </div>

          <div className={`timeline-body tool-${tool}`}>
            {cycleActive ? (
              <div
                className="cycle-shade"
                style={{
                  left: HEADER_W + cycle.start * pxPerSec,
                  width: Math.max(2, (cycle.end - cycle.start) * pxPerSec),
                }}
                aria-hidden="true"
              />
            ) : null}

            {project.tracks.map((track, index) => {
              const playlist = getActivePlaylist(track);
              const automationVisible =
                automationOpen && selectedTrackId === track.id;
              const rowHeight = TRACK_H + (automationVisible ? AUTO_H : 0);
              return (
                <div
                  className="track-row"
                  key={track.id}
                  style={{ height: rowHeight }}
                  data-track-row={track.id}
                >
                  <TrackHeader
                    track={track}
                    index={index}
                    playlistName={playlist.name}
                    clipCount={playlist.clips.length}
                    selected={selectedTrackId === track.id}
                  />
                  <div className="track-lane-stack" style={{ width: timelineWidth }}>
                    <TrackLane
                      track={track}
                      playlist={playlist}
                      assets={assetMap}
                      pxPerSec={pxPerSec}
                      width={timelineWidth}
                      gridImages={gridImages}
                      showEmptyHint={!anyClips && index === 0}
                      selected={selectedTrackId === track.id}
                      selectedClip={selectedClip}
                    />
                    {automationVisible ? (
                      <AutomationLane
                        track={track}
                        pxPerSec={pxPerSec}
                        width={timelineWidth}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}

            {project.tracks.length > 0 ? (
              <div
                className="timeline-playhead"
                style={{ left: HEADER_W + playhead * pxPerSec }}
                aria-hidden="true"
              />
            ) : null}
          </div>
        </div>
      </div>

      {project.tracks.length === 0 ? <EmptyTimeline /> : null}
    </section>
  );
}
