import { describe, expect, it } from 'vitest';
import { computePeaks, encodePcm16Wav } from './wav';

describe('WAV encoding', () => {
  it('writes a valid 16-bit stereo PCM header and samples', async () => {
    const left = new Float32Array([0, 0.5, -0.5, 1]);
    const right = new Float32Array([0.25, -0.25, 0, -1]);
    const blob = encodePcm16Wav([left, right], 48000);
    expect(blob.type).toBe('audio/wav');
    const buffer = await blob.arrayBuffer();
    const view = new DataView(buffer);
    const text = (offset: number, length: number) =>
      Array.from({ length }, (_, i) => String.fromCharCode(view.getUint8(offset + i))).join('');

    expect(text(0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 16);
    expect(text(8, 4)).toBe('WAVE');
    expect(text(12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(2); // stereo
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(28, true)).toBe(48000 * 4);
    expect(view.getUint16(32, true)).toBe(4);
    expect(view.getUint16(34, true)).toBe(16);
    expect(text(36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(16);
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(Math.round(0.25 * 0x7fff));
    expect(view.getInt16(48, true)).toBe(Math.round(0.5 * 0x7fff));
    expect(view.getInt16(50, true)).toBe(Math.round(-0.25 * 0x8000));
    expect(view.getInt16(52, true)).toBe(Math.round(-0.5 * 0x8000));
    expect(view.getInt16(54, true)).toBe(0);
    expect(view.getInt16(56, true)).toBe(0x7fff);
    expect(view.getInt16(58, true)).toBe(-0x8000);
  });
});

describe('waveform peaks', () => {
  it('normalizes peaks and keeps bucket count', () => {
    const values = new Float32Array(1000);
    values[100] = 0.25;
    values[500] = -1;
    values[900] = 0.5;
    const peaks = computePeaks([values], 10);
    expect(peaks).toHaveLength(10);
    expect(Math.max(...peaks)).toBeCloseTo(1, 5);
    expect(peaks[1]).toBeCloseTo(0.25, 5);
    expect(peaks[5]).toBeCloseTo(1, 5);
    expect(peaks[9]).toBeCloseTo(0.5, 5);
    expect(peaks[0]).toBe(0);
  });

  it('returns zeros for silent input', () => {
    const peaks = computePeaks([new Float32Array(64)], 8);
    expect(peaks).toEqual(new Array(8).fill(0));
  });
});
