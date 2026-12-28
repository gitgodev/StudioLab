import { describe, expect, it } from 'vitest';
import {
  compRangeFromPlaylist,
  repackClips,
  shuffleMoveClip,
} from './arrange';
import type { Clip, Playlist } from '../types';

function clip(id: string, start: number, duration: number, extra: Partial<Clip> = {}): Clip {
  return {
    id,
    kind: 'audio',
    assetId: 'asset',
    name: id,
    start,
    duration,
    offset: 0,
    gainDb: 0,
    fadeIn: 0,
    fadeOut: 0,
    ...extra,
  };
}

function playlist(id: string, name: string, clips: Clip[] = []): Playlist {
  return { id, name, clips };
}

const span = (c: Clip) => [c.start, c.start + c.duration];

describe('repackClips', () => {
  it('packs clips end-to-end in start order', () => {
    const clips = [clip('b', 8, 2), clip('a', 1, 3), clip('c', 20, 4)];
    repackClips(clips);
    expect(clips.map((c) => [c.id, ...span(c)])).toEqual([
      ['a', 0, 3],
      ['b', 3, 5],
      ['c', 5, 9],
    ]);
  });
});

describe('shuffleMoveClip', () => {
  it('moves a clip to the end and closes the gap in the same playlist', () => {
    const main = playlist('p1', 'Main', [clip('a', 0, 3), clip('b', 3, 2), clip('c', 5, 4)]);
    const moved = shuffleMoveClip(main, main, 'a', 100);
    expect(moved).toBe('a');
    expect(main.clips.map((c) => [c.id, ...span(c)])).toEqual([
      ['b', 0, 2],
      ['c', 2, 6],
      ['a', 6, 9],
    ]);
  });

  it('reorders using pointer time relative to clip centers', () => {
    const main = playlist('p1', 'Main', [clip('a', 0, 4), clip('b', 4, 4), clip('c', 8, 4)]);
    shuffleMoveClip(main, main, 'c', 1);
    expect(main.clips.map((c) => c.id)).toEqual(['c', 'a', 'b']);
    expect(main.clips.map((c) => c.start)).toEqual([0, 4, 8]);
  });

  it('rips a clip from one track playlist into another and repacks both', () => {
    const a = playlist('a', 'A', [clip('x', 0, 2), clip('y', 2, 3)]);
    const b = playlist('b', 'B', [clip('z', 0, 4)]);
    shuffleMoveClip(a, b, 'x', 100);
    expect(a.clips.map((c) => [c.id, c.start])).toEqual([['y', 0]]);
    expect(b.clips.map((c) => [c.id, c.start])).toEqual([
      ['z', 0],
      ['x', 4],
    ]);
  });
});

describe('compRangeFromPlaylist', () => {
  it('copies overlapping clip pieces into the comp and leaves the take untouched', () => {
    const take = playlist('take', 'Take 1', [
      clip('t1', 0, 4, { offset: 1, fadeIn: 0.5, fadeOut: 0.5 }),
      clip('t2', 4, 4),
      clip('t3', 8, 4),
    ]);
    const comp = playlist('comp', 'Comp', []);
    const count = compRangeFromPlaylist(take, comp, 2, 9);
    expect(count).toBe(3);
    expect(comp.clips.map((c) => [c.id === 't1' ? 'old' : 'new', ...span(c)])).toEqual([
      ['new', 2, 4],
      ['new', 4, 8],
      ['new', 8, 9],
    ]);
    expect(comp.clips[0].offset).toBe(3); // source offset 1 + 2s trimmed from the front
    expect(comp.clips[0].fadeIn).toBe(0);
    expect(comp.clips[0].fadeOut).toBe(0.5);
    expect(comp.clips[1].offset).toBe(0);
    expect(comp.clips[2].duration).toBe(1);
    expect(take.clips).toHaveLength(3);
    expect(take.clips[0].duration).toBe(4);
    expect(comp.clips.every((c) => c.id !== 't1' && c.id !== 't2' && c.id !== 't3')).toBe(true);
  });

  it('replaces existing comp material in the selected range only', () => {
    const take = playlist('take', 'Take', [clip('t', 0, 10, { offset: 0 })]);
    const comp = playlist('comp', 'Comp', [clip('c', 0, 10, { offset: 5, name: 'old comp' })]);
    compRangeFromPlaylist(take, comp, 3, 6);
    expect(comp.clips.some((c) => c.name === 'old comp')).toBe(true);
    const compPieces = comp.clips.filter((c) => c.name === 't');
    expect(compPieces).toHaveLength(1);
    expect(span(compPieces[0])).toEqual([3, 6]);
    expect(compPieces[0].offset).toBe(3);
    // Old comp material outside [3, 6) is preserved on both sides.
    const oldPieces = comp.clips.filter((c) => c.name === 'old comp');
    expect(oldPieces.map(span)).toEqual([
      [0, 3],
      [6, 10],
    ]);
  });

  it('supports MIDI clips by slicing notes into the new piece', () => {
    const take = playlist('take', 'Take', [
      clip('m', 0, 10, {
        kind: 'midi',
        assetId: undefined,
        notes: [
          { id: 'n1', pitch: 60, velocity: 90, start: 1, duration: 4 },
          { id: 'n2', pitch: 64, velocity: 90, start: 6, duration: 2 },
        ],
      }),
    ]);
    const comp = playlist('comp', 'Comp', []);
    compRangeFromPlaylist(take, comp, 2, 7);
    expect(comp.clips).toHaveLength(1);
    const midi = comp.clips[0];
    expect(midi.kind).toBe('midi');
    expect(span(midi)).toEqual([2, 7]);
    expect(midi.notes?.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [60, 0, 3],
      [64, 4, 1],
    ]);
  });
});
