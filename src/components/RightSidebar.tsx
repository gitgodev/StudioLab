import type { ReactNode } from 'react';
import {
  Activity,
  Copy,
  Keyboard,
  MapPin,
  Play,
  Plus,
  Scissors,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatBarsBeats,
  formatDb,
  formatTime,
  getArrangementEnd,
  findAsset,
  findClip,
} from '../lib/project';
import { SHORTCUT_GROUPS } from '../lib/shortcuts';
import { useStudioStore } from '../store/useStudioStore';
import { TRACK_COLORS, type Clip, type Project, type SelectedClip, type Track } from '../types';
import { EditableNumber, EditableText, LiveSlider } from './common';

function formatPan(pan: number): string {
  if (Math.abs(pan) < 0.01) return 'C';
  return pan < 0 ? `L ${Math.round(-pan * 100)}` : `R ${Math.round(pan * 100)}`;
}

function ParamRow({
  label,
  value,
  display,
  min,
  max,
  step,
  apply,
  resetTo,
  disabled = false,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  apply: (draft: Project, value: number) => void;
  resetTo?: number;
  disabled?: boolean;
}) {
  return (
    <div className={`param-row ${disabled ? 'is-disabled' : ''}`}>
      <div className="param-head">
        <span>{label}</span>
        <span className="param-value">{display}</span>
      </div>
      <LiveSlider
        value={value}
        min={min}
        max={max}
        step={step}
        apply={apply}
        resetTo={resetTo}
        disabled={disabled}
        ariaLabel={label}
        title={resetTo !== undefined ? `${label} — double-click to reset` : label}
      />
    </div>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel-section">
      <div className="section-title-row">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function ClipPanel({ track, clip, target }: { track: Track; clip: Clip; target: SelectedClip }) {
  const project = useStudioStore((state) => state.project);
  const renameClip = useStudioStore((state) => state.renameClip);
  const patchClip = useStudioStore((state) => state.patchClip);
  const splitSelectedAtPlayhead = useStudioStore((state) => state.splitSelectedAtPlayhead);
  const duplicateSelectedClip = useStudioStore((state) => state.duplicateSelectedClip);
  const deleteSelection = useStudioStore((state) => state.deleteSelection);
  if (!project) return null;
  const asset = findAsset(project, clip.assetId);
  const maxFade = Math.max(0.02, clip.duration);

  return (
    <Section title="Clip">
      <div className="clip-panel-head">
        <span className="color-dot" style={{ background: track.color }} />
        <span className="muted-text">on {track.name}</span>
      </div>
      <EditableText
        value={clip.name}
        onCommit={(name) => renameClip(target, name)}
        className="panel-text-input clip-name-input"
        ariaLabel="Clip name"
        maxLength={64}
      />
      <div className="readout-grid">
        <div>
          <span>Start</span>
          <strong>{formatBarsBeats(project, clip.start)}</strong>
          <em>{formatTime(clip.start)}</em>
        </div>
        <div>
          <span>Length</span>
          <strong>{formatTime(clip.duration)}</strong>
          <em>{(Math.round(clip.duration * 100) / 100).toFixed(2)} s</em>
        </div>
        <div>
          <span>Source offset</span>
          <strong>{formatTime(clip.offset)}</strong>
          <em>{asset?.name ?? 'Missing audio'}</em>
        </div>
      </div>
      <ParamRow
        label="Clip gain"
        value={clip.gainDb}
        display={formatDb(clip.gainDb)}
        min={-24}
        max={12}
        step={0.1}
        resetTo={0}
        apply={(draft, value) => {
          const found = findClip(draft, target);
          if (found) {
            found.clip.gainDb = value;
          }
        }}
      />
      <ParamRow
        label="Fade in"
        value={clip.fadeIn}
        display={`${clip.fadeIn.toFixed(2)} s`}
        min={0}
        max={maxFade}
        step={0.01}
        resetTo={0}
        apply={(draft, value) => {
          const found = findClip(draft, target);
          if (found) {
            found.clip.fadeIn = value;
          }
        }}
      />
      <ParamRow
        label="Fade out"
        value={clip.fadeOut}
        display={`${clip.fadeOut.toFixed(2)} s`}
        min={0}
        max={maxFade}
        step={0.01}
        resetTo={0}
        apply={(draft, value) => {
          const found = findClip(draft, target);
          if (found) {
            found.clip.fadeOut = value;
          }
        }}
      />
      <div className="button-row">
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          title="Split at playhead (S)"
          onClick={splitSelectedAtPlayhead}
        >
          <Scissors size={13} />
          Split
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          title="Duplicate (⌘/Ctrl + D)"
          onClick={duplicateSelectedClip}
        >
          <Copy size={13} />
          Duplicate
        </button>
        <button
          type="button"
          className="btn btn-danger btn-xs"
          title="Delete (Delete / Backspace)"
          onClick={deleteSelection}
        >
          <Trash2 size={13} />
          Delete
        </button>
      </div>
    </Section>
  );
}

function TrackPanel({ track }: { track: Track }) {
  const project = useStudioStore((state) => state.project);
  const renameTrack = useStudioStore((state) => state.renameTrack);
  const setTrackColor = useStudioStore((state) => state.setTrackColor);
  const toggleMute = useStudioStore((state) => state.toggleMute);
  const toggleSolo = useStudioStore((state) => state.toggleSolo);
  const toggleArm = useStudioStore((state) => state.toggleArm);
  const setTrackOutput = useStudioStore((state) => state.setTrackOutput);
  const toggleTrackEffect = useStudioStore((state) => state.toggleTrackEffect);
  const duplicateTrack = useStudioStore((state) => state.duplicateTrack);
  const deleteTrack = useStudioStore((state) => state.deleteTrack);
  const setActivePlaylist = useStudioStore((state) => state.setActivePlaylist);
  const addPlaylist = useStudioStore((state) => state.addPlaylist);
  const duplicatePlaylist = useStudioStore((state) => state.duplicatePlaylist);
  const renamePlaylist = useStudioStore((state) => state.renamePlaylist);
  const deletePlaylist = useStudioStore((state) => state.deletePlaylist);
  const automationOpen = useStudioStore((state) => state.automationOpen);
  const toggleAutomationOpen = useStudioStore((state) => state.toggleAutomationOpen);

  if (!project) return null;

  const eq = track.effects;

  return (
    <>
      <Section
        title="Track"
        action={
          <button
            type="button"
            className={`mini-toggle ${automationOpen ? 'on' : ''}`}
            title="Show or hide the volume automation lane for the selected track (A)"
            aria-pressed={automationOpen}
            onClick={toggleAutomationOpen}
          >
            <Activity size={12} />
            Automation
          </button>
        }
      >
        <EditableText
          value={track.name}
          onCommit={(name) => renameTrack(track.id, name)}
          className="panel-text-input track-name-input"
          ariaLabel="Track name"
          maxLength={64}
        />
        <div className="color-row" role="group" aria-label="Track color">
          {TRACK_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={`color-swatch ${track.color === color ? 'active' : ''}`}
              style={{ background: color }}
              title="Set track color"
              aria-label={`Set track color ${color}`}
              onClick={() => setTrackColor(track.id, color)}
            />
          ))}
          <div className="spacer" />
          <button
            type="button"
            className={`mini-toggle mute ${track.muted ? 'on' : ''}`}
            aria-pressed={track.muted}
            onClick={() => toggleMute(track.id)}
          >
            Mute
          </button>
          <button
            type="button"
            className={`mini-toggle solo ${track.soloed ? 'on' : ''}`}
            aria-pressed={track.soloed}
            onClick={() => toggleSolo(track.id)}
          >
            Solo
          </button>
          <button
            type="button"
            className={`mini-toggle arm ${track.armed ? 'on' : ''}`}
            aria-pressed={track.armed}
            title="Record goes to the armed track"
            onClick={() => toggleArm(track.id)}
          >
            Arm
          </button>
        </div>

        <div className="param-grid-2">
          <label className="select-field">
            <span>Output</span>
            <select
              value={track.output}
              aria-label="Track output routing"
              onChange={(event) => setTrackOutput(track.id, event.currentTarget.value)}
            >
              <option value="master">Master</option>
              {project.buses.map((bus) => (
                <option key={bus.id} value={bus.id}>
                  {bus.name}
                </option>
              ))}
            </select>
          </label>
          <div className="route-readout">
            <span>Signal path</span>
            <strong>
              {track.output === 'master'
                ? 'Track → Master'
                : `Track → ${project.buses.find((bus) => bus.id === track.output)?.name ?? 'Bus'}`}
            </strong>
          </div>
        </div>

        <ParamRow
          label="Volume"
          value={track.gainDb}
          display={formatDb(track.gainDb)}
          min={-60}
          max={6}
          step={0.1}
          resetTo={0}
          apply={(draft, value) => {
            const target = draft.tracks.find((item) => item.id === track.id);
            if (target) target.gainDb = value;
          }}
        />
        <ParamRow
          label="Pan"
          value={track.pan}
          display={formatPan(track.pan)}
          min={-1}
          max={1}
          step={0.01}
          resetTo={0}
          apply={(draft, value) => {
            const target = draft.tracks.find((item) => item.id === track.id);
            if (target) target.pan = value;
          }}
        />
      </Section>

      <Section title="Insert effects">
        <div className="fx-block">
          <div className="fx-head">
            <button
              type="button"
              className={`fx-toggle ${eq.eqEnabled ? 'on' : ''}`}
              aria-pressed={eq.eqEnabled}
              onClick={() => toggleTrackEffect(track.id, 'eqEnabled')}
            >
              EQ
            </button>
            <div className="fx-meta">
              <strong>3-band equalizer</strong>
              <span>{eq.eqEnabled ? 'Active in signal path' : 'Bypassed'}</span>
            </div>
          </div>
          <ParamRow
            label="Low · 140 Hz"
            value={eq.eqLowDb}
            display={`${eq.eqLowDb > 0 ? '+' : ''}${eq.eqLowDb.toFixed(1)} dB`}
            min={-12}
            max={12}
            step={0.1}
            resetTo={0}
            disabled={!eq.eqEnabled}
            apply={(draft, value) => {
              const target = draft.tracks.find((item) => item.id === track.id);
              if (target) target.effects.eqLowDb = value;
            }}
          />
          <ParamRow
            label="Mid · 1 kHz"
            value={eq.eqMidDb}
            display={`${eq.eqMidDb > 0 ? '+' : ''}${eq.eqMidDb.toFixed(1)} dB`}
            min={-12}
            max={12}
            step={0.1}
            resetTo={0}
            disabled={!eq.eqEnabled}
            apply={(draft, value) => {
              const target = draft.tracks.find((item) => item.id === track.id);
              if (target) target.effects.eqMidDb = value;
            }}
          />
          <ParamRow
            label="High · 7 kHz"
            value={eq.eqHighDb}
            display={`${eq.eqHighDb > 0 ? '+' : ''}${eq.eqHighDb.toFixed(1)} dB`}
            min={-12}
            max={12}
            step={0.1}
            resetTo={0}
            disabled={!eq.eqEnabled}
            apply={(draft, value) => {
              const target = draft.tracks.find((item) => item.id === track.id);
              if (target) target.effects.eqHighDb = value;
            }}
          />
        </div>

        <div className="fx-block">
          <div className="fx-head">
            <button
              type="button"
              className={`fx-toggle ${eq.compEnabled ? 'on' : ''}`}
              aria-pressed={eq.compEnabled}
              onClick={() => toggleTrackEffect(track.id, 'compEnabled')}
            >
              CMP
            </button>
            <div className="fx-meta">
              <strong>Dynamics compressor</strong>
              <span>{eq.compEnabled ? 'Active in signal path' : 'Bypassed'}</span>
            </div>
          </div>
          <ParamRow
            label="Threshold"
            value={eq.compThresholdDb}
            display={`${eq.compThresholdDb.toFixed(1)} dB`}
            min={-48}
            max={0}
            step={0.5}
            resetTo={-18}
            disabled={!eq.compEnabled}
            apply={(draft, value) => {
              const target = draft.tracks.find((item) => item.id === track.id);
              if (target) target.effects.compThresholdDb = value;
            }}
          />
          <ParamRow
            label="Ratio"
            value={eq.compRatio}
            display={`${eq.compRatio.toFixed(1)} : 1`}
            min={1}
            max={12}
            step={0.1}
            resetTo={4}
            disabled={!eq.compEnabled}
            apply={(draft, value) => {
              const target = draft.tracks.find((item) => item.id === track.id);
              if (target) target.effects.compRatio = value;
            }}
          />
        </div>
      </Section>

      <Section
        title="Playlists"
        action={
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => addPlaylist(track.id)}
            title="Create a new empty playlist and make it active"
          >
            <Plus size={12} />
            New
          </button>
        }
      >
        <p className="section-hint">
          Alternate takes or arrangements for this track. The active playlist is what
          plays, edits, and exports.
        </p>
        <div className="playlist-list">
          {track.playlists.map((playlist) => {
            const active = playlist.id === track.activePlaylistId;
            return (
              <div
                className={`playlist-row ${active ? 'active' : ''}`}
                key={playlist.id}
              >
                <button
                  type="button"
                  className="playlist-activate"
                  title={active ? 'Active playlist' : 'Make active'}
                  aria-label={`Make ${playlist.name} active`}
                  aria-pressed={active}
                  onClick={() => setActivePlaylist(track.id, playlist.id)}
                >
                  <Play size={10} fill="currentColor" />
                </button>
                <EditableText
                  value={playlist.name}
                  onCommit={(name) => renamePlaylist(track.id, playlist.id, name)}
                  className="playlist-name"
                  ariaLabel="Playlist name"
                  maxLength={40}
                />
                <span className="playlist-count" title="Clips in playlist">
                  {playlist.clips.length}
                </span>
                <button
                  type="button"
                  className="icon-button icon-button-xs"
                  title="Duplicate playlist"
                  aria-label="Duplicate playlist"
                  onClick={() => duplicatePlaylist(track.id, playlist.id)}
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  className="icon-button icon-button-xs danger-hover"
                  title="Delete playlist"
                  aria-label="Delete playlist"
                  onClick={() => deletePlaylist(track.id, playlist.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })}
        </div>
      </Section>

      <div className="track-actions-row">
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => duplicateTrack(track.id)}
        >
          <Copy size={13} />
          Duplicate track
        </button>
        <button
          type="button"
          className="btn btn-danger btn-xs"
          onClick={() => deleteTrack(track.id)}
        >
          <Trash2 size={13} />
          Delete track
        </button>
      </div>
    </>
  );
}

function ProjectPanel() {
  const project = useStudioStore((state) => state.project);
  const updateBpm = useStudioStore((state) => state.updateBpm);
  const updateTimeSignature = useStudioStore((state) => state.updateTimeSignature);
  const updateKey = useStudioStore((state) => state.updateKey);
  const toggleLimiter = useStudioStore((state) => state.toggleLimiter);

  if (!project) return null;
  const clipCount = project.tracks.reduce(
    (sum, track) =>
      sum +
      (track.playlists.find((playlist) => playlist.id === track.activePlaylistId) ??
        track.playlists[0]).clips.length,
    0,
  );
  const arrangementEnd = getArrangementEnd(project);

  return (
    <>
      <Section title="Session">
        <div className="panel-form-grid">
          <label className="field">
            <span>Tempo</span>
            <EditableNumber
              value={project.bpm}
              onCommit={updateBpm}
              min={30}
              max={300}
              decimals={1}
              ariaLabel="Session tempo"
              suffix="BPM"
            />
          </label>
          <label className="field">
            <span>Time signature</span>
            <span className="timesig-fields">
              <select
                value={project.timeSigNum}
                aria-label="Time signature numerator"
                onChange={(event) =>
                  updateTimeSignature(Number(event.currentTarget.value), project.timeSigDen)
                }
              >
                {[2, 3, 4, 5, 6, 7].map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
              <em>/</em>
              <select
                value={project.timeSigDen}
                aria-label="Time signature denominator"
                onChange={(event) =>
                  updateTimeSignature(project.timeSigNum, Number(event.currentTarget.value))
                }
              >
                {[2, 4, 8, 16].map((den) => (
                  <option key={den} value={den}>
                    {den}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="field field-wide">
            <span>Key</span>
            <EditableText
              value={project.key}
              onCommit={updateKey}
              className="panel-text-input"
              ariaLabel="Session key"
              maxLength={24}
            />
          </label>
        </div>

        <div className="master-row">
          <button
            type="button"
            className={`fx-toggle ${project.master.limiter ? 'on' : ''}`}
            aria-pressed={project.master.limiter}
            onClick={toggleLimiter}
          >
            LIM
          </button>
          <div className="fx-meta">
            <strong>Master limiter</strong>
            <span>
              {project.master.limiter
                ? 'Ceiling −1 dB · catching peaks'
                : 'Bypassed · watch the master meter'}
            </span>
          </div>
        </div>

        <div className="session-stats">
          <div>
            <span>Tracks</span>
            <strong>{project.tracks.length}</strong>
          </div>
          <div>
            <span>Clips</span>
            <strong>{clipCount}</strong>
          </div>
          <div>
            <span>Markers</span>
            <strong>{project.markers.length}</strong>
          </div>
          <div>
            <span>Length</span>
            <strong>{formatTime(arrangementEnd)}</strong>
          </div>
        </div>
        <p className="section-hint">
          Audio is stored locally in this browser. Press ⌘/Ctrl + S or wait for autosave;
          Export WAV renders the full mix offline.
        </p>
      </Section>
    </>
  );
}

function InspectorPanel() {
  const project = useStudioStore((state) => state.project);
  const selectedClip = useStudioStore((state) => state.selectedClip);
  const selectedTrackId = useStudioStore((state) => state.selectedTrackId);
  if (!project) return null;
  const found = findClip(project, selectedClip);
  const track =
    found?.track ??
    project.tracks.find((item) => item.id === selectedTrackId) ??
    null;
  const target = selectedClip;

  return (
    <div className="inspector">
      {found && target ? (
        <ClipPanel track={found.track} clip={found.clip} target={target} />
      ) : null}
      {track ? <TrackPanel track={track} /> : null}
      <ProjectPanel />
    </div>
  );
}

function MarkersPanel() {
  const project = useStudioStore((state) => state.project);
  const addMarkerAtPlayhead = useStudioStore((state) => state.addMarkerAtPlayhead);
  const renameMarker = useStudioStore((state) => state.renameMarker);
  const deleteMarker = useStudioStore((state) => state.deleteMarker);
  const setPlayhead = useStudioStore((state) => state.setPlayhead);
  if (!project) return null;
  const markers = [...project.markers].sort((a, b) => a.time - b.time);

  return (
    <div className="markers-panel">
      <div className="markers-panel-head">
        <div>
          <h3>Memory locations</h3>
          <p>Jump to sections, leave notes for collaborators, and recall the hook in one click.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-xs"
          title="Add marker at playhead (Shift + M)"
          onClick={addMarkerAtPlayhead}
        >
          <Plus size={13} />
          Marker
        </button>
      </div>

      {markers.length === 0 ? (
        <div className="empty-note">
          <MapPin size={18} />
          <strong>No markers yet</strong>
          <span>Move the playhead and press Shift + M to drop a marker.</span>
        </div>
      ) : (
        <div className="marker-list">
          {markers.map((marker, index) => (
            <div className="marker-row" key={marker.id}>
              <span
                className="marker-row-dot"
                style={{ background: marker.color }}
                aria-hidden="true"
              />
              <span className="marker-row-index">{String(index + 1).padStart(2, '0')}</span>
              <div className="marker-row-main">
                <EditableText
                  value={marker.name}
                  onCommit={(name) => renameMarker(marker.id, name)}
                  className="marker-name-input"
                  ariaLabel="Marker name"
                  maxLength={48}
                />
                <span className="marker-time">
                  {formatBarsBeats(project, marker.time)} · {formatTime(marker.time)}
                </span>
              </div>
              <button
                type="button"
                className="icon-button icon-button-xs"
                title="Jump to marker"
                aria-label={`Jump to ${marker.name}`}
                onClick={() => setPlayhead(marker.time)}
              >
                <Play size={13} />
              </button>
              <button
                type="button"
                className="icon-button icon-button-xs danger-hover"
                title="Delete marker"
                aria-label={`Delete ${marker.name}`}
                onClick={() => deleteMarker(marker.id)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ShortcutsPanel() {
  return (
    <div className="shortcuts-panel">
      <div className="shortcuts-intro">
        <h3>Keyboard shortcuts</h3>
        <p>
          Shortcuts pause while typing in a field. After dragging a fader, press Escape or
          click the timeline to return focus to the session.
        </p>
      </div>
      {SHORTCUT_GROUPS.map((group) => (
        <section className="shortcut-group" key={group.title}>
          <h4>{group.title}</h4>
          <ul>
            {group.items.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                <span className="key-combo">
                  {item.keys.map((key, index) => (
                    <kbd key={`${key}-${index}`}>{key}</kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function RightSidebar() {
  const rightTab = useStudioStore((state) => state.rightTab);
  const openRightTab = useStudioStore((state) => state.openRightTab);
  const closeRight = useStudioStore((state) => state.closeRight);

  return (
    <aside className="right-sidebar" aria-label="Session sidebar">
      <div className="sidebar-tabs" role="tablist" aria-label="Sidebar panels">
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'inspector'}
          className={`sidebar-tab ${rightTab === 'inspector' ? 'active' : ''}`}
          onClick={() => openRightTab('inspector')}
        >
          <SlidersHorizontal size={14} />
          Inspector
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'markers'}
          className={`sidebar-tab ${rightTab === 'markers' ? 'active' : ''}`}
          onClick={() => openRightTab('markers')}
        >
          <MapPin size={14} />
          Markers
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'shortcuts'}
          className={`sidebar-tab ${rightTab === 'shortcuts' ? 'active' : ''}`}
          onClick={() => openRightTab('shortcuts')}
        >
          <Keyboard size={14} />
          Shortcuts
        </button>
        <button
          type="button"
          className="icon-button icon-button-sm sidebar-close"
          title="Close sidebar"
          aria-label="Close sidebar"
          onClick={closeRight}
        >
          <X size={16} />
        </button>
      </div>
      <div className="sidebar-body">
        {rightTab === 'inspector' ? <InspectorPanel /> : null}
        {rightTab === 'markers' ? <MarkersPanel /> : null}
        {rightTab === 'shortcuts' ? <ShortcutsPanel /> : null}
      </div>
    </aside>
  );
}
