import { describe, expect, it } from 'vitest';
import { planLoopRecordSegments, sliceAudioBuffer } from './loopRecord';

describe('planLoopRecordSegments', () => {
  const cycle = { start: 10, end: 14 };

  it('splits a loop recording into full passes from the cycle start', () => {
    const segments = planLoopRecordSegments(22, 10, cycle);
    expect(
      segments.map((segment) => [
        segment.bufferStart,
        segment.bufferEnd,
        segment.timelineStart,
        segment.duration,
      ]),
    ).toEqual([
      [0, 4, 10, 4],
      [4, 8, 10, 4],
      [8, 12, 10, 4],
      [12, 16, 10, 4],
      [16, 20, 10, 4],
      [20, 22, 10, 2],
    ]);
  });

  it('treats a start inside the loop as a partial first pass before full loops', () => {
    const segments = planLoopRecordSegments(9, 12, cycle);
    expect(
      segments.map((segment) => [
        segment.bufferStart,
        segment.bufferEnd,
        segment.timelineStart,
        segment.duration,
      ]),
    ).toEqual([
      [0, 2, 12, 2],
      [2, 6, 10, 4],
      [6, 9, 10, 3],
    ]);
  });

  it('keeps pre-roll before the cycle in the first pass, then loops from the cycle start', () => {
    const segments = planLoopRecordSegments(8, 8, cycle);
    expect(
      segments.map((segment) => [
        segment.bufferStart,
        segment.bufferEnd,
        segment.timelineStart,
        segment.duration,
      ]),
    ).toEqual([
      [0, 6, 8, 6],
      [6, 8, 10, 2],
    ]);
  });

  it('normalizes a start at or after the cycle end to a full first loop', () => {
    const segments = planLoopRecordSegments(5, 14.2, cycle);
    expect(segments).toHaveLength(2);
    expect(segments[0]).toMatchObject({ timelineStart: 10, duration: 4 });
    expect(segments[1]).toMatchObject({ timelineStart: 10, duration: 1 });
  });

  it('ignores recordings that are too short or have an invalid cycle', () => {
    expect(planLoopRecordSegments(0.08, 10, cycle)).toEqual([]);
    expect(planLoopRecordSegments(5, 10, { start: 10, end: 10 })).toEqual([]);
    expect(planLoopRecordSegments(2, 10, cycle, 0)).toEqual([]);
  });

  it('caps the number of passes with maxSegments', () => {
    const segments = planLoopRecordSegments(100, 10, cycle, 3);
    expect(segments).toHaveLength(3);
  });
});

describe('sliceAudioBuffer', () => {
  function fakeBuffer(left: Float32Array, right: Float32Array, sampleRate = 10) {
    const channels = [left, right];
    return {
      sampleRate,
      length: left.length,
      numberOfChannels: 2,
      duration: left.length / sampleRate,
      getChannelData: (channel: number) => channels[channel],
    };
  }

  function fakeContext() {
    return {
      createBuffer: (channels: number, frames: number, sampleRate: number) => {
        const data = Array.from({ length: channels }, () => new Float32Array(frames));
        return {
          numberOfChannels: channels,
          length: frames,
          sampleRate,
          duration: frames / sampleRate,
          getChannelData: (channel: number) => data[channel],
        };
      },
    };
  }

  it('copies the requested channel slice into a fresh AudioBuffer', () => {
    const source = fakeBuffer(
      Float32Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
      Float32Array.from([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]),
    );
    const ctx = fakeContext() as unknown as BaseAudioContext;
    const result = sliceAudioBuffer(
      ctx,
      source as unknown as AudioBuffer,
      0.2,
      0.6,
    ) as unknown as ReturnType<typeof fakeBuffer>;
    expect(result.length).toBe(4);
    expect(Array.from(result.getChannelData(0))).toEqual([2, 3, 4, 5]);
    expect(Array.from(result.getChannelData(1))).toEqual([12, 13, 14, 15]);
  });

  it('clamps ranges to the buffer bounds', () => {
    const source = fakeBuffer(
      Float32Array.from([1, 2, 3, 4, 5]),
      Float32Array.from([6, 7, 8, 9, 10]),
    );
    const ctx = fakeContext() as unknown as BaseAudioContext;
    const result = sliceAudioBuffer(
      ctx,
      source as unknown as AudioBuffer,
      -1,
      99,
    ) as unknown as ReturnType<typeof fakeBuffer>;
    expect(result.length).toBe(5);
    expect(Array.from(result.getChannelData(0))).toEqual([1, 2, 3, 4, 5]);
  });
});
