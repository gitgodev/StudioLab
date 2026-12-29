import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Eraser, Layers, Plus } from 'lucide-react';
import { drawPeaks } from '../audio/waveform';
import {
  getActivePlaylist,
  getTimelineDuration,
  snapTime,
} from '../lib/project';
import { getGridLines } from '../lib/tempo';
import { useStudioStore } from '../store/useStudioStore';
import type { Asset, Clip, Playlist, Project, Track } from '../types';
import { DockHeader } from './DockHeader';

const LABEL_W = 176;
const RULER_H = 22;
const COMP_LANE_H = 54;
const TAKE_LANE_H = 46;

function CompClip({
  clip,
  asset,
  pxPerSec,
  laneHeight,
  color,
  theme,
}: {
  clip: Clip;
  asset?: Asset;
  pxPerSec: number;
  laneHeight: number;
  color: string;
  theme: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const width = Math.max(4, clip.duration * pxPerSec);
  const height = Math.max(16, laneHeight - 8);

  useEffect(() => {
    if (clip.kind !== 'audio' || !asset) return;
    drawPeaks(
      canvasRef.current,
      asset.peaks,
      asset.duration,
      clip.offset,
      clip.duration,
      width,
      height,
      undefined,
      10,
    );
  }, [clip.kind, clip.offset, clip.duration, asset, width, height, theme]);

  return (
    <div
      className={`comp-clip ${clip.kind === 'midi' ? 'is-midi' : ''}`}
      style={{
        left: clip.start * pxPerSec,
        width,
        height,
        ['--comp-color' as string]: color,
      }}
      title={`${clip.name}${clip.kind === 'midi' ? ' · MIDI' : ''}`}
    >
      {clip.kind === 'audio' ? (
        <canvas ref={canvasRef} className="comp-clip-canvas" aria-hidden="true" />
      ) : null}
      <span>{clip.name}</span>
    </div>
  );
}

function EmptyCompPanel({
  audioTracks,
}: {
  audioTracks: Track[];
}) {
  const selectTrack = useStudioStore((state) => state.selectTrack);
  const openCompPanel = useStudioStore((state) => state.openCompPanel);
  return (
    <section className="mixer-panel comp-panel" aria-label="Take Comping">
      <DockHeader info={<span className="dock-context-text">Select an audio track</span>} />
      <div className="dock-empty">
        <div className="dock-empty-icon">
          <Layers size={22} />
        </div>
        <strong>Take comping works on audio tracks</strong>
        <span>
          Pick an audio track to build a comp from its playlist take lanes. Instrument
          tracks keep their own playlists in the Inspector.
        </span>
        {audioTracks.length > 0 ? (
          <div className="dock-empty-list">
            {audioTracks.map((track) => (
              <button
                key={track.id}
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => {
                  selectTrack(track.id);
                  openCompPanel(track.id);
                }}
              >
                <Layers size={12} />
                {track.name}
              </button>
            ))}
          </div>
        ) : (
          <span className="dock-empty-note">Add an audio track from the + Track menu.</span>
        )}
      </div>
    </section>
  );
}

function CompEditor({ track, project }: { track: Track; project: Project }) {
  const pxPerSec = useStudioStore((state) => state.pxPerSec);
  const theme = useStudioStore((state) => state.theme);
  const createCompPlaylist = useStudioStore((state) => state.createCompPlaylist);
  const createTakePlaylist = useStudioStore((state) => state.createTakePlaylist);
  const compFromTake = useStudioStore((state) => state.compFromTake);
  const eraseCompRange = useStudioStore((state) => state.eraseCompRange);
  const [eraseMode, setEraseMode] = useState(false);
  const [drag, setDrag] = useState<{
    laneKey: string;
    start: number;
    end: number;
  } | null>(null);

  const comp = getActivePlaylist(track);
  const takes = track.playlists.filter((playlist) => playlist.id !== comp.id);
  const timelineDuration = getTimelineDuration(project);
  const timelineWidth = Math.max(320, timelineDuration * pxPerSec);
  const gridLines = getGridLines(project, 0, timelineDuration, '1/4', false);
  const barLines = gridLines.filter((line) => line.kind === 'bar');
  const assetMap = new Map<string, Asset>();
  for (const asset of project.assets) assetMap.set(asset.id, asset);

  const renderGridLines = () => (
    <div className="comp-lane-grid" aria-hidden="true">
      {gridLines.map((line) => (
        <i
          key={`${line.kind}-${line.index}`}
          className={`lg-${line.kind}`}
          style={{ left: line.time * pxPerSec }}
        />
      ))}
    </div>
  );

  const startRangeDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    source: Playlist,
    mode: 'comp' | 'erase',
  ) => {
    if (event.button !== 0) return;
    const lane = event.currentTarget;
    const rect = lane.getBoundingClientRect();
    const state = useStudioStore.getState();
    const projectNow = state.project;
    if (!projectNow) return;
    const pointerStartX = event.clientX;
    const maxTime = getTimelineDuration(projectNow);
    const rawAt = (clientX: number) => {
      const raw = Math.max(0, Math.min(maxTime, (clientX - rect.left) / state.pxPerSec));
      return state.editMode === 'grid'
        ? snapTime(projectNow, raw, state.editMode, state.snapDivision)
        : raw;
    };
    const startTime = rawAt(event.clientX);
    let currentEnd = startTime;
    let moved = false;
    const laneKey = `${source.id}-${mode}`;
    setDrag({ laneKey, start: startTime, end: startTime });

    const onMove = (moveEvent: PointerEvent) => {
      if (Math.abs(moveEvent.clientX - pointerStartX) >= 4) moved = true;
      currentEnd = rawAt(moveEvent.clientX);
      setDrag({
        laneKey,
        start: Math.min(startTime, currentEnd),
        end: Math.max(startTime, currentEnd),
      });
    };

    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('is-selecting-range');
      setDrag(null);
      const a = Math.min(startTime, currentEnd);
      const b = Math.max(startTime, currentEnd);
      if (!moved || b - a < 0.01) return;
      const current = useStudioStore.getState();
      if (mode === 'erase') current.eraseCompRange(track.id, a, b);
      else current.compFromTake(track.id, source.id, a, b);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    document.body.classList.add('is-selecting-range');
  };

  const renderLane = (
    playlist: Playlist,
    height: number,
    laneKey: string,
    mode: 'comp' | 'erase',
  ) => {
    const ownDrag = drag && drag.laneKey === laneKey ? drag : null;
    return (
      <div
        className="comp-lane"
        style={{ height, width: timelineWidth }}
        onPointerDown={(event) => startRangeDrag(event, playlist, mode)}
      >
        {renderGridLines()}
        {playlist.clips.map((clip) => (
          <CompClip
            key={clip.id}
            clip={clip}
            asset={clip.assetId ? assetMap.get(clip.assetId) : undefined}
            pxPerSec={pxPerSec}
            laneHeight={height}
            color={track.color}
            theme={theme}
          />
        ))}
        {playlist.clips.length === 0 ? (
          <span className="comp-empty-lane">
            {mode === 'erase' ? 'Empty comp' : 'Empty take — record or drag audio here'}
          </span>
        ) : null}
        {ownDrag ? (
          <div
            className="comp-range"
            style={{
              left: ownDrag.start * pxPerSec,
              width: Math.max(2, (ownDrag.end - ownDrag.start) * pxPerSec),
            }}
          >
            <span>{(ownDrag.end - ownDrag.start).toFixed(2)} s</span>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <section className="mixer-panel comp-panel" aria-label="Take Comping">
      <DockHeader
        info={
          <div className="pr-info">
            <strong>{track.name}</strong>
            <span>
              Comp target: {comp.name} · {takes.length} take lane
              {takes.length === 1 ? '' : 's'}
            </span>
          </div>
        }
      />
      <div className="comp-toolbar">
        <div className="segmented pr-tools" role="group" aria-label="Comp tool">
          <button
            type="button"
            className={`seg-button ${!eraseMode ? 'active' : ''}`}
            onClick={() => setEraseMode(false)}
            title="Comp: drag across a take lane to copy that range into the active comp playlist"
          >
            <Layers size={12} />
            Comp range
          </button>
          <button
            type="button"
            className={`seg-button ${eraseMode ? 'active' : ''}`}
            onClick={() => setEraseMode(true)}
            title="Erase: drag across the comp lane to remove that range from the comp"
          >
            <Eraser size={12} />
            Erase comp
          </button>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => createCompPlaylist(track.id)}
          title="Create a new empty comp playlist and make it the target"
        >
          <Plus size={12} />
          New Comp
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => createTakePlaylist(track.id)}
          title="Create a new take playlist and arm this track for recording into it"
        >
          <Plus size={12} />
          New Take
        </button>
        <span className="pr-inline-hint">
          {takes.length === 0
            ? 'No take lanes yet — create a New Take (or duplicate a playlist), record or drop audio, then comp ranges into the target.'
            : eraseMode
              ? 'Drag across the COMP lane to erase a range from the comp.'
              : `Drag across a TAKE lane to copy that range into “${comp.name}”. Non-destructive: takes are never changed.`}
        </span>
      </div>

      <div className="comp-body">
        <div
          className="comp-inner"
          style={{ width: LABEL_W + timelineWidth }}
        >
          <div className="comp-ruler-row" style={{ height: RULER_H }}>
            <div className="comp-ruler-corner" style={{ width: LABEL_W }}>
              Playlists
            </div>
            <div className="comp-ruler" style={{ width: timelineWidth }}>
              {barLines.map((line, index) => (
                <div
                  key={line.index}
                  className="comp-ruler-tick"
                  style={{ left: line.time * pxPerSec }}
                >
                  {index === 0 ||
                  (line.time - barLines[index - 1].time) * pxPerSec >= 26 ? (
                    <span>{line.bar}</span>
                  ) : null}
                </div>
              ))}
              {gridLines
                .filter((line) => line.kind === 'beat')
                .map((line) => (
                  <div
                    key={`beat-${line.index}`}
                    className="comp-ruler-beat"
                    style={{ left: line.time * pxPerSec }}
                  />
                ))}
            </div>
          </div>

          <div className="comp-row" style={{ height: COMP_LANE_H }}>
            <div
              className="comp-label comp-label-target"
              style={{ width: LABEL_W, ['--comp-color' as string]: track.color }}
            >
              <span className="comp-badge comp">COMP</span>
              <strong>{comp.name}</strong>
              <em>{comp.clips.length} clip{comp.clips.length === 1 ? '' : 's'}</em>
            </div>
            {renderLane(comp, COMP_LANE_H, `${comp.id}-erase`, 'erase')}
          </div>

          {takes.map((take) => (
            <div className="comp-row" key={take.id} style={{ height: TAKE_LANE_H }}>
              <div
                className="comp-label"
                style={{ width: LABEL_W, ['--comp-color' as string]: track.color }}
              >
                <span className="comp-badge take">TAKE</span>
                <strong>{take.name}</strong>
                <em>{take.clips.length} clip{take.clips.length === 1 ? '' : 's'}</em>
              </div>
              {renderLane(take, TAKE_LANE_H, `${take.id}-comp`, 'comp')}
            </div>
          ))}

          {takes.length === 0 ? (
            <div className="comp-row comp-row-empty" style={{ height: TAKE_LANE_H }}>
              <div className="comp-label" style={{ width: LABEL_W }}>
                <span className="comp-badge take">TAKE</span>
                <em>No take lanes</em>
              </div>
              <div
                className="comp-lane comp-lane-placeholder"
                style={{ width: timelineWidth }}
              >
                {renderGridLines()}
                <span className="comp-placeholder-text">
                  Use <b>New Take</b> to add a playlist and record into it, or duplicate
                  the active playlist in the Inspector.
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function CompPanel() {
  const project = useStudioStore((state) => state.project);
  const selectedTrackId = useStudioStore((state) => state.selectedTrackId);
  if (!project) return null;
  const audioTracks = project.tracks.filter((track) => track.type === 'audio');
  const selected = project.tracks.find(
    (track) => track.id === selectedTrackId && track.type === 'audio',
  );
  if (!selected) {
    return <EmptyCompPanel audioTracks={audioTracks} />;
  }
  return <CompEditor track={selected} project={project} />;
}
