import type {
  Clip,
  CycleRegion,
  MeterLevel,
  Project,
  Track,
} from '../types';
import {
  clamp,
  dbToGain,
  getActivePlaylist,
  getArrangementEnd,
  getAutomationValueAt,
  getBeatSeconds,
} from '../lib/project';
import { scheduleClipEnvelope } from './envelope';

interface MasterChain {
  input: GainNode;
  limiter: DynamicsCompressorNode;
  gain: GainNode;
  analyser: AnalyserNode;
}

interface BusChain {
  gain: GainNode;
  analyser: AnalyserNode;
}

interface TrackChain {
  autoGain: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  fader: GainNode;
  panner: StereoPannerNode;
  analyser: AnalyserNode;
  nodes: AudioNode[];
}

const METER_FFT_SIZE = 512;
const LOOKAHEAD_SECONDS = 1.5;
const LOOKAHEAD_INTERVAL_MS = 200;

function buildStructureKey(project: Project): string {
  return JSON.stringify({
    cycle: project.cycle,
    limiter: project.master.limiter,
    bpm: project.bpm,
    timeSigNum: project.timeSigNum,
    timeSigDen: project.timeSigDen,
    buses: project.buses.map((bus) => bus.id),
    tracks: project.tracks.map((track) => ({
      id: track.id,
      output: track.output,
      active: track.activePlaylistId,
      clips: getActivePlaylist(track).clips.map((clip) => [
        clip.id,
        clip.assetId,
        clip.start,
        clip.duration,
        clip.offset,
        clip.gainDb,
        clip.fadeIn,
        clip.fadeOut,
      ]),
      automation: track.automation.map((point) => [point.id, point.time, point.gainDb]),
    })),
  });
}

/**
 * The audio engine owns the Web Audio graph, transport clock, scheduling,
 * recording graph state, and live meters. It is framework-agnostic.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private project: Project | null = null;

  private master: MasterChain | null = null;
  private buses = new Map<string, BusChain>();
  private tracks = new Map<string, TrackChain>();
  private structureKey = '';

  private activeSources = new Set<AudioBufferSourceNode>();
  private clickOscillators = new Set<OscillatorNode>();
  private loopTimer: number | null = null;
  private meterBuffer = new Float32Array(METER_FFT_SIZE);

  playing = false;
  metronome = false;

  private pausedPosition = 0;
  private playStartCtx = 0;
  private playStartPos = 0;
  private cycle: CycleRegion | null = null;
  private nextLoopCtxStart = 0;
  private endPosition = 0;

  getContext(): AudioContext {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) throw new Error('Web Audio is not supported in this browser.');
      this.ctx = new Ctor({ latencyHint: 'interactive' });
    }
    return this.ctx;
  }

  async ensureRunning(): Promise<AudioContext> {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 44100;
  }

  get end(): number {
    return this.endPosition;
  }

  registerBuffer(assetId: string, buffer: AudioBuffer): void {
    this.buffers.set(assetId, buffer);
  }

  hasBuffer(assetId: string): boolean {
    return this.buffers.has(assetId);
  }

  getBuffer(assetId: string): AudioBuffer | undefined {
    return this.buffers.get(assetId);
  }

  async loadProject(
    project: Project,
    buffers: Map<string, AudioBuffer>,
  ): Promise<void> {
    this.playing = false;
    this.clearLoopTimer();
    this.stopAllSources();
    this.teardownGraph();
    this.buffers = buffers;
    this.project = project;
    this.pausedPosition = 0;
    this.cycle = null;
    this.endPosition = getArrangementEnd(project);
    this.structureKey = buildStructureKey(project);
    this.getContext();
    this.rebuildGraph(project);
    this.applyMix(project);
    if (project.cycle.enabled && project.cycle.end > project.cycle.start) {
      this.pausedPosition = 0;
    }
  }

  /** Called on every project document update. Mix-only changes stay live; structural changes reschedule. */
  updateProject(project: Project): void {
    if (!this.project || this.project.id !== project.id) {
      this.project = project;
      return;
    }
    const newKey = buildStructureKey(project);
    if (newKey === this.structureKey) {
      this.project = project;
      this.endPosition = getArrangementEnd(project);
      this.applyMix(project);
      return;
    }
    if (this.playing) {
      const position = this.getPosition();
      this.project = project;
      this.startPlayback(position);
    } else {
      this.project = project;
      this.structureKey = newKey;
      this.endPosition = getArrangementEnd(project);
      this.rebuildGraph(project);
      this.applyMix(project);
    }
  }

  setMetronome(enabled: boolean): void {
    if (this.metronome === enabled) return;
    this.metronome = enabled;
    if (this.playing && this.project) {
      const position = this.getPosition();
      this.startPlayback(position);
    }
  }

  async play(project: Project, fromPosition: number): Promise<void> {
    this.project = project;
    await this.ensureRunning();
    this.startPlayback(fromPosition);
  }

  private startPlayback(fromPosition: number): void {
    const ctx = this.getContext();
    const project = this.project;
    if (!project) return;

    this.clearLoopTimer();
    this.stopAllSources();
    this.endPosition = getArrangementEnd(project);
    this.structureKey = buildStructureKey(project);
    this.rebuildGraph(project);
    this.applyMix(project);

    let startPos = Math.max(0, fromPosition);
    const cycle = project.cycle;
    const validCycle = cycle.enabled && cycle.end - cycle.start > 0.05;
    if (validCycle) {
      if (startPos >= cycle.end - 0.02) startPos = cycle.start;
      this.cycle = { ...cycle };
    } else {
      this.cycle = null;
    }

    this.playing = true;
    this.playStartPos = startPos;
    this.pausedPosition = startPos;
    // A small lead-in keeps the first scheduled buffers from starting in the past.
    this.playStartCtx = ctx.currentTime + 0.04;

    if (this.cycle) {
      const firstEnd = this.cycle.end;
      this.scheduleWindow(project, startPos, firstEnd, this.playStartCtx);
      this.nextLoopCtxStart = this.playStartCtx + Math.max(0.01, firstEnd - startPos);
      this.scheduleLoopsAhead();
      this.loopTimer = window.setInterval(
        () => this.scheduleLoopsAhead(),
        LOOKAHEAD_INTERVAL_MS,
      );
    } else {
      const scheduleEnd = Math.max(this.endPosition, startPos) + 1;
      this.scheduleWindow(project, startPos, scheduleEnd, this.playStartCtx);
    }
  }

  private scheduleLoopsAhead(): void {
    if (!this.playing || !this.cycle || !this.project || !this.ctx) return;
    const loopLength = this.cycle.end - this.cycle.start;
    if (loopLength <= 0.05) return;
    let guard = 0;
    while (
      this.nextLoopCtxStart < this.ctx.currentTime + LOOKAHEAD_SECONDS &&
      guard < 16
    ) {
      this.scheduleWindow(
        this.project,
        this.cycle.start,
        this.cycle.end,
        this.nextLoopCtxStart,
      );
      this.nextLoopCtxStart += loopLength;
      guard += 1;
    }
  }

  private scheduleWindow(
    project: Project,
    windowStart: number,
    windowEnd: number,
    ctxStart: number,
  ): void {
    if (windowEnd <= windowStart) return;

    for (const track of project.tracks) {
      const chain = this.tracks.get(track.id);
      if (!chain) continue;
      this.scheduleAutomation(project, track, chain, windowStart, windowEnd, ctxStart);
    }

    for (const track of project.tracks) {
      const chain = this.tracks.get(track.id);
      if (!chain) continue;
      const playlist = getActivePlaylist(track);
      if (!playlist) continue;
      for (const clip of playlist.clips) {
        this.scheduleClip(clip, chain, windowStart, windowEnd, ctxStart);
      }
    }

    if (this.metronome) {
      this.scheduleMetronome(project, windowStart, windowEnd, ctxStart);
    }
  }

  private scheduleClip(
    clip: Clip,
    chain: TrackChain,
    windowStart: number,
    windowEnd: number,
    ctxStart: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const buffer = this.buffers.get(clip.assetId);
    if (!buffer) return;

    const clipStart = clip.start;
    const clipEnd = clip.start + clip.duration;
    const from = Math.max(windowStart, clipStart);
    const to = Math.min(windowEnd, clipEnd);
    const timelinePlayDuration = to - from;
    if (timelinePlayDuration <= 0.005) return;

    const sourceOffset = clip.offset + (from - clipStart);
    if (sourceOffset >= buffer.duration - 0.005) return;
    const playDuration = Math.min(
      timelinePlayDuration,
      buffer.duration - sourceOffset,
    );
    if (playDuration <= 0.005) return;

    const when = ctxStart + (from - windowStart);
    if (when + playDuration <= ctx.currentTime - 0.05) return;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const clipGain = ctx.createGain();
    source.connect(clipGain);
    clipGain.connect(chain.autoGain);
    scheduleClipEnvelope(
      clipGain.gain,
      clip,
      Math.max(when, ctx.currentTime),
      from,
      from + playDuration,
    );

    source.onended = () => {
      this.activeSources.delete(source);
      try {
        source.disconnect();
        clipGain.disconnect();
      } catch {
        // Already disconnected.
      }
    };
    this.activeSources.add(source);
    try {
      source.start(Math.max(when, ctx.currentTime), sourceOffset, playDuration);
    } catch {
      this.activeSources.delete(source);
    }
  }

  private scheduleAutomation(
    project: Project,
    track: Track,
    chain: TrackChain,
    windowStart: number,
    windowEnd: number,
    ctxStart: number,
  ): void {
    const param = chain.autoGain.gain;
    const points = track.automation;
    if (points.length === 0) {
      param.setValueAtTime(1, ctxStart);
      return;
    }
    const sorted = [...points].sort((a, b) => a.time - b.time);
    param.setValueAtTime(dbToGain(getAutomationValueAt(sorted, windowStart)), ctxStart);
    for (const point of sorted) {
      if (point.time > windowStart + 0.0005 && point.time < windowEnd - 0.0005) {
        param.linearRampToValueAtTime(
          dbToGain(point.gainDb),
          ctxStart + (point.time - windowStart),
        );
      }
    }
    void project;
  }

  private scheduleMetronome(
    project: Project,
    windowStart: number,
    windowEnd: number,
    ctxStart: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const beatSec = getBeatSeconds(project);
    const firstBeat = Math.ceil((windowStart - 0.0001) / beatSec);
    const lastBeat = Math.floor((windowEnd + 0.0001) / beatSec);
    for (let beat = firstBeat; beat <= lastBeat; beat += 1) {
      const beatTime = beat * beatSec;
      if (beatTime < windowStart - 0.0005 || beatTime >= windowEnd - 0.0005) continue;
      const when = ctxStart + Math.max(0, beatTime - windowStart);
      const accent = beat % project.timeSigNum === 0;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = accent ? 1500 : 950;
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.34 : 0.2, when + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + (accent ? 0.055 : 0.04));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        this.clickOscillators.delete(osc);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Already disconnected.
        }
      };
      this.clickOscillators.add(osc);
      try {
        osc.start(Math.max(when, ctx.currentTime));
        osc.stop(Math.max(when, ctx.currentTime) + 0.07);
      } catch {
        this.clickOscillators.delete(osc);
      }
    }
  }

  private rebuildGraph(project: Project): void {
    this.teardownGraph();
    const ctx = this.ctx;
    if (!ctx) return;

    const input = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    const gain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = METER_FFT_SIZE;

    if (project.master.limiter) {
      input.connect(limiter);
      limiter.connect(gain);
    } else {
      input.connect(gain);
    }
    gain.connect(analyser);
    analyser.connect(ctx.destination);
    this.master = { input, limiter, gain, analyser };

    for (const bus of project.buses) {
      const busGain = ctx.createGain();
      const busAnalyser = ctx.createAnalyser();
      busAnalyser.fftSize = METER_FFT_SIZE;
      busGain.connect(busAnalyser);
      busAnalyser.connect(input);
      this.buses.set(bus.id, { gain: busGain, analyser: busAnalyser });
    }

    for (const track of project.tracks) {
      const autoGain = ctx.createGain();
      const eqLow = ctx.createBiquadFilter();
      eqLow.type = 'lowshelf';
      eqLow.frequency.value = 140;
      const eqMid = ctx.createBiquadFilter();
      eqMid.type = 'peaking';
      eqMid.frequency.value = 1000;
      eqMid.Q.value = 1;
      const eqHigh = ctx.createBiquadFilter();
      eqHigh.type = 'highshelf';
      eqHigh.frequency.value = 7000;
      const comp = ctx.createDynamicsCompressor();
      const fader = ctx.createGain();
      const panner = ctx.createStereoPanner();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = METER_FFT_SIZE;

      autoGain.connect(eqLow);
      eqLow.connect(eqMid);
      eqMid.connect(eqHigh);
      eqHigh.connect(comp);
      comp.connect(fader);
      fader.connect(panner);
      panner.connect(analyser);

      const outputNode =
        track.output !== 'master' && this.buses.has(track.output)
          ? this.buses.get(track.output)!.gain
          : input;
      analyser.connect(outputNode);

      this.tracks.set(track.id, {
        autoGain,
        eqLow,
        eqMid,
        eqHigh,
        comp,
        fader,
        panner,
        analyser,
        nodes: [autoGain, eqLow, eqMid, eqHigh, comp, fader, panner, analyser],
      });
    }
  }

  private teardownGraph(): void {
    for (const chain of this.tracks.values()) {
      for (const node of chain.nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore already-disconnected nodes.
        }
      }
    }
    this.tracks.clear();

    for (const bus of this.buses.values()) {
      try {
        bus.gain.disconnect();
        bus.analyser.disconnect();
      } catch {
        // Ignore.
      }
    }
    this.buses.clear();

    if (this.master) {
      try {
        this.master.input.disconnect();
        this.master.limiter.disconnect();
        this.master.gain.disconnect();
        this.master.analyser.disconnect();
      } catch {
        // Ignore.
      }
      this.master = null;
    }
  }

  private applyMix(project: Project): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const smooth = 0.012;

    this.master.gain.gain.setTargetAtTime(dbToGain(project.master.gainDb), now, smooth);

    for (const [id, chain] of this.buses) {
      const bus = project.buses.find((b) => b.id === id);
      chain.gain.gain.setTargetAtTime(
        bus ? dbToGain(bus.gainDb) : 0,
        now,
        smooth,
      );
    }

    const anySolo = project.tracks.some((track) => track.soloed);
    for (const track of project.tracks) {
      const chain = this.tracks.get(track.id);
      if (!chain) continue;
      const audible = !track.muted && (!anySolo || track.soloed);
      chain.fader.gain.setTargetAtTime(
        audible ? dbToGain(track.gainDb) : 0,
        now,
        smooth,
      );
      chain.panner.pan.setTargetAtTime(clamp(track.pan, -1, 1), now, smooth);

      const fx = track.effects;
      chain.eqLow.gain.setTargetAtTime(fx.eqEnabled ? fx.eqLowDb : 0, now, smooth);
      chain.eqMid.gain.setTargetAtTime(fx.eqEnabled ? fx.eqMidDb : 0, now, smooth);
      chain.eqHigh.gain.setTargetAtTime(fx.eqEnabled ? fx.eqHighDb : 0, now, smooth);

      if (fx.compEnabled) {
        chain.comp.threshold.setTargetAtTime(fx.compThresholdDb, now, smooth);
        chain.comp.ratio.setTargetAtTime(clamp(fx.compRatio, 1, 20), now, smooth);
        chain.comp.knee.setTargetAtTime(6, now, smooth);
        chain.comp.attack.setTargetAtTime(0.006, now, smooth);
        chain.comp.release.setTargetAtTime(0.14, now, smooth);
      } else {
        chain.comp.threshold.setTargetAtTime(0, now, smooth);
        chain.comp.ratio.setTargetAtTime(1, now, smooth);
        chain.comp.knee.setTargetAtTime(0, now, smooth);
        chain.comp.attack.setTargetAtTime(0.003, now, smooth);
        chain.comp.release.setTargetAtTime(0.05, now, smooth);
      }
    }
  }

  getPosition(): number {
    if (!this.playing || !this.ctx) return this.pausedPosition;
    const elapsed = Math.max(0, this.ctx.currentTime - this.playStartCtx);
    if (!this.cycle) {
      return this.playStartPos + elapsed;
    }
    const firstDuration = Math.max(0, this.cycle.end - this.playStartPos);
    if (elapsed < firstDuration) {
      return this.playStartPos + elapsed;
    }
    const loopLength = this.cycle.end - this.cycle.start;
    if (loopLength <= 0) return this.cycle.start;
    const loopElapsed = (elapsed - firstDuration) % loopLength;
    return this.cycle.start + loopElapsed;
  }

  pause(): number {
    if (!this.playing) return this.pausedPosition;
    const position = this.getPosition();
    this.pausedPosition = position;
    this.playing = false;
    this.cycle = null;
    this.clearLoopTimer();
    this.stopAllSources();
    return position;
  }

  seek(position: number): void {
    const clamped = Math.max(0, position);
    if (this.playing && this.project) {
      this.startPlayback(clamped);
    } else {
      this.pausedPosition = clamped;
    }
  }

  private clearLoopTimer(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private stopAllSources(): void {
    for (const source of this.activeSources) {
      source.onended = null;
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Already stopped.
      }
    }
    this.activeSources.clear();

    for (const osc of this.clickOscillators) {
      osc.onended = null;
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped.
      }
    }
    this.clickOscillators.clear();
  }

  getLevel(id: string): MeterLevel {
    if (!this.playing || !this.ctx) return { peak: 0, rms: 0 };
    let analyser: AnalyserNode | null = null;
    if (id === 'master') {
      analyser = this.master?.analyser ?? null;
    } else {
      analyser =
        this.tracks.get(id)?.analyser ?? this.buses.get(id)?.analyser ?? null;
    }
    if (!analyser) return { peak: 0, rms: 0 };
    if (this.meterBuffer.length !== analyser.fftSize) {
      this.meterBuffer = new Float32Array(analyser.fftSize);
    }
    analyser.getFloatTimeDomainData(this.meterBuffer);
    let peak = 0;
    let sumSquares = 0;
    for (let i = 0; i < this.meterBuffer.length; i += 1) {
      const value = this.meterBuffer[i];
      const abs = Math.abs(value);
      if (abs > peak) peak = abs;
      sumSquares += value * value;
    }
    return {
      peak,
      rms: Math.sqrt(sumSquares / this.meterBuffer.length),
    };
  }

  dispose(): void {
    this.pause();
    this.clearLoopTimer();
    this.teardownGraph();
  }
}

export const audioEngine = new AudioEngine();
