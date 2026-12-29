import { describe, expect, it } from 'vitest';
import {
  beatsToSeconds,
  formatMusicalPosition,
  getBeatEvents,
  getGridLines,
  getTempoAt,
  secondsToBeats,
  snapToGrid,
  snapUpToGrid,
} from './tempo';
import { formatBarsBeats, snapTime } from './project';

const base = {
  bpm: 120,
  timeSigNum: 4,
  timeSigDen: 4,
  tempoEvents: [],
};

const slowed = {
  bpm: 120,
  timeSigNum: 4,
  timeSigDen: 4,
  tempoEvents: [
    { id: 't1', time: 4, bpm: 60 },
    { id: 't2', time: 8, bpm: 120 },
  ],
};

describe('constant-tempo conversion', () => {
  it('round-trips seconds and quarter-note beats', () => {
    expect(secondsToBeats(base, 2)).toBeCloseTo(4, 6);
    expect(beatsToSeconds(base, 4)).toBeCloseTo(2, 6);
    expect(formatMusicalPosition(base, 3.25)).toEqual({
      bar: 2,
      beat: 3,
      tick: 480,
      totalBeats: 6.5,
    });
  });

  it('snaps to the grid at the local tempo', () => {
    expect(snapToGrid(base, 0.74, '1/4')).toBe(0.5);
    expect(snapToGrid(base, 0.76, '1/4')).toBe(1);
    expect(snapUpToGrid(base, 0.51, '1/4')).toBe(1);
    expect(snapTime(base, 0.74, 'grid', '1/4')).toBe(0.5);
    expect(snapTime(base, 0.74, 'slip', '1/4')).toBe(0.74);
  });
});

describe('tempo map conversion', () => {
  it('integrates tempo changes when converting seconds to beats and back', () => {
    // 0–4s @120 = 8 beats; 4–8s @60 = 4 beats; then @120 again.
    expect(secondsToBeats(slowed, 2)).toBeCloseTo(4, 6);
    expect(secondsToBeats(slowed, 4)).toBeCloseTo(8, 6);
    expect(secondsToBeats(slowed, 8)).toBeCloseTo(12, 6);
    expect(beatsToSeconds(slowed, 8)).toBeCloseTo(4, 6);
    expect(beatsToSeconds(slowed, 12)).toBeCloseTo(8, 6);
    expect(beatsToSeconds(slowed, 14)).toBeCloseTo(9, 6);
  });

  it('reports the active tempo per segment', () => {
    expect(getTempoAt(slowed, 0)).toBe(120);
    expect(getTempoAt(slowed, 3.99)).toBe(120);
    expect(getTempoAt(slowed, 4)).toBe(60);
    expect(getTempoAt(slowed, 7.5)).toBe(60);
    expect(getTempoAt(slowed, 8)).toBe(120);
  });

  it('formats bars/beats through the tempo map and snaps using musical time', () => {
    // Bar 1: 0–2s, Bar 2: 2–4s (@120), Bar 3: 4–8s (@60), Bar 4: 8–10s (@120).
    expect(formatMusicalPosition(slowed, 4).bar).toBe(3);
    expect(formatMusicalPosition(slowed, 4).beat).toBe(1);
    expect(formatMusicalPosition(slowed, 8).bar).toBe(4);
    expect(formatBarsBeats(slowed, 5.5)).toBe('003|2|480');
    // At 5.1s total beats = 9.1 → snaps to beat 9 at 5.0s.
    expect(snapToGrid(slowed, 5.1, '1/4')).toBeCloseTo(5.0, 6);
    expect(snapToGrid(slowed, 4.6, '1/4')).toBeCloseTo(5.0, 6);
    expect(snapToGrid(slowed, 9.9, 'bar')).toBeCloseTo(10.0, 6);
  });

  it('produces non-uniform grid lines for tempo changes', () => {
    const bars = getGridLines(slowed, 0, 9.5, 'bar', true);
    expect(bars.map((line) => [line.bar, Number(line.time.toFixed(2))])).toEqual([
      [1, 0],
      [2, 2],
      [3, 4],
      [4, 8],
    ]);
    const beats = getBeatEvents(slowed, 3.6, 9.2);
    expect(beats.map((beat) => Number(beat.time.toFixed(2)))).toEqual([
      4, 5, 6, 7, 8, 8.5, 9,
    ]);
    // Bar starts in this window: 4s (bar 3) and 8s (bar 4).
    expect(beats.filter((beat) => beat.accent).map((beat) => beat.time)).toEqual([
      4, 8,
    ]);
  });

  it('ignores tempo events at or before time zero', () => {
    const project = {
      ...base,
      tempoEvents: [{ id: 'bad', time: 0, bpm: 999 }],
    };
    expect(getTempoAt(project, 0)).toBe(120);
    expect(getGridLines(project, 0, 2, 'bar', true).length).toBe(2);
  });
});
