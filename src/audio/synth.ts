import type { InstrumentSettings, MidiNote } from '../types';
import { clamp, dbToGain } from '../lib/project';

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const frames = Math.floor(ctx.sampleRate * 1.0);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = 0x1234567;
  for (let i = 0; i < frames; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = (state / 0xffffffff) * 2 - 1;
  }
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

function midiToHz(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

interface EnvelopeResult {
  endTime: number;
  noteOff: number;
}

function scheduleAmpEnvelope(
  param: AudioParam,
  when: number,
  duration: number,
  peak: number,
  attack: number,
  release: number,
  sustainRatio: number,
): EnvelopeResult {
  const attackTime = Math.max(
    0.001,
    Math.min(Math.max(0.001, attack), Math.max(0.012, duration * 0.5)),
  );
  const releaseTime = Math.max(0.02, release);
  const noteOff = when + Math.max(duration, attackTime + 0.012);
  const sustain = Math.max(0.0002, peak * sustainRatio);
  param.cancelScheduledValues(when);
  param.setValueAtTime(0.0001, when);
  param.linearRampToValueAtTime(Math.max(0.0002, peak), when + attackTime);
  param.setTargetAtTime(sustain, when + attackTime, 0.09);
  param.setValueAtTime(sustain, noteOff);
  param.exponentialRampToValueAtTime(0.0001, noteOff + releaseTime);
  return { endTime: noteOff + releaseTime + 0.03, noteOff };
}

interface SynthContext {
  ctx: BaseAudioContext;
  destination: AudioNode;
  when: number;
  duration: number;
  freq: number;
  peak: number;
  instrument: InstrumentSettings;
  sources: AudioScheduledSourceNode[];
}

function startSource(
  sources: AudioScheduledSourceNode[],
  source: OscillatorNode | AudioBufferSourceNode,
  start: number,
  stop: number,
): void {
  source.start(start);
  source.stop(stop + 0.02);
  sources.push(source);
}

function buildKeys(s: SynthContext): void {
  const { ctx, destination, when, duration, freq, peak, instrument, sources } = s;
  const carrier = ctx.createOscillator();
  carrier.type = 'triangle';
  carrier.frequency.value = freq;
  const sheen = ctx.createOscillator();
  sheen.type = 'sawtooth';
  sheen.frequency.value = freq;
  sheen.detune.value = 6;

  const carrierGain = ctx.createGain();
  carrierGain.gain.value = 0.62;
  const sheenGain = ctx.createGain();
  sheenGain.gain.value = 0.22;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  const cutoff = clamp(instrument.cutoff, 120, 12000);
  filter.frequency.setValueAtTime(cutoff * 0.55, when);
  filter.frequency.linearRampToValueAtTime(cutoff, when + Math.min(0.18, duration * 0.4));
  filter.frequency.setTargetAtTime(cutoff * 0.72, when + 0.2, 0.35);

  const amp = ctx.createGain();
  amp.gain.value = 0.0001;
  carrier.connect(carrierGain);
  sheen.connect(sheenGain);
  carrierGain.connect(filter);
  sheenGain.connect(filter);
  filter.connect(amp);
  amp.connect(destination);

  const envelope = scheduleAmpEnvelope(
    amp.gain,
    when,
    duration,
    peak * 0.72,
    instrument.attack,
    instrument.release,
    0.66,
  );
  startSource(sources, carrier, when, envelope.endTime);
  startSource(sources, sheen, when, envelope.endTime);
}

function buildBass(s: SynthContext): void {
  const { ctx, destination, when, duration, freq, peak, instrument, sources } = s;
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.value = freq;
  const edge = ctx.createOscillator();
  edge.type = 'sawtooth';
  edge.frequency.value = freq;

  const subGain = ctx.createGain();
  subGain.gain.value = 0.85;
  const edgeGain = ctx.createGain();
  edgeGain.gain.value = 0.34;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.1;
  filter.frequency.value = clamp(instrument.cutoff, 120, 4000);

  const amp = ctx.createGain();
  amp.gain.value = 0.0001;
  sub.connect(subGain);
  edge.connect(edgeGain);
  subGain.connect(filter);
  edgeGain.connect(filter);
  filter.connect(amp);
  amp.connect(destination);

  const envelope = scheduleAmpEnvelope(
    amp.gain,
    when,
    duration,
    peak * 0.8,
    instrument.attack,
    instrument.release,
    0.84,
  );
  startSource(sources, sub, when, envelope.endTime);
  startSource(sources, edge, when, envelope.endTime);
}

function buildLead(s: SynthContext): void {
  const { ctx, destination, when, duration, freq, peak, instrument, sources } = s;
  const saw = ctx.createOscillator();
  saw.type = 'sawtooth';
  saw.frequency.value = freq;
  saw.detune.value = 5;
  const square = ctx.createOscillator();
  square.type = 'square';
  square.frequency.value = freq;
  square.detune.value = -7;

  const sawGain = ctx.createGain();
  sawGain.gain.value = 0.55;
  const squareGain = ctx.createGain();
  squareGain.gain.value = 0.36;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.8;
  const cutoff = clamp(instrument.cutoff, 200, 12000);
  filter.frequency.setValueAtTime(cutoff, when);
  filter.frequency.setTargetAtTime(cutoff * 0.66, when + 0.02, 0.25);

  const amp = ctx.createGain();
  amp.gain.value = 0.0001;
  saw.connect(sawGain);
  square.connect(squareGain);
  sawGain.connect(filter);
  squareGain.connect(filter);
  filter.connect(amp);
  amp.connect(destination);

  const envelope = scheduleAmpEnvelope(
    amp.gain,
    when,
    duration,
    peak * 0.52,
    instrument.attack,
    instrument.release,
    0.7,
  );
  startSource(sources, saw, when, envelope.endTime);
  startSource(sources, square, when, envelope.endTime);
}

function buildDrumHit(
  ctx: BaseAudioContext,
  destination: AudioNode,
  pitch: number,
  when: number,
  peak: number,
  sources: AudioScheduledSourceNode[],
): void {
  if (pitch <= 37) {
    // Kick: sine with a falling pitch envelope.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, when);
    osc.frequency.exponentialRampToValueAtTime(44, when + 0.12);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(peak * 1.45, when + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.34);
    osc.connect(amp);
    amp.connect(destination);
    startSource(sources, osc, when, when + 0.36);
    return;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx);
  noise.loop = true;

  if (pitch >= 42) {
    // Closed / open hi-hat.
    const open = pitch === 46 || pitch === 44;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = open ? 6200 : 7600;
    const amp = ctx.createGain();
    const decay = open ? 0.34 : 0.075;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(peak * 0.55, when + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    noise.connect(highpass);
    highpass.connect(amp);
    amp.connect(destination);
    startSource(sources, noise, when, when + decay + 0.03);
    return;
  }

  // Snare or clap: filtered noise plus a short body tone for snare.
  const isClap = pitch === 39 || pitch === 40;
  const band = ctx.createBiquadFilter();
  band.type = isClap ? 'bandpass' : 'highpass';
  band.frequency.value = isClap ? 1350 : 1250;
  band.Q.value = isClap ? 1.1 : 0.7;
  const amp = ctx.createGain();
  const decay = isClap ? 0.2 : 0.23;
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.linearRampToValueAtTime(peak * (isClap ? 0.8 : 0.62), when + 0.002);
  if (isClap) {
    amp.gain.setValueAtTime(peak * 0.5, when + 0.012);
    amp.gain.linearRampToValueAtTime(peak * 0.74, when + 0.02);
  }
  amp.gain.exponentialRampToValueAtTime(0.0001, when + decay);
  noise.connect(band);
  band.connect(amp);
  amp.connect(destination);
  startSource(sources, noise, when, when + decay + 0.03);

  if (!isClap) {
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, when);
    body.frequency.exponentialRampToValueAtTime(140, when + 0.09);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, when);
    bodyGain.gain.linearRampToValueAtTime(peak * 0.4, when + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
    body.connect(bodyGain);
    bodyGain.connect(destination);
    startSource(sources, body, when, when + 0.14);
  }
}

/**
 * Schedules a single MIDI note with the built-in synth and returns every
 * scheduled source so callers can stop or clean them up.
 * `clipGain` folds in the MIDI clip's gain stage.
 */
export function scheduleInstrumentNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  instrument: InstrumentSettings,
  note: MidiNote,
  whenCtx: number,
  durationSec: number,
  clipGain = 1,
): AudioScheduledSourceNode[] {
  const sources: AudioScheduledSourceNode[] = [];
  const duration = Math.max(0.03, durationSec);
  const peak =
    clamp(note.velocity / 127, 0.02, 1) *
    dbToGain(instrument.gainDb) *
    clipGain *
    0.85;
  if (peak <= 0.0001) return sources;
  const when = Math.max(0, whenCtx);

  if (instrument.type === 'drums') {
    buildDrumHit(ctx, destination, note.pitch, when, peak, sources);
    return sources;
  }

  const shared: SynthContext = {
    ctx,
    destination,
    when,
    duration,
    freq: midiToHz(clamp(note.pitch, 0, 127)),
    peak,
    instrument,
    sources,
  };
  if (instrument.type === 'bass') buildBass(shared);
  else if (instrument.type === 'lead') buildLead(shared);
  else buildKeys(shared);
  return sources;
}

export interface LiveNoteHandle {
  /** Releases the held note with its instrument release envelope. */
  release: (when?: number) => void;
  /** Immediately silences the voice (used when the graph is torn down or paused). */
  stopNow: () => void;
}

/**
 * Starts a held note for musical typing / MIDI controller input. Non-drum
 * instruments sustain until `release()` is called; drum hits are one-shots.
 */
export function startLiveInstrumentNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  instrument: InstrumentSettings,
  pitch: number,
  velocity: number,
  whenCtx: number,
  clipGain = 1,
): LiveNoteHandle | null {
  const peak =
    clamp(velocity / 127, 0.02, 1) *
    dbToGain(instrument.gainDb) *
    clipGain *
    0.85;
  if (peak <= 0.0001) return null;
  const when = Math.max(0, whenCtx);
  const sources: AudioScheduledSourceNode[] = [];
  const stopAll = (at?: number) => {
    for (const source of sources) {
      try {
        source.stop(at);
      } catch {
        // Already stopped.
      }
    }
  };

  if (instrument.type === 'drums') {
    buildDrumHit(ctx, destination, pitch, when, peak, sources);
    let stopped = false;
    return {
      release: () => undefined,
      stopNow: () => {
        if (stopped) return;
        stopped = true;
        stopAll();
      },
    };
  }

  const freq = midiToHz(clamp(pitch, 0, 127));
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, when);
  const attack = Math.max(0.001, instrument.attack);
  const peakGain = Math.max(0.0002, peak * 0.62);
  amp.gain.linearRampToValueAtTime(peakGain, when + attack);
  amp.gain.setTargetAtTime(peakGain * 0.72, when + attack, 0.09);
  amp.connect(destination);

  const addOsc = (
    type: OscillatorType,
    gainValue: number,
    detune = 0,
  ): GainNode => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    osc.connect(gain);
    sources.push(osc);
    return gain;
  };

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const cutoff = clamp(instrument.cutoff, 120, 12000);

  if (instrument.type === 'bass') {
    filter.Q.value = 1.1;
    filter.frequency.value = cutoff;
    const sub = addOsc('sine', 0.85);
    const edge = addOsc('sawtooth', 0.34);
    const sum = ctx.createGain();
    sub.connect(sum);
    edge.connect(sum);
    sum.connect(filter);
  } else if (instrument.type === 'lead') {
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(cutoff, when);
    filter.frequency.setTargetAtTime(cutoff * 0.66, when + 0.02, 0.25);
    const saw = addOsc('sawtooth', 0.55, 5);
    const square = addOsc('square', 0.36, -7);
    const sum = ctx.createGain();
    saw.connect(sum);
    square.connect(sum);
    sum.connect(filter);
  } else {
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(cutoff * 0.55, when);
    filter.frequency.linearRampToValueAtTime(cutoff, when + 0.18);
    filter.frequency.setTargetAtTime(cutoff * 0.72, when + 0.2, 0.35);
    const carrier = addOsc('triangle', 0.62);
    const sheen = addOsc('sawtooth', 0.22, 6);
    const sum = ctx.createGain();
    carrier.connect(sum);
    sheen.connect(sum);
    sum.connect(filter);
  }
  filter.connect(amp);

  for (const source of sources) {
    source.start(when);
  }

  let released = false;
  let stopped = false;
  return {
    release: (releaseWhen?: number) => {
      if (released || stopped) return;
      released = true;
      const now = Math.max(releaseWhen ?? ctx.currentTime, ctx.currentTime);
      const releaseTime = Math.max(0.03, instrument.release);
      const gainParam = amp.gain;
      try {
        if (typeof gainParam.cancelAndHoldAtTime === 'function') {
          gainParam.cancelAndHoldAtTime(now);
        } else {
          gainParam.cancelScheduledValues(now);
          gainParam.setValueAtTime(peakGain * 0.72, now);
        }
      } catch {
        gainParam.cancelScheduledValues(now);
      }
      gainParam.exponentialRampToValueAtTime(0.0001, now + releaseTime);
      stopAll(now + releaseTime + 0.04);
    },
    stopNow: () => {
      if (stopped) return;
      stopped = true;
      stopAll();
    },
  };
}
