import type { Clip, Project, Track } from '../types';
import {
  clamp,
  dbToGain,
  getActivePlaylist,
  getArrangementEnd,
  getAutomationValueAt,
} from '../lib/project';
import { scheduleClipEnvelope } from './envelope';
import { createReturnEffect } from './returns';
import { scheduleInstrumentNote } from './synth';
import { encodeAudioBufferToWav } from './wav';

const EXPORT_SAMPLE_RATE = 44100;

interface OfflineTrackNodes {
  autoGain: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  fader: GainNode;
  panner: StereoPannerNode;
}

function scheduleClipOffline(
  ctx: OfflineAudioContext,
  clip: Clip,
  buffer: AudioBuffer,
  destination: AudioNode,
  totalDuration: number,
): void {
  const clipStart = clip.start;
  const clipEnd = clip.start + clip.duration;
  const from = Math.max(0, clipStart);
  const to = Math.min(totalDuration, clipEnd);
  const timelineDuration = to - from;
  if (timelineDuration <= 0.005) return;

  const sourceOffset = clip.offset + (from - clipStart);
  if (sourceOffset >= buffer.duration - 0.005) return;
  const playDuration = Math.min(timelineDuration, buffer.duration - sourceOffset);
  if (playDuration <= 0.005) return;

  const when = from;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const clipGain = ctx.createGain();
  source.connect(clipGain);
  clipGain.connect(destination);
  scheduleClipEnvelope(clipGain.gain, clip, when, from, from + playDuration);
  source.start(when, sourceOffset, playDuration);
}

function buildOfflineTrack(
  ctx: OfflineAudioContext,
  track: Track,
  project: Project,
  output: AudioNode,
  returnInputs: Map<string, GainNode>,
  vcaGainDb: number,
  anySolo: boolean,
): OfflineTrackNodes {
  const autoGain = ctx.createGain();
  const vcaGain = ctx.createGain();
  vcaGain.gain.value = dbToGain(vcaGainDb);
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

  autoGain.connect(vcaGain);
  vcaGain.connect(eqLow);
  eqLow.connect(eqMid);
  eqMid.connect(eqHigh);
  eqHigh.connect(comp);
  comp.connect(fader);
  fader.connect(panner);
  panner.connect(output);

  const audible = !track.muted && (!anySolo || track.soloed);
  fader.gain.value = audible ? dbToGain(track.gainDb) : 0;
  panner.pan.value = clamp(track.pan, -1, 1);

  const fx = track.effects;
  eqLow.gain.value = fx.eqEnabled ? fx.eqLowDb : 0;
  eqMid.gain.value = fx.eqEnabled ? fx.eqMidDb : 0;
  eqHigh.gain.value = fx.eqEnabled ? fx.eqHighDb : 0;

  if (fx.compEnabled) {
    comp.threshold.value = fx.compThresholdDb;
    comp.ratio.value = clamp(fx.compRatio, 1, 20);
    comp.knee.value = 6;
    comp.attack.value = 0.006;
    comp.release.value = 0.14;
  } else {
    comp.threshold.value = 0;
    comp.ratio.value = 1;
    comp.knee.value = 0;
    comp.attack.value = 0.003;
    comp.release.value = 0.05;
  }

  for (const send of track.sends) {
    const returnInput = returnInputs.get(send.returnId);
    if (!returnInput) continue;
    const sendGain = ctx.createGain();
    sendGain.gain.value = dbToGain(send.gainDb) * (audible ? 1 : 0);
    if (send.preFader) comp.connect(sendGain);
    else panner.connect(sendGain);
    sendGain.connect(returnInput);
  }

  void project;
  return { autoGain, eqLow, eqMid, eqHigh, comp, fader, panner };
}

function scheduleAutomationOffline(
  track: Track,
  nodes: OfflineTrackNodes,
  totalDuration: number,
): void {
  const param = nodes.autoGain.gain;
  const points = [...track.automation].sort((a, b) => a.time - b.time);
  if (points.length === 0) {
    param.value = 1;
    return;
  }
  param.setValueAtTime(dbToGain(getAutomationValueAt(points, 0)), 0);
  for (const point of points) {
    if (point.time > 0 && point.time < totalDuration) {
      param.linearRampToValueAtTime(dbToGain(point.gainDb), point.time);
    }
  }
}

/** Offline stereo mixdown using the same routing, instruments, returns, VCA offsets, sends, and fades as playback. */
export async function renderProjectToWav(
  project: Project,
  buffers: Map<string, AudioBuffer>,
  sampleRate = EXPORT_SAMPLE_RATE,
): Promise<Blob> {
  const arrangementEnd = getArrangementEnd(project);
  if (arrangementEnd <= 0.01) {
    throw new Error('Nothing to export yet — add or record a clip first.');
  }
  const hasActiveSends = project.tracks.some((track) =>
    track.sends.some((send) => send.gainDb > -59.9),
  );
  const tail = hasActiveSends ? 2.6 : 0.2;
  const totalDuration = arrangementEnd + tail;
  const frames = Math.max(1, Math.ceil(totalDuration * sampleRate));
  const ctx = new OfflineAudioContext(2, frames, sampleRate);

  const masterInput = ctx.createGain();
  const masterGain = ctx.createGain();
  masterGain.gain.value = dbToGain(project.master.gainDb);
  if (project.master.limiter) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    masterInput.connect(limiter);
    limiter.connect(masterGain);
  } else {
    masterInput.connect(masterGain);
  }
  masterGain.connect(ctx.destination);

  const busNodes = new Map<string, GainNode>();
  for (const bus of project.buses) {
    const gain = ctx.createGain();
    gain.gain.value = dbToGain(bus.gainDb);
    gain.connect(masterInput);
    busNodes.set(bus.id, gain);
  }

  const returnInputs = new Map<string, GainNode>();
  for (const ret of project.returns) {
    const effect = createReturnEffect(ctx, ret.effect, ret.params);
    const fader = ctx.createGain();
    fader.gain.value = dbToGain(ret.gainDb);
    effect.output.connect(fader);
    fader.connect(masterInput);
    returnInputs.set(ret.id, effect.input);
  }

  const anySolo = project.tracks.some((track) => track.soloed);
  for (const track of project.tracks) {
    const output =
      track.output !== 'master' && busNodes.has(track.output)
        ? busNodes.get(track.output)!
        : masterInput;
    const vca = track.vcaGroupId
      ? project.vcas.find((group) => group.id === track.vcaGroupId)
      : undefined;
    const nodes = buildOfflineTrack(
      ctx,
      track,
      project,
      output,
      returnInputs,
      vca?.gainDb ?? 0,
      anySolo,
    );
    scheduleAutomationOffline(track, nodes, totalDuration);
    const playlist = getActivePlaylist(track);
    for (const clip of playlist.clips) {
      if (clip.kind === 'midi') {
        if (!track.instrument) continue;
        const clipGain = dbToGain(clip.gainDb);
        for (const note of clip.notes ?? []) {
          const noteStart = clip.start + note.start;
          if (noteStart < 0 || noteStart >= totalDuration) continue;
          const playable = Math.min(note.duration, totalDuration - noteStart);
          if (playable <= 0.03) continue;
          scheduleInstrumentNote(
            ctx,
            nodes.autoGain,
            track.instrument,
            note,
            noteStart,
            playable,
            clipGain,
          );
        }
      } else {
        if (!clip.assetId) continue;
        const buffer = buffers.get(clip.assetId);
        if (!buffer) continue;
        scheduleClipOffline(ctx, clip, buffer, nodes.autoGain, totalDuration);
      }
    }
  }

  const rendered = await ctx.startRendering();
  return encodeAudioBufferToWav(rendered);
}

export function sanitizeFilename(name: string): string {
  const cleaned = name.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ');
  return cleaned || 'studiolab-mix';
}
