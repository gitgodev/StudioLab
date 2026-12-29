import type { ReactNode } from 'react';
import {
  Circle,
  Columns2,
  Crop,
  Hand,
  Keyboard,
  LocateFixed,
  Maximize2,
  MousePointer2,
  Pause,
  Play,
  Radio,
  Repeat,
  Scissors,
  SkipBack,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  formatBarsBeats,
  formatDb,
  formatTime,
  SNAP_LABELS,
} from '../lib/project';
import { useStudioStore } from '../store/useStudioStore';
import type { SnapDivision, Tool } from '../types';
import { EditableNumber, LiveSlider, Meter } from './common';

const TOOLS: Array<{
  id: Tool;
  label: string;
  key: string;
  icon: ReactNode;
}> = [
  { id: 'select', label: 'Select', key: '1', icon: <MousePointer2 size={16} /> },
  { id: 'grab', label: 'Grabber', key: '2', icon: <Hand size={16} /> },
  { id: 'trim', label: 'Trim', key: '3', icon: <Crop size={16} /> },
  { id: 'range', label: 'Range', key: '4', icon: <Columns2 size={16} /> },
  { id: 'split', label: 'Split', key: '5', icon: <Scissors size={16} /> },
];

const SNAP_OPTIONS: SnapDivision[] = ['bar', '1/2', '1/4', '1/8', '1/16'];

const TOOL_HINTS: Record<Tool, string> = {
  select: 'Select: click or drag clips, trim with the edge handles, or drag empty lanes to select a range.',
  grab: 'Grabber: drag clips freely between time and tracks.',
  trim: 'Trim: drag clip edges to trim starts and ends.',
  range: 'Range: drag across a lane to select a time range, then press Delete to remove it.',
  split: 'Split: click inside a clip to slice it at the grid position.',
};

export function TransportBar() {
  const project = useStudioStore((state) => state.project);
  const tool = useStudioStore((state) => state.tool);
  const setTool = useStudioStore((state) => state.setTool);
  const editMode = useStudioStore((state) => state.editMode);
  const setEditMode = useStudioStore((state) => state.setEditMode);
  const snapDivision = useStudioStore((state) => state.snapDivision);
  const setSnapDivision = useStudioStore((state) => state.setSnapDivision);
  const isPlaying = useStudioStore((state) => state.isPlaying);
  const isRecording = useStudioStore((state) => state.isRecording);
  const metronome = useStudioStore((state) => state.metronome);
  const musicalTyping = useStudioStore((state) => state.musicalTyping);
  const keyboardOctave = useStudioStore((state) => state.keyboardOctave);
  const toggleMusicalTyping = useStudioStore((state) => state.toggleMusicalTyping);
  const midiEnabled = useStudioStore((state) => state.midiEnabled);
  const midiInputs = useStudioStore((state) => state.midiInputs);
  const enableMidiInputs = useStudioStore((state) => state.enableMidiInputs);
  const playhead = useStudioStore((state) => state.playhead);
  const timeDisplay = useStudioStore((state) => state.timeDisplay);
  const setTimeDisplay = useStudioStore((state) => state.setTimeDisplay);
  const togglePlay = useStudioStore((state) => state.togglePlay);
  const returnToStart = useStudioStore((state) => state.returnToStart);
  const toggleCycle = useStudioStore((state) => state.toggleCycle);
  const toggleMetronome = useStudioStore((state) => state.toggleMetronome);
  const startRecording = useStudioStore((state) => state.startRecording);
  const stopRecording = useStudioStore((state) => state.stopRecording);
  const updateBpm = useStudioStore((state) => state.updateBpm);
  const zoomBy = useStudioStore((state) => state.zoomBy);
  const fitProjectToView = useStudioStore((state) => state.fitProjectToView);
  const followPlayhead = useStudioStore((state) => state.followPlayhead);
  const toggleFollowPlayhead = useStudioStore((state) => state.toggleFollowPlayhead);

  if (!project) return null;

  return (
    <section className="transport-bar" aria-label="Tools and transport">
      <div className="tb-group tb-left">
        <div className="segmented tool-segmented" role="toolbar" aria-label="Editing tools">
          {TOOLS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`seg-button seg-icon ${tool === item.id ? 'active' : ''}`}
              title={`${item.label} (${item.key})`}
              aria-label={`${item.label} tool`}
              aria-pressed={tool === item.id}
              onClick={() => setTool(item.id)}
            >
              {item.icon}
            </button>
          ))}
        </div>

        <div className="segmented mode-segmented" role="group" aria-label="Edit mode">
          <button
            type="button"
            className={`seg-button ${editMode === 'slip' ? 'active' : ''}`}
            title="Slip mode: free positioning"
            aria-pressed={editMode === 'slip'}
            onClick={() => setEditMode('slip')}
          >
            Slip
          </button>
          <button
            type="button"
            className={`seg-button ${editMode === 'grid' ? 'active' : ''}`}
            title="Grid mode: snap to the selected value (G)"
            aria-pressed={editMode === 'grid'}
            onClick={() => setEditMode('grid')}
          >
            Grid
          </button>
          <button
            type="button"
            className={`seg-button ${editMode === 'shuffle' ? 'active' : ''}`}
            title="Shuffle mode: clips stay packed end-to-end; moves and trims ripple"
            aria-pressed={editMode === 'shuffle'}
            onClick={() => setEditMode('shuffle')}
          >
            Shuffle
          </button>
          <button
            type="button"
            className={`seg-button ${editMode === 'spot' ? 'active' : ''}`}
            title="Spot mode: click a clip to place it at an exact bar|beat|tick or time"
            aria-pressed={editMode === 'spot'}
            onClick={() => setEditMode('spot')}
          >
            Spot
          </button>
        </div>

        <label
          className={`select-chip snap-chip ${editMode === 'grid' ? '' : 'is-muted'}`}
          title="Grid value (used in Grid mode)"
        >
          <span>Grid</span>
          <select
            value={snapDivision}
            aria-label="Grid value"
            onChange={(event) =>
              setSnapDivision(event.currentTarget.value as SnapDivision)
            }
          >
            {SNAP_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {SNAP_LABELS[option]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="tb-group tb-center">
        <button
          type="button"
          className="icon-button"
          title="Return to start (Home)"
          aria-label="Return to start"
          onClick={() => void returnToStart()}
        >
          <SkipBack size={17} />
        </button>
        <button
          type="button"
          className={`transport-button play-button ${isPlaying ? 'is-playing' : ''}`}
          title="Play / Pause (Space)"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onClick={() => void togglePlay()}
        >
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <button
          type="button"
          className={`transport-button record-button ${isRecording ? 'is-recording' : ''}`}
          title="Record / Stop recording (R) — records to the armed track"
          aria-label={isRecording ? 'Stop recording' : 'Start recording'}
          aria-pressed={isRecording}
          onClick={() => {
            if (isRecording) void stopRecording();
            else void startRecording();
          }}
        >
          <Circle size={15} fill="currentColor" />
        </button>
        <button
          type="button"
          className={`icon-button ${project.cycle.enabled ? 'is-active' : ''}`}
          title="Cycle / loop playback (C)"
          aria-label="Toggle cycle playback"
          aria-pressed={project.cycle.enabled}
          onClick={toggleCycle}
        >
          <Repeat size={17} />
        </button>

        <button
          type="button"
          className="time-display"
          title="Toggle time / bars|beats display"
          aria-label="Toggle time display"
          onClick={() => setTimeDisplay(timeDisplay === 'time' ? 'bars' : 'time')}
        >
          <span className="time-main">
            {timeDisplay === 'time'
              ? formatTime(playhead)
              : formatBarsBeats(project, playhead)}
          </span>
          <span className="time-sub">
            {timeDisplay === 'time'
              ? formatBarsBeats(project, playhead)
              : formatTime(playhead)}
          </span>
        </button>

        <button
          type="button"
          className={`icon-button ${metronome ? 'is-active' : ''}`}
          title="Metronome (M)"
          aria-label="Toggle metronome"
          aria-pressed={metronome}
          onClick={toggleMetronome}
        >
          <Volume2 size={17} />
        </button>

        <EditableNumber
          value={project.bpm}
          onCommit={updateBpm}
          min={30}
          max={300}
          decimals={1}
          suffix="BPM"
          ariaLabel="Tempo in beats per minute"
          title="Tempo — click to edit"
          className="bpm-editor"
        />
        <span className="meter-chip" title="Time signature — edit in Inspector">
          {project.timeSigNum}/{project.timeSigDen}
        </span>
      </div>

      <div className="tb-group tb-right">
        <div className="header-button-group input-mode-group" role="group" aria-label="MIDI input">
          <button
            type="button"
            className={`icon-button ${musicalTyping ? 'is-active' : ''}`}
            title="Musical Typing (⌘/Ctrl + K) — play notes on A W S E D F T G Y H U J K…, Z/X shifts octave"
            aria-label="Toggle Musical Typing"
            aria-pressed={musicalTyping}
            onClick={toggleMusicalTyping}
          >
            <Keyboard size={16} />
          </button>
          <button
            type="button"
            className={`icon-button ${midiEnabled ? 'is-active' : ''}`}
            title={
              midiEnabled
                ? midiInputs.length > 0
                  ? `MIDI In: ${midiInputs.map((device) => device.name).join(', ')}`
                  : 'MIDI In enabled — connect a controller'
                : 'Enable MIDI In (Web MIDI controller)'
            }
            aria-label="Enable MIDI Input"
            aria-pressed={midiEnabled}
            onClick={() => void enableMidiInputs()}
          >
            <Radio size={16} />
          </button>
          {musicalTyping ? (
            <span
              className="typing-octave-chip"
              title={`Musical Typing octave C${keyboardOctave} — use Z / X to shift`}
            >
              C{keyboardOctave}
            </span>
          ) : null}
        </div>

        <div className="tb-master" title="Master output">
          <span className="tb-caption">MASTER</span>
          <Meter id="master" className="meter-toolbar" />
          <LiveSlider
            value={project.master.gainDb}
            min={-60}
            max={6}
            step={0.1}
            resetTo={0}
            ariaLabel="Master volume"
            title="Master volume — double-click to reset"
            className="master-slider"
            apply={(draft, value) => {
              draft.master.gainDb = value;
            }}
          />
          <span className="tb-master-value">{formatDb(project.master.gainDb)}</span>
        </div>

        <div className="header-button-group zoom-group" role="group" aria-label="Zoom">
          <button
            type="button"
            className="icon-button"
            title="Zoom out (⌘/Ctrl -)"
            aria-label="Zoom out"
            onClick={() => zoomBy(0.8)}
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="Fit session to view (F)"
            aria-label="Fit session to view"
            onClick={fitProjectToView}
          >
            <Maximize2 size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="Zoom in (⌘/Ctrl +)"
            aria-label="Zoom in"
            onClick={() => zoomBy(1.25)}
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            className={`icon-button ${followPlayhead ? 'is-active' : ''}`}
            title="Follow playhead while playing (L)"
            aria-label="Toggle follow playhead"
            aria-pressed={followPlayhead}
            onClick={toggleFollowPlayhead}
          >
            <LocateFixed size={16} />
          </button>
        </div>
      </div>

      <div className="transport-hint" role="note">
        <span className={`hint-tool-badge tool-${tool}`}>{tool}</span>
        <span className="hint-mode-badge" title={`${editMode} mode`}>
          {editMode}
        </span>
        <span>
          {editMode === 'shuffle'
            ? 'Shuffle: clips ripple end-to-end on move, trim, and delete. '
            : editMode === 'spot'
              ? 'Spot: click a clip to enter its exact start position. '
              : ''}
          {TOOL_HINTS[tool]}
        </span>
      </div>
    </section>
  );
}
