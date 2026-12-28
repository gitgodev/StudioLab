import { describe, expect, it } from 'vitest';
import { clearRange, duplicateClip, splitClipAt } from './clipOps';
import type { Clip } from '../types';

function clip(overrides: Partial<Clip> = {}): Clip {
  return {
    id: 'clip-1',
    kind: 'audio',
    assetId: 'asset-1',
    name: 'Loop',
    start: 0,
    duration: 10,
    offset: 0,
    gainDb: 0,
    fadeIn: 0.5,
    fadeOut: 0.75,
    ...overrides,
  };
}

describe('splitClipAt', () => {
  it('splits a clip into left and right pieces with adjusted source offsets', () => {
    const clips = [clip({ start: 2, duration: 8, offset: 1 })];
    const rightId = splitClipAt(clips, 'clip-1', 5);
    expect(rightId).toBeTruthy();
    expect(clips).toHaveLength(2);
    const [left, right] = clips;
    expect(left.start).toBe(2);
    expect(left.duration).toBe(3);
    expect(left.offset).toBe(1);
    expect(left.fadeIn).toBe(0.5);
    expect(left.fadeOut).toBe(0);
    expect(right.id).toBe(rightId);
    expect(right.start).toBe(5);
    expect(right.duration).toBe(5);
    expect(right.offset).toBe(4);
    expect(right.fadeIn).toBe(0);
    expect(right.fadeOut).toBe(0.75);
  });

  it('refuses cuts at or too close to the edges', () => {
    const clips = [clip()];
    expect(splitClipAt(clips, 'clip-1', 0)).toBeNull();
    expect(splitClipAt(clips, 'clip-1', 0.01)).toBeNull();
    expect(splitClipAt(clips, 'clip-1', 9.99)).toBeNull();
    expect(splitClipAt(clips, 'missing', 5)).toBeNull();
    expect(clips).toHaveLength(1);
  });
});

describe('clearRange', () => {
  it('cuts a hole in the middle of a clip', () => {
    const clips = [clip({ start: 2, duration: 8, offset: 1 })];
    clearRange(clips, 5, 7);
    expect(clips).toHaveLength(2);
    expect(clips[0].start).toBe(2);
    expect(clips[0].duration).toBe(3);
    expect(clips[0].fadeOut).toBe(0);
    expect(clips[1].start).toBe(7);
    expect(clips[1].duration).toBe(3);
    expect(clips[1].offset).toBe(6);
    expect(clips[1].fadeIn).toBe(0);
    expect(clips[1].fadeOut).toBe(0.75);
  });

  it('trims the front of a clip', () => {
    const clips = [clip({ start: 2, duration: 8, offset: 1 })];
    clearRange(clips, 1, 4);
    const [trimmed] = clips;
    expect(clips).toHaveLength(1);
    expect(trimmed.start).toBe(4);
    expect(trimmed.offset).toBe(3);
    expect(trimmed.duration).toBe(6);
    expect(trimmed.fadeIn).toBe(0);
  });

  it('trims the tail of a clip', () => {
    const clips = [clip({ start: 2, duration: 8, offset: 1 })];
    clearRange(clips, 8, 20);
    const [trimmed] = clips;
    expect(clips).toHaveLength(1);
    expect(trimmed.start).toBe(2);
    expect(trimmed.duration).toBe(6);
    expect(trimmed.fadeOut).toBe(0);
  });

  it('removes clips wholly inside the range and leaves others untouched', () => {
    const clips = [
      clip({ id: 'a', start: 0, duration: 2 }),
      clip({ id: 'b', start: 3, duration: 2 }),
      clip({ id: 'c', start: 8, duration: 2 }),
    ];
    clearRange(clips, 2.5, 6);
    expect(clips.map((item) => item.id)).toEqual(['a', 'c']);
  });

  it('ignores empty ranges', () => {
    const clips = [clip()];
    clearRange(clips, 5, 5);
    expect(clips).toHaveLength(1);
  });
});

describe('MIDI clip operations', () => {
  const midi = (overrides: Partial<Clip> = {}): Clip => ({
    id: 'midi-1',
    kind: 'midi',
    name: 'Riff',
    start: 0,
    duration: 4,
    offset: 0,
    gainDb: 0,
    fadeIn: 0,
    fadeOut: 0,
    notes: [
      { id: 'n1', pitch: 60, velocity: 100, start: 0, duration: 1 },
      { id: 'n2', pitch: 64, velocity: 90, start: 1, duration: 2 },
      { id: 'n3', pitch: 67, velocity: 80, start: 3, duration: 0.75 },
    ],
    ...overrides,
  });

  it('splits notes at the cut point, trimming crossing notes on both sides', () => {
    const clips = [midi()];
    const rightId = splitClipAt(clips, 'midi-1', 2);
    expect(rightId).toBeTruthy();
    expect(clips).toHaveLength(2);
    const [left, right] = clips;
    expect(left.notes?.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [60, 0, 1],
      [64, 1, 1],
    ]);
    expect(right.start).toBe(2);
    expect(right.duration).toBe(2);
    expect(right.notes?.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [64, 0, 1],
      [67, 1, 0.75],
    ]);
    // Note ids are regenerated so the two clips never share note ids.
    expect(right.notes?.map((n) => n.id)).not.toEqual(
      left.notes?.map((n) => n.id),
    );
  });

  it('clears a range in the middle of a MIDI clip by splitting notes around the hole', () => {
    const clips = [midi()];
    clearRange(clips, 1.5, 3.25);
    expect(clips).toHaveLength(2);
    const [left, right] = clips;
    expect(left.duration).toBe(1.5);
    expect(left.notes?.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [60, 0, 1],
      [64, 1, 0.5],
    ]);
    expect(right.start).toBe(3.25);
    expect(right.duration).toBe(0.75);
    expect(right.notes?.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [67, 0, 0.5],
    ]);
  });

  it('trims notes when cutting the front or tail of a MIDI clip', () => {
    const clips = [midi()];
    clearRange(clips, 0, 1.25);
    const trimmed = clips[0];
    expect(trimmed.start).toBe(1.25);
    expect(trimmed.duration).toBe(2.75);
    expect(trimmed.notes?.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [64, 0, 1.75],
      [67, 1.75, 0.75],
    ]);

    const tailClips = [midi()];
    clearRange(tailClips, 2, 10);
    expect(tailClips[0].duration).toBe(2);
    expect(tailClips[0].notes?.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [60, 0, 1],
      [64, 1, 1],
    ]);
  });

  it('duplicates MIDI notes with fresh ids', () => {
    const clips = [midi()];
    const copy = duplicateClip(clips, 'midi-1', 6);
    expect(copy?.kind).toBe('midi');
    expect(copy?.start).toBe(6);
    expect(copy?.notes).toHaveLength(3);
    expect(copy?.notes?.[0].id).not.toBe('n1');
    expect(copy?.notes?.[1].pitch).toBe(64);
  });
});

describe('duplicateClip', () => {
  it('creates an independent copy at a new start', () => {
    const clips = [clip({ fadeIn: 0.25 })];
    const copy = duplicateClip(clips, 'clip-1', 12);
    expect(copy).not.toBeNull();
    expect(copy!.id).not.toBe('clip-1');
    expect(copy!.start).toBe(12);
    expect(copy!.fadeIn).toBe(0.25);
    expect(clips).toHaveLength(2);
    copy!.gainDb = -3;
    expect(clips[0].gainDb).toBe(0);
  });
});
