import { SlidersHorizontal, X } from 'lucide-react';
import { formatDb } from '../lib/project';
import { useStudioStore } from '../store/useStudioStore';
import type { Bus, Track } from '../types';
import { LiveSlider, Meter } from './common';

function formatPan(pan: number): string {
  if (Math.abs(pan) < 0.01) return 'C';
  return pan < 0 ? `L${Math.round(-pan * 100)}` : `R${Math.round(pan * 100)}`;
}

function TrackStrip({
  track,
  index,
  selected,
  buses,
}: {
  track: Track;
  index: number;
  selected: boolean;
  buses: Bus[];
}) {
  const selectTrack = useStudioStore((state) => state.selectTrack);
  const setTrackOutput = useStudioStore((state) => state.setTrackOutput);
  const toggleMute = useStudioStore((state) => state.toggleMute);
  const toggleSolo = useStudioStore((state) => state.toggleSolo);
  const toggleArm = useStudioStore((state) => state.toggleArm);
  const toggleTrackEffect = useStudioStore((state) => state.toggleTrackEffect);

  return (
    <div
      className={`strip ${selected ? 'selected' : ''}`}
      style={{ ['--track-color' as string]: track.color }}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('input, select, button')) return;
        selectTrack(track.id);
      }}
    >
      <div className="strip-head">
        <span className="strip-color" aria-hidden="true" />
        <span className="strip-index">{String(index + 1).padStart(2, '0')}</span>
        <span className="strip-name" title={track.name}>
          {track.name}
        </span>
      </div>

      <div className="strip-route">
        <select
          value={track.output}
          aria-label={`${track.name} output routing`}
          title="Output routing"
          onChange={(event) => setTrackOutput(track.id, event.currentTarget.value)}
        >
          <option value="master">Master</option>
          {buses.map((bus) => (
            <option key={bus.id} value={bus.id}>
              {bus.name}
            </option>
          ))}
        </select>
      </div>

      <div className="strip-fader-row">
        <Meter id={track.id} className="meter-strip" />
        <div className="fader-well">
          <LiveSlider
            value={track.gainDb}
            min={-60}
            max={6}
            step={0.1}
            resetTo={0}
            className="fader-vertical"
            ariaLabel={`${track.name} channel fader`}
            title="Channel fader — double-click to reset to 0 dB"
            apply={(draft, value) => {
              const target = draft.tracks.find((item) => item.id === track.id);
              if (target) target.gainDb = value;
            }}
          />
        </div>
        <div className="strip-fader-meta">
          <span className="strip-db">{formatDb(track.gainDb)}</span>
          <span className="strip-pan-readout" title="Pan">
            {formatPan(track.pan)}
          </span>
        </div>
      </div>

      <div className="strip-pan-row">
        <LiveSlider
          value={track.pan}
          min={-1}
          max={1}
          step={0.01}
          resetTo={0}
          className="strip-pan-slider"
          ariaLabel={`${track.name} channel pan`}
          title="Pan — double-click to center"
          apply={(draft, value) => {
            const target = draft.tracks.find((item) => item.id === track.id);
            if (target) target.pan = value;
          }}
        />
      </div>

      <div className="strip-buttons">
        <button
          type="button"
          className={`strip-btn mute ${track.muted ? 'on' : ''}`}
          title="Mute"
          aria-label={`Mute ${track.name}`}
          aria-pressed={track.muted}
          onClick={() => toggleMute(track.id)}
        >
          M
        </button>
        <button
          type="button"
          className={`strip-btn solo ${track.soloed ? 'on' : ''}`}
          title="Solo"
          aria-label={`Solo ${track.name}`}
          aria-pressed={track.soloed}
          onClick={() => toggleSolo(track.id)}
        >
          S
        </button>
        <button
          type="button"
          className={`strip-btn arm ${track.armed ? 'on' : ''}`}
          title="Record arm"
          aria-label={`Arm ${track.name} for recording`}
          aria-pressed={track.armed}
          onClick={() => toggleArm(track.id)}
        >
          R
        </button>
      </div>

      <div className="strip-fx-row">
        <button
          type="button"
          className={`strip-fx ${track.effects.eqEnabled ? 'on' : ''}`}
          aria-pressed={track.effects.eqEnabled}
          title="Toggle 3-band EQ"
          onClick={() => toggleTrackEffect(track.id, 'eqEnabled')}
        >
          EQ
        </button>
        <button
          type="button"
          className={`strip-fx ${track.effects.compEnabled ? 'on' : ''}`}
          aria-pressed={track.effects.compEnabled}
          title="Toggle compressor"
          onClick={() => toggleTrackEffect(track.id, 'compEnabled')}
        >
          CMP
        </button>
      </div>
    </div>
  );
}

function BusStrip({
  bus,
  routedCount,
}: {
  bus: Bus;
  routedCount: number;
}) {
  return (
    <div
      className={`strip strip-bus ${routedCount === 0 ? 'is-idle' : ''}`}
      style={{ ['--track-color' as string]: 'var(--accent-2)' }}
    >
      <div className="strip-head">
        <span className="strip-color" aria-hidden="true" />
        <span className="strip-kind">BUS</span>
        <span className="strip-name" title={bus.name}>
          {bus.name}
        </span>
      </div>
      <div className="strip-route strip-route-static">
        <span>→ Master</span>
      </div>
      <div className="strip-fader-row">
        <Meter id={bus.id} className="meter-strip" />
        <div className="fader-well">
          <LiveSlider
            value={bus.gainDb}
            min={-60}
            max={6}
            step={0.1}
            resetTo={0}
            className="fader-vertical"
            ariaLabel={`${bus.name} submix fader`}
            title="Submix fader — double-click to reset to 0 dB"
            apply={(draft, value) => {
              const target = draft.buses.find((item) => item.id === bus.id);
              if (target) target.gainDb = value;
            }}
          />
        </div>
        <div className="strip-fader-meta">
          <span className="strip-db">{formatDb(bus.gainDb)}</span>
          <span className="strip-pan-readout">SUB</span>
        </div>
      </div>
      <div className="strip-bus-note">
        {routedCount === 0
          ? 'No tracks routed · route a track here from its Output menu'
          : `${routedCount} track${routedCount === 1 ? '' : 's'} routed`}
      </div>
      <div className="strip-fx-row">
        <span className="strip-footnote">post-fader submix</span>
      </div>
    </div>
  );
}

function MasterStrip() {
  const project = useStudioStore((state) => state.project);
  const toggleLimiter = useStudioStore((state) => state.toggleLimiter);
  if (!project) return null;
  return (
    <div
      className="strip strip-master"
      style={{ ['--track-color' as string]: 'var(--accent)' }}
    >
      <div className="strip-head">
        <span className="strip-color" aria-hidden="true" />
        <span className="strip-kind">OUT</span>
        <span className="strip-name">Master</span>
      </div>
      <div className="strip-route strip-route-static">
        <span>→ Output 1–2</span>
      </div>
      <div className="strip-fader-row">
        <Meter id="master" className="meter-strip meter-master" />
        <div className="fader-well">
          <LiveSlider
            value={project.master.gainDb}
            min={-60}
            max={6}
            step={0.1}
            resetTo={0}
            className="fader-vertical"
            ariaLabel="Master channel fader"
            title="Master fader — double-click to reset to 0 dB"
            apply={(draft, value) => {
              draft.master.gainDb = value;
            }}
          />
        </div>
        <div className="strip-fader-meta">
          <span className="strip-db">{formatDb(project.master.gainDb)}</span>
          <span className="strip-pan-readout">MAIN</span>
        </div>
      </div>
      <button
        type="button"
        className={`strip-limiter ${project.master.limiter ? 'on' : ''}`}
        aria-pressed={project.master.limiter}
        title="Toggle master limiter (−1 dB ceiling)"
        onClick={toggleLimiter}
      >
        Limiter {project.master.limiter ? 'ON' : 'OFF'}
      </button>
      <div className="strip-fx-row">
        <span className="strip-footnote">included in WAV bounce</span>
      </div>
    </div>
  );
}

export function MixerPanel() {
  const project = useStudioStore((state) => state.project);
  const selectedTrackId = useStudioStore((state) => state.selectedTrackId);
  const toggleMixer = useStudioStore((state) => state.toggleMixer);
  if (!project) return null;

  return (
    <section className="mixer-panel" aria-label="Mixer">
      <div className="mixer-topline">
        <div className="mixer-title">
          <SlidersHorizontal size={14} />
          <strong>Mixer</strong>
          <span>Inserts → Pan → Buses → Master</span>
        </div>
        <div className="mixer-legend">
          <span>
            <i className="legend-dot eq" /> EQ
          </span>
          <span>
            <i className="legend-dot comp" /> Compressor
          </span>
          <span>Double-click a fader to reset</span>
        </div>
        <button
          type="button"
          className="icon-button icon-button-sm"
          title="Hide mixer"
          aria-label="Hide mixer"
          onClick={toggleMixer}
        >
          <X size={15} />
        </button>
      </div>
      <div className="mixer-strips">
        {project.tracks.map((track, index) => (
          <TrackStrip
            key={track.id}
            track={track}
            index={index}
            selected={selectedTrackId === track.id}
            buses={project.buses}
          />
        ))}
        {project.buses.map((bus) => (
          <BusStrip
            key={bus.id}
            bus={bus}
            routedCount={project.tracks.filter((track) => track.output === bus.id).length}
          />
        ))}
        <MasterStrip />
      </div>
    </section>
  );
}
