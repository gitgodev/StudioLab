import type {
  Clip,
  CycleRegion,
  MeterLevel,
  Project,
  ReturnTrack,
  Track,
} from '../types';
import {
  clamp,
  dbToGain,
  getActivePlaylist,
  getArrangementEnd,
  getAutomationValueAt,
} from '../lib/project';
import { getBeatEvents } from '../lib/tempo';
import { scheduleClipEnvelope } from './envelope';
import { createReturnEffect, type ReturnEffectChain } from './returns';
import {
  scheduleInstrumentNote,
  startLiveInstrumentNote,
  type LiveNoteHandle,
} from './synth';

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

interface ReturnChain {
  input: GainNode;
  effect: ReturnEffectChain;
  fader: GainNode;
  analyser: AnalyserNode;
  nodes: AudioNode[];
}

interface TrackChain {
  autoGain: GainNode;
  vcaGain: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  fader: GainNode;
  panner: StereoPannerNode;
  analyser: AnalyserNode;
  sends: Map<string, GainNode>;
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
    tempoEvents: (project.tempoEvents ?? []).map((event) => [event.id, event.time, event.bpm]),
    buses: project.buses.map((bus) => bus.id),
    returns: project.returns.map((ret) => [ret.id, ret.effect]),
    tracks: project.tracks.map((track) => ({
      id: track.id,
      type: track.type,
      output: track.output,
      active: track.activePlaylistId,
      instrument: track.instrument
        ? [
            track.instrument.type,
            track.instrument.gainDb,
            track.instrument.attack,
            track.instrument.release,
            track.instrument.cutoff,
          ]
        : null,
      clips: getActivePlaylist(track).clips.map((clip) =>
        clip.kind === 'midi'
          ? [
              clip.id,
              'midi',
              clip.start,
              clip.duration,
              clip.gainDb,
              (clip.notes ?? []).map((note) => [
                note.id,
                note.pitch,
                note.velocity,
                note.start,
                note.duration,
              ]),
            ]
          : [
              clip.id,
              'audio',
              clip.assetId,
              clip.start,
              clip.duration,
              clip.offset,
              clip.gainDb,
              clip.fadeIn,
              clip.fadeOut,
            ],
      ),
      automation: track.automation.map((point) => [point.id, point.time, point.gainDb]),
      sends: track.sends.map((send) => [send.id, send.returnId, send.preFader]),
    })),
  });
}

/**
 * The audio engine owns the Web Audio graph, transport clock, scheduling,
 * optional built-in synth instruments, aux returns, VCA gain offsets, and live meters.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private project: Project | null = null;

  private master: MasterChain | null = null;
  private buses = new Map<string, BusChain>();
  private returns = new Map<string, ReturnChain>();
  private tracks = new Map<string, TrackChain>();
  private structureKey = '';

  private activeSources = new Set<AudioScheduledSourceNode>();
  private liveVoices = new Map<string, LiveNoteHandle>();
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
      this.scheduleAutomation(track, chain, windowStart, windowEnd, ctxStart);
    }

    for (const track of project.tracks) {
      const chain = this.tracks.get(track.id);
      if (!chain) continue;
      const playlist = getActivePlaylist(track);
      if (!playlist) continue;
      for (const clip of playlist.clips) {
        if (clip.kind === 'midi') {
          this.scheduleMidiClip(clip, track, chain, windowStart, windowEnd, ctxStart);
        } else {
          this.scheduleAudioClip(clip, chain, windowStart, windowEnd, ctxStart);
        }
      }
    }

    if (this.metronome) {
      this.scheduleMetronome(project, windowStart, windowEnd, ctxStart);
    }
  }

  private trackSource(source: AudioScheduledSourceNode): void {
    this.activeSources.add(source);
    source.addEventListener(
      'ended',
      () => {
        this.activeSources.delete(source);
        try {
          source.disconnect();
        } catch {
          // Already disconnected.
        }
      },
      { once: true },
    );
  }

  private scheduleAudioClip(
    clip: Clip,
    chain: TrackChain,
    windowStart: number,
    windowEnd: number,
    ctxStart: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !clip.assetId) return;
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
    this.trackSource(source);
    try {
      source.start(Math.max(when, ctx.currentTime), sourceOffset, playDuration);
    } catch {
      this.activeSources.delete(source);
    }
  }

  private scheduleMidiClip(
    clip: Clip,
    track: Track,
    chain: TrackChain,
    windowStart: number,
    windowEnd: number,
    ctxStart: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const instrument = track.instrument;
    if (!instrument) return;
    const clipGain = dbToGain(clip.gainDb);
    const notes = [...(clip.notes ?? [])].sort((a, b) => a.start - b.start);

    for (const note of notes) {
      const noteStart = clip.start + note.start;
      // Notes are triggered only if their start falls inside this window; a
      // playback start in the middle of a sustained note does not retrigger it,
      // and notes are cut at the window boundary (e.g. the loop end).
      if (noteStart < windowStart - 0.001) continue;
      if (noteStart >= windowEnd) continue;
      const playable = Math.min(note.duration, windowEnd - noteStart);
      if (playable <= 0.03) continue;
      const when = ctxStart + (noteStart - windowStart);
      if (when + playable <= ctx.currentTime - 0.05) continue;
      const sources = scheduleInstrumentNote(
        ctx,
        chain.autoGain,
        instrument,
        note,
        Math.max(when, ctx.currentTime),
        playable,
        clipGain,
      );
      for (const source of sources) this.trackSource(source);
    }
  }

  private scheduleAutomation(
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
  }

  private scheduleMetronome(
    project: Project,
    windowStart: number,
    windowEnd: number,
    ctxStart: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const beats = getBeatEvents(project, windowStart, windowEnd);
    for (const beat of beats) {
      const when = ctxStart + Math.max(0, beat.time - windowStart);
      const accent = beat.accent;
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

    for (const ret of project.returns) {
      const effect = createReturnEffect(ctx, ret.effect, ret.params);
      const fader = ctx.createGain();
      const returnAnalyser = ctx.createAnalyser();
      returnAnalyser.fftSize = METER_FFT_SIZE;
      effect.output.connect(fader);
      fader.connect(returnAnalyser);
      returnAnalyser.connect(input);
      this.returns.set(ret.id, {
        input: effect.input,
        effect,
        fader,
        analyser: returnAnalyser,
        nodes: [...effect.nodes, fader, returnAnalyser],
      });
    }

    for (const track of project.tracks) {
      const autoGain = ctx.createGain();
      const vcaGain = ctx.createGain();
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

      autoGain.connect(vcaGain);
      vcaGain.connect(eqLow);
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

      const chain: TrackChain = {
        autoGain,
        vcaGain,
        eqLow,
        eqMid,
        eqHigh,
        comp,
        fader,
        panner,
        analyser,
        sends: new Map(),
        nodes: [autoGain, vcaGain, eqLow, eqMid, eqHigh, comp, fader, panner, analyser],
      };

      for (const send of track.sends) {
        const returnChain = this.returns.get(send.returnId);
        if (!returnChain) continue;
        const sendGain = ctx.createGain();
        if (send.preFader) comp.connect(sendGain);
        else panner.connect(sendGain);
        sendGain.connect(returnChain.input);
        chain.sends.set(send.id, sendGain);
        chain.nodes.push(sendGain);
      }

      this.tracks.set(track.id, chain);
    }
  }

  private stopLiveVoices(): void {
    for (const voice of this.liveVoices.values()) {
      try {
        voice.stopNow();
      } catch {
        // Already stopped.
      }
    }
    this.liveVoices.clear();
  }

  /** Starts a held note from musical typing / a MIDI controller on an instrument track. */
  liveNoteOn(trackId: string, pitch: number, velocity = 100): boolean {
    const project = this.project;
    const track = project?.tracks.find((item) => item.id === trackId);
    const chain = this.tracks.get(trackId);
    if (!track?.instrument || !chain) return false;
    const ctx = this.getContext();
    void this.ensureRunning().catch(() => undefined);
    const key = `${trackId}:${Math.round(pitch)}`;
    const existing = this.liveVoices.get(key);
    if (existing) {
      existing.release(ctx.currentTime);
      this.liveVoices.delete(key);
    }
    const voice = startLiveInstrumentNote(
      ctx,
      chain.autoGain,
      track.instrument,
      pitch,
      velocity,
      ctx.currentTime + 0.006,
    );
    if (!voice) return false;
    this.liveVoices.set(key, voice);
    return true;
  }

  liveNoteOff(trackId: string, pitch: number): void {
    const key = `${trackId}:${Math.round(pitch)}`;
    const voice = this.liveVoices.get(key);
    if (!voice) return;
    this.liveVoices.delete(key);
    voice.release(this.ctx?.currentTime ?? 0);
  }

  private teardownGraph(): void {
    this.stopLiveVoices();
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

    for (const ret of this.returns.values()) {
      for (const node of ret.nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore.
        }
      }
    }
    this.returns.clear();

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
      chain.gain.gain.setTargetAtTime(bus ? dbToGain(bus.gainDb) : 0, now, smooth);
    }

    for (const [id, chain] of this.returns) {
      const ret = project.returns.find((item) => item.id === id);
      chain.fader.gain.setTargetAtTime(ret ? dbToGain(ret.gainDb) : 0, now, smooth);
      if (ret) chain.effect.update(ret.params);
    }

    const anySolo = project.tracks.some((track) => track.soloed);
    for (const track of project.tracks) {
      const chain = this.tracks.get(track.id);
      if (!chain) continue;
      const audible = !track.muted && (!anySolo || track.soloed);
      const vca = track.vcaGroupId
        ? project.vcas.find((group) => group.id === track.vcaGroupId)
        : undefined;
      chain.vcaGain.gain.setTargetAtTime(vca ? dbToGain(vca.gainDb) : 1, now, smooth);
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

      for (const send of track.sends) {
        const sendNode = chain.sends.get(send.id);
        if (!sendNode) continue;
        const level = dbToGain(send.gainDb) * (audible ? 1 : 0);
        sendNode.gain.setTargetAtTime(level, now, smooth);
      }
    }
  }

  /**
   * While playing with an active cycle region, returns the zero-based loop pass
   * count since playback started plus the position inside the cycle. The first
   * pass may be partial when playback started inside the cycle.
   */
  getCyclePass(): { pass: number; position: number } | null {
    if (!this.playing || !this.ctx || !this.cycle) return null;
    const loopLength = this.cycle.end - this.cycle.start;
    if (loopLength <= 0.05) return null;
    const elapsed = Math.max(0, this.ctx.currentTime - this.playStartCtx);
    const firstDuration = Math.max(0, this.cycle.end - this.playStartPos);
    if (elapsed < firstDuration) {
      return { pass: 0, position: this.playStartPos + elapsed };
    }
    const loopElapsed = elapsed - firstDuration;
    const pass = 1 + Math.floor(loopElapsed / loopLength);
    return {
      pass,
      position: this.cycle.start + (loopElapsed % loopLength),
    };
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
    this.stopLiveVoices();
    for (const source of this.activeSources) {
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
        this.tracks.get(id)?.analyser ??
        this.buses.get(id)?.analyser ??
        this.returns.get(id)?.analyser ??
        null;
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
