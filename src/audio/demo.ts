/**
 * Original, procedurally synthesized demo session.
 * No third-party audio, loops, or BandLab assets are used.
 */
import {
  createDefaultBuses,
  createEmptyProject,
  createInstrumentTrack,
  createMidiClip,
  createPlaylist,
  createTrack,
  DEFAULT_RETURN_IDS,
  uid,
} from '../lib/project';
import { makeMidiNote } from '../lib/midi';
import { computePeaks, encodePcm16Wav } from './wav';
import type { Asset, Clip, MidiNote, Project } from '../types';

const SAMPLE_RATE = 44100;
const DEMO_BPM = 92;
const BEAT_SECONDS = 60 / DEMO_BPM;
const BAR_SECONDS = BEAT_SECONDS * 4;
const ASSET_BARS = 4;
const ASSET_SECONDS = BAR_SECONDS * ASSET_BARS;

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addKick(out: Float32Array, time: number, amp: number): void {
  const sr = SAMPLE_RATE;
  const start = Math.max(0, Math.floor(time * sr));
  const frames = Math.floor(0.4 * sr);
  let phase = 0;
  for (let i = 0; i < frames && start + i < out.length; i += 1) {
    const t = i / sr;
    const freq = 43 + 128 * Math.exp(-t * 30);
    phase += (2 * Math.PI * freq) / sr;
    const env = Math.exp(-t * 9.2) * (1 - Math.exp(-t * 900));
    out[start + i] += Math.tanh(Math.sin(phase) * 1.5) * env * amp * 0.95;
  }
}

function addSnare(
  out: Float32Array,
  time: number,
  amp: number,
  rng: () => number,
): void {
  const sr = SAMPLE_RATE;
  const start = Math.max(0, Math.floor(time * sr));
  const frames = Math.floor(0.25 * sr);
  let prevNoise = 0;
  for (let i = 0; i < frames && start + i < out.length; i += 1) {
    const t = i / sr;
    const noise = rng() * 2 - 1;
    const highPassed = noise - prevNoise * 0.82;
    prevNoise = noise;
    const env = Math.exp(-t * 21);
    const tone =
      Math.sin(2 * Math.PI * 184 * t) * 0.38 +
      Math.sin(2 * Math.PI * 330 * t) * 0.12;
    out[start + i] +=
      (highPassed * 0.62 * env + tone * env * 0.55) * amp * 0.62;
  }
}

function addHat(
  out: Float32Array,
  time: number,
  amp: number,
  open: boolean,
  rng: () => number,
): void {
  const sr = SAMPLE_RATE;
  const start = Math.max(0, Math.floor(time * sr));
  const frames = Math.floor((open ? 0.3 : 0.075) * sr);
  let prevNoise = 0;
  for (let i = 0; i < frames && start + i < out.length; i += 1) {
    const t = i / sr;
    const noise = rng() * 2 - 1;
    const highPassed = noise - prevNoise;
    prevNoise = noise;
    const env = Math.exp(-t * (open ? 16 : 70));
    out[start + i] +=
      (highPassed * 0.7 + Math.sin(2 * Math.PI * 6600 * t) * 0.18) *
      env *
      amp *
      0.34;
  }
}

function addBassNote(
  out: Float32Array,
  time: number,
  duration: number,
  midi: number,
  amp: number,
): void {
  const sr = SAMPLE_RATE;
  const start = Math.max(0, Math.floor(time * sr));
  const total = duration + 0.06;
  const frames = Math.floor(total * sr);
  const freq = midiToHz(midi);
  let phase = 0;
  for (let i = 0; i < frames && start + i < out.length; i += 1) {
    const t = i / sr;
    phase += (2 * Math.PI * freq) / sr;
    let env =
      (1 - Math.exp(-t / 0.006)) * (0.72 + 0.28 * Math.exp(-t * 2.4));
    if (t > duration) env *= Math.exp(-(t - duration) * 70);
    const wave = Math.tanh(
      (Math.sin(phase) + 0.34 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase)) *
        1.25,
    );
    out[start + i] += wave * env * amp * 0.72;
  }
}

function addKeyTone(
  out: Float32Array,
  time: number,
  duration: number,
  midi: number,
  amp: number,
  attack = 0.022,
  sustain = 0.58,
  decay = 0.9,
): void {
  const sr = SAMPLE_RATE;
  const start = Math.max(0, Math.floor(time * sr));
  const total = duration + 0.16;
  const frames = Math.floor(total * sr);
  const freq = midiToHz(midi);
  let phase = 0;
  for (let i = 0; i < frames && start + i < out.length; i += 1) {
    const t = i / sr;
    phase += (2 * Math.PI * freq) / sr;
    let env =
      (1 - Math.exp(-t / attack)) * (sustain + (1 - sustain) * Math.exp(-t * decay));
    if (t > duration) env *= Math.exp(-(t - duration) * 32);
    const tremolo = 1 + 0.07 * Math.sin(2 * Math.PI * 4.2 * t);
    const wave =
      (Math.sin(phase) + 0.22 * Math.sin(2 * phase) + 0.07 * Math.sin(3 * phase)) *
      tremolo;
    out[start + i] += wave * env * amp * 0.3;
  }
}

function addPluck(
  out: Float32Array,
  time: number,
  duration: number,
  midi: number,
  amp: number,
): void {
  const sr = SAMPLE_RATE;
  const start = Math.max(0, Math.floor(time * sr));
  const frames = Math.floor((duration + 0.35) * sr);
  const freq = midiToHz(midi);
  let phase = 0;
  for (let i = 0; i < frames && start + i < out.length; i += 1) {
    const t = i / sr;
    phase += (2 * Math.PI * freq) / sr;
    let env = (1 - Math.exp(-t / 0.004)) * Math.exp(-t * 3.1);
    if (t > duration) env *= Math.exp(-(t - duration) * 26);
    const wave =
      Math.sin(phase) + 0.3 * Math.sin(3 * phase) + 0.12 * Math.sin(2 * phase);
    out[start + i] += wave * env * amp * 0.29;
  }
}

function createAssetBuffer(seconds: number): Float32Array {
  return new Float32Array(Math.floor(seconds * SAMPLE_RATE));
}

function finalizeAsset(
  id: string,
  name: string,
  data: Float32Array,
): { asset: Asset; blob: Blob } {
  let peak = 0;
  for (let i = 0; i < data.length; i += 1) {
    const v = Math.abs(data[i]);
    if (v > peak) peak = v;
  }
  const scale = peak > 0 ? 0.86 / peak : 1;
  const fadeFrames = Math.floor(0.004 * SAMPLE_RATE);
  for (let i = 0; i < data.length; i += 1) {
    let value = data[i] * scale;
    if (i < fadeFrames) value *= i / fadeFrames;
    const fromEnd = data.length - 1 - i;
    if (fromEnd < fadeFrames) value *= fromEnd / fadeFrames;
    data[i] = Math.max(-1, Math.min(1, value));
  }
  const asset: Asset = {
    id,
    name,
    mimeType: 'audio/wav',
    duration: data.length / SAMPLE_RATE,
    sampleRate: SAMPLE_RATE,
    channels: 1,
    peaks: computePeaks([data], 1024),
  };
  const blob = encodePcm16Wav([data], SAMPLE_RATE);
  return { asset, blob };
}

function buildDrums(): Float32Array {
  const out = createAssetBuffer(ASSET_SECONDS);
  const rng = makeRng(1337);
  const step = BEAT_SECONDS / 4;
  const barStep = (bar: number, s: number, swing = 0) =>
    bar * BAR_SECONDS + s * step + (s % 2 === 1 ? swing : 0);

  const kickPatterns = [
    [0, 6, 10],
    [0, 3, 8, 11],
    [0, 6, 10, 14],
    [0, 3, 8, 11, 14],
  ];
  const snareSteps = [4, 12];

  for (let bar = 0; bar < ASSET_BARS; bar += 1) {
    for (const s of kickPatterns[bar]) {
      addKick(out, barStep(bar, s), s === 0 ? 1 : 0.86);
    }
    for (const s of snareSteps) {
      addSnare(out, barStep(bar, s), s === 12 ? 0.95 : 0.82, rng);
    }
    for (let s = 0; s < 16; s += 1) {
      if (s % 2 === 0) {
        addHat(out, barStep(bar, s, 0.012), s % 4 === 0 ? 0.27 : 0.19, false, rng);
      } else {
        addHat(out, barStep(bar, s, 0.012), 0.07, false, rng);
      }
    }
    if (bar % 2 === 1) {
      addHat(out, barStep(bar, 14, 0.012), 0.23, true, rng);
    }
    if (bar === ASSET_BARS - 1) {
      addSnare(out, barStep(bar, 13, 0.012), 0.36, rng);
      addSnare(out, barStep(bar, 14, 0.012), 0.52, rng);
      addSnare(out, barStep(bar, 15, 0.012), 0.7, rng);
    }
  }
  return out;
}

function buildBass(): Float32Array {
  const out = createAssetBuffer(ASSET_SECONDS);
  const roots = [33, 29, 36, 31]; // A1, F1, C2, G1
  const step = BEAT_SECONDS / 4;
  const pattern: Array<[number, number, number, number]> = [
    [0, 2.6, 0, 1],
    [3, 1.25, 0, 0.78],
    [6, 2, 0, 0.9],
    [10, 1.5, 0, 0.88],
    [12, 2.7, 0, 0.84],
  ];
  for (let bar = 0; bar < ASSET_BARS; bar += 1) {
    for (const [startStep, lengthSteps, semitones, amp] of pattern) {
      const time = bar * BAR_SECONDS + startStep * step;
      const midi = roots[bar] + semitones + (bar === 3 && startStep === 12 ? 12 : 0);
      addBassNote(out, time, lengthSteps * step * 0.92, midi, amp);
    }
  }
  return out;
}

function buildKeys(): Float32Array {
  const out = createAssetBuffer(ASSET_SECONDS);
  const chords = [
    [57, 60, 64, 67], // Am7
    [53, 57, 60, 64], // Fmaj7
    [48, 52, 55, 59], // Cmaj7
    [55, 59, 62, 64], // G6
  ];
  for (let bar = 0; bar < ASSET_BARS; bar += 1) {
    const start = bar * BAR_SECONDS;
    chords[bar].forEach((midi, toneIndex) => {
      addKeyTone(out, start, BAR_SECONDS * 0.95, midi, 0.8 - toneIndex * 0.04);
    });
    // Soft octave shimmer and an off-beat re-strike for movement.
    addKeyTone(out, start, BAR_SECONDS * 0.95, chords[bar][3] + 12, 0.28, 0.08, 0.35, 0.6);
    chords[bar].forEach((midi) => {
      addKeyTone(out, start + BEAT_SECONDS * 2.5, BEAT_SECONDS * 1.1, midi + 12, 0.2, 0.01, 0.25, 2.2);
    });
  }
  return out;
}

function buildLead(): Float32Array {
  const out = createAssetBuffer(ASSET_SECONDS);
  const melody: Array<[number, number, number]> = [
    // bar 1
    [0.5, 0.5, 76],
    [1.5, 0.5, 74],
    [2, 1, 72],
    [3.25, 0.5, 69],
    // bar 2
    [4.5, 0.75, 72],
    [5.5, 0.5, 74],
    [6, 1.5, 76],
    [7.75, 0.25, 79],
    // bar 3
    [8.5, 0.5, 79],
    [9.25, 0.5, 76],
    [10, 1, 74],
    [11.25, 0.5, 72],
    // bar 4
    [12.5, 0.5, 74],
    [13.25, 0.5, 76],
    [14, 2, 69],
  ];
  for (const [beat, length, midi] of melody) {
    const time = beat * BEAT_SECONDS;
    const duration = length * BEAT_SECONDS;
    addPluck(out, time, duration, midi, 1);
    addPluck(out, time + BEAT_SECONDS * 0.75, duration * 0.8, midi, 0.24);
    addPluck(out, time + BEAT_SECONDS * 1.5, duration * 0.7, midi, 0.1);
  }
  return out;
}

function repeatClip(asset: Asset, start: number, name?: string): Clip {
  return {
    id: uid('clip'),
    kind: 'audio',
    assetId: asset.id,
    name: name ?? asset.name,
    start,
    duration: asset.duration,
    offset: 0,
    gainDb: 0,
    fadeIn: 0,
    fadeOut: 0,
  };
}

/** A four-bar arpeggio + pad figure for the demo's MIDI instrument track. */
function buildMidiKeysNotes(): MidiNote[] {
  const chords = [
    [57, 60, 64, 67], // Am7
    [53, 57, 60, 64], // Fmaj7
    [48, 52, 55, 59], // Cmaj7
    [55, 59, 62, 64], // G6
  ];
  const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
  const notes: MidiNote[] = [];
  for (let bar = 0; bar < 4; bar += 1) {
    const barStart = bar * BAR_SECONDS;
    const chord = chords[bar];
    // Eighth-note arpeggio one octave above the pad.
    pattern.forEach((toneIndex, step) => {
      notes.push(
        makeMidiNote(
          chord[toneIndex] + 12,
          barStart + step * (BEAT_SECONDS / 2),
          BEAT_SECONDS * 0.44,
          step % 2 === 0 ? 92 : 78,
        ),
      );
    });
    // Sustained pad notes underneath.
    notes.push(makeMidiNote(chord[0], barStart, BAR_SECONDS * 0.92, 64));
    notes.push(makeMidiNote(chord[2], barStart, BAR_SECONDS * 0.92, 58));
  }
  return notes;
}

export interface DemoBundle {
  project: Project;
  blobs: Map<string, Blob>;
}

export function createDemoSession(): DemoBundle {
  const drumsFinal = finalizeAsset('asset_demo_drums', 'Neon Drums', buildDrums());
  const bassFinal = finalizeAsset('asset_demo_bass', 'Warm Sub Bass', buildBass());
  const keysFinal = finalizeAsset('asset_demo_keys', 'Velvet Keys', buildKeys());
  const leadFinal = finalizeAsset('asset_demo_lead', 'Skyline Lead', buildLead());
  const assets = [drumsFinal.asset, bassFinal.asset, keysFinal.asset, leadFinal.asset];

  const project = createEmptyProject('Neon Afterglow (Demo)');
  project.id = 'demo-neon-afterglow';
  project.isDemo = true;
  project.bpm = DEMO_BPM;
  project.key = 'A minor';
  project.assets = assets;
  project.buses = createDefaultBuses();
  project.master = { gainDb: -1.5, limiter: true };

  const drums = createTrack(1, 'Drums', '#f6b44c', { gainDb: 0 });
  const bass = createTrack(2, 'Sub Bass', '#ff7a6b', {
    gainDb: -2,
    effects: {
      eqEnabled: false,
      eqLowDb: 0,
      eqMidDb: 0,
      eqHighDb: 0,
      compEnabled: true,
      compThresholdDb: -20,
      compRatio: 3,
    },
  });
  const keys = createTrack(3, 'Keys', '#b08cff', {
    gainDb: -3.5,
    effects: {
      eqEnabled: true,
      eqLowDb: -2.5,
      eqMidDb: 0,
      eqHighDb: 2,
      compEnabled: false,
      compThresholdDb: -18,
      compRatio: 4,
    },
  });
  const lead = createTrack(4, 'Lead', '#5fb7ff', { gainDb: -4 });
  const midiKeys = createInstrumentTrack(5, 'keys', 'Midnight Keys', '#ff7ac8', {
    gainDb: -5,
    pan: 0.14,
    instrument: {
      type: 'keys',
      gainDb: -2,
      attack: 0.012,
      release: 0.3,
      cutoff: 2500,
    },
  });
  const vocal = createTrack(6, 'Vocal (record here)', '#5fd6b4', {
    armed: true,
    gainDb: 0,
  });

  const bars = (n: number) => n * BAR_SECONDS;
  const addClip = (track: typeof drums, asset: Asset, bar: number, name?: string) => {
    const playlist = track.playlists[0];
    const clip = repeatClip(asset, bars(bar), name);
    playlist.clips.push(clip);
    return clip;
  };

  // Drums and bass run through the whole 16-bar arrangement.
  for (const bar of [0, 4, 8, 12]) {
    addClip(drums, drumsFinal.asset, bar);
    addClip(bass, bassFinal.asset, bar);
  }
  // Keys enter after the intro.
  for (const bar of [4, 8, 12]) addClip(keys, keysFinal.asset, bar);
  // Lead enters at the hook.
  for (const bar of [8, 12]) addClip(lead, leadFinal.asset, bar);

  // MIDI instrument clips in the hook and outro.
  const midiPlaylist = midiKeys.playlists[0];
  for (const bar of [8, 12]) {
    const clip = createMidiClip(
      `Midnight Arp · ${bar + 1}`,
      bars(bar),
      ASSET_SECONDS,
      buildMidiKeysNotes(),
    );
    midiPlaylist.clips.push(clip);
  }

  // A second, empty playlist shows off the playlist system.
  const altPlaylist = createPlaylist('Alt / no drums');
  drums.playlists.push(altPlaylist);

  // Volume automation on the lead: fade in, hold, fall away.
  lead.automation = [
    { id: uid('auto'), time: bars(8), gainDb: -24 },
    { id: uid('auto'), time: bars(9), gainDb: 0 },
    { id: uid('auto'), time: bars(14), gainDb: 0 },
    { id: uid('auto'), time: bars(16), gainDb: -20 },
  ];

  // Route one track to Bus A to demonstrate submix routing.
  keys.output = 'bus-a';
  project.buses[0].gainDb = -1;

  // Aux sends and returns: Keys / MIDI Keys → Reverb, Lead → Delay.
  const setSend = (
    track: typeof drums,
    returnId: string,
    gainDb: number,
    preFader = false,
  ) => {
    const send = track.sends.find((item) => item.returnId === returnId);
    if (send) {
      send.gainDb = gainDb;
      send.preFader = preFader;
    }
  };
  setSend(keys, DEFAULT_RETURN_IDS.reverb, -16);
  setSend(midiKeys, DEFAULT_RETURN_IDS.reverb, -15);
  setSend(lead, DEFAULT_RETURN_IDS.reverb, -22);
  setSend(lead, DEFAULT_RETURN_IDS.delay, -14);
  setSend(vocal, DEFAULT_RETURN_IDS.reverb, -18);
  project.returns = project.returns.map((ret) =>
    ret.effect === 'reverb'
      ? { ...ret, gainDb: -1 }
      : {
          ...ret,
          gainDb: -3,
          params: { delayTime: BEAT_SECONDS * 0.75, feedback: 0.36 },
        },
  );

  // VCA groups offset members without carrying audio themselves.
  const rhythmVca = { id: uid('vca'), name: 'Rhythm VCA', gainDb: 0 };
  const synthVca = { id: uid('vca'), name: 'Synth VCA', gainDb: -0.5 };
  drums.vcaGroupId = rhythmVca.id;
  bass.vcaGroupId = rhythmVca.id;
  keys.vcaGroupId = synthVca.id;
  midiKeys.vcaGroupId = synthVca.id;
  project.vcas = [rhythmVca, synthVca];

  project.tracks = [drums, bass, keys, lead, midiKeys, vocal];
  project.markers = [
    { id: uid('mrk'), time: bars(0), name: 'Intro', color: '#5fb7ff' },
    { id: uid('mrk'), time: bars(4), name: 'Verse', color: '#5fd6b4' },
    { id: uid('mrk'), time: bars(8), name: 'Hook', color: '#f6b44c' },
    { id: uid('mrk'), time: bars(12), name: 'Outro', color: '#ff7a6b' },
  ];
  project.cycle = { enabled: false, start: bars(4), end: bars(8) };
  const now = new Date().toISOString();
  project.createdAt = now;
  project.updatedAt = now;

  const blobs = new Map<string, Blob>([
    [drumsFinal.asset.id, drumsFinal.blob],
    [bassFinal.asset.id, bassFinal.blob],
    [keysFinal.asset.id, keysFinal.blob],
    [leadFinal.asset.id, leadFinal.blob],
  ]);

  return { project, blobs };
}
