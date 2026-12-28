import { describe, expect, it } from 'vitest';
import { clearRange, duplicateClip, splitClipAt } from './clipOps';
import type { Clip } from '../types';

function clip(overrides: Partial<Clip> = {}): Clip {
  return {
    id: 'clip-1',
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
