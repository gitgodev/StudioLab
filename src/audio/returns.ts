import type { ReturnEffect, ReturnTrack } from '../types';
import { clamp } from '../lib/project';

export interface ReturnEffectChain {
  input: GainNode;
  output: AudioNode;
  nodes: AudioNode[];
  delay?: DelayNode;
  feedback?: GainNode;
  update: (params: ReturnTrack['params']) => void;
}

/** Deterministic decaying-noise impulse response for the aux reverb. */
export function createReverbImpulse(
  ctx: BaseAudioContext,
  seconds = 2.7,
  decay = 3.2,
): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(seconds * sr));
  const buffer = ctx.createBuffer(2, length, sr);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let state = 0x9e3779b9 ^ (channel * 0x85ebca6b);
    for (let i = 0; i < length; i += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const noise = (state / 0xffffffff) * 2 - 1;
      const envelope = Math.pow(1 - i / length, decay);
      const early = i < sr * 0.045 ? 0.35 * (1 - i / (sr * 0.045)) : 1;
      data[i] = noise * envelope * early;
    }
  }
  return buffer;
}

/** Builds the wet-only effect chain for an aux return (input → effect → output). */
export function createReturnEffect(
  ctx: BaseAudioContext,
  effect: ReturnEffect,
  params: ReturnTrack['params'],
): ReturnEffectChain {
  const input = ctx.createGain();
  const output = ctx.createGain();
  output.gain.value = 1;

  if (effect === 'reverb') {
    const convolver = ctx.createConvolver();
    convolver.normalize = true;
    convolver.buffer = createReverbImpulse(ctx);
    input.connect(convolver);
    convolver.connect(output);
    return {
      input,
      output,
      nodes: [input, convolver, output],
      update: () => undefined,
    };
  }

  const delay = ctx.createDelay(2.5);
  delay.delayTime.value = clamp(params.delayTime, 0.05, 2.4);
  const feedback = ctx.createGain();
  feedback.gain.value = clamp(params.feedback, 0, 0.85);
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 3400;

  input.connect(delay);
  delay.connect(output);
  delay.connect(feedback);
  feedback.connect(damp);
  damp.connect(delay);

  return {
    input,
    output,
    nodes: [input, delay, output, feedback, damp],
    delay,
    feedback,
    update: (next) => {
      const now = ctx.currentTime;
      delay.delayTime.setTargetAtTime(clamp(next.delayTime, 0.05, 2.4), now, 0.03);
      feedback.gain.setTargetAtTime(clamp(next.feedback, 0, 0.85), now, 0.03);
    },
  };
}
