import { describe, expect, it } from 'vitest';
import { scheduleClipEnvelope } from './envelope';
import type { Clip } from '../types';

type Event = { type: 'set' | 'ramp'; value: number; time: number };

function fakeParam(): { param: AudioParam; events: Event[] } {
  const events: Event[] = [];
  const param = {
    setValueAtTime(value: number, time: number) {
      events.push({ type: 'set', value, time });
      return param;
    },
    linearRampToValueAtTime(value: number, time: number) {
      events.push({ type: 'ramp', value, time });
      return param;
    },
  };
  return { param: param as unknown as AudioParam, events };
}

const clip = (overrides: Partial<Clip> = {}): Clip => ({
  id: 'c',
  kind: 'audio',
  assetId: 'a',
  name: 'Clip',
  start: 0,
  duration: 10,
  offset: 0,
  gainDb: 0,
  fadeIn: 2,
  fadeOut: 2,
  ...overrides,
});

describe('scheduleClipEnvelope', () => {
  it('schedules full-clip fades anchored to clip start and end', () => {
    const { param, events } = fakeParam();
    scheduleClipEnvelope(param, clip(), 100, 0, 10);
    expect(events[0]).toEqual({ type: 'set', value: 0, time: 100 });
    expect(events[1]).toEqual({ type: 'ramp', value: 1, time: 102 });
    expect(events[2]).toEqual({ type: 'ramp', value: 1, time: 108 });
    expect(events[3]).toEqual({ type: 'ramp', value: 0, time: 110 });
  });

  it('starts mid-clip at the steady gain and only fades out at the end', () => {
    const { param, events } = fakeParam();
    scheduleClipEnvelope(param, clip(), 50, 5, 10);
    expect(events[0]).toEqual({ type: 'set', value: 1, time: 50 });
    expect(events[1]).toEqual({ type: 'ramp', value: 1, time: 53 });
    expect(events[2]).toEqual({ type: 'ramp', value: 0, time: 55 });
  });

  it('resumes halfway through a fade-in when starting in the middle of it', () => {
    const { param, events } = fakeParam();
    scheduleClipEnvelope(param, clip(), 10, 1, 3);
    expect(events[0]).toEqual({ type: 'set', value: 0.5, time: 10 });
    expect(events[1]).toEqual({ type: 'ramp', value: 1, time: 11 });
    expect(events[2].value).toBe(1);
    expect(events[2].time).toBe(12);
  });

  it('resumes halfway through a fade-out when starting inside it', () => {
    const { param, events } = fakeParam();
    scheduleClipEnvelope(param, clip(), 200, 9, 10);
    expect(events[0]).toEqual({ type: 'set', value: 0.5, time: 200 });
    expect(events[1]).toEqual({ type: 'ramp', value: 0, time: 201 });
  });

  it('ramps to the end value when a segment ends mid-fade', () => {
    const { param, events } = fakeParam();
    scheduleClipEnvelope(param, clip({ fadeIn: 4, fadeOut: 0 }), 0, 0, 2);
    expect(events[0]).toEqual({ type: 'set', value: 0, time: 0 });
    const last = events[events.length - 1];
    expect(last.type).toBe('ramp');
    expect(last.time).toBe(2);
    expect(last.value).toBeCloseTo(0.5, 6);
  });

  it('handles silent clips and missing fades', () => {
    const silent = fakeParam();
    scheduleClipEnvelope(silent.param, clip({ gainDb: -60, fadeIn: 0, fadeOut: 0 }), 5, 2, 8);
    expect(silent.events.every((event) => event.value === 0)).toBe(true);

    const flat = fakeParam();
    scheduleClipEnvelope(flat.param, clip({ fadeIn: 0, fadeOut: 0 }), 5, 2, 8);
    expect(flat.events.every((event) => event.value === 1)).toBe(true);
  });
});
