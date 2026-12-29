import { describe, expect, it } from 'vitest';
import { formatSpotTime, isBlackKey, makeMidiNote, parseSpotTime, pitchName } from './midi';
import { MUSICAL_TYPING_OFFSETS } from './midiInput';
import { createEmptyProject } from './project';

const project = { ...createEmptyProject('Time test'), bpm: 120, timeSigNum: 4, timeSigDen: 4 };
// 120 BPM 4/4 → bar = 2s, beat = 0.5s, tick = 0.5/960 s.

describe('pitch helpers', () => {
  it('names pitches with octaves', () => {
    expect(pitchName(60)).toBe('C4');
    expect(pitchName(61)).toBe('C#4');
    expect(pitchName(69)).toBe('A4');
    expect(pitchName(36)).toBe('C2');
    expect(pitchName(0)).toBe('C-1');
  });

  it('identifies black keys', () => {
    expect([60, 62, 64, 65, 67, 69, 71].every((p) => !isBlackKey(p))).toBe(true);
    expect([61, 63, 66, 68, 70].every((p) => isBlackKey(p))).toBe(true);
  });
});

describe('Musical Typing layout', () => {
  it('maps the home row and upper row to a chromatic two-octave keyboard', () => {
    expect(MUSICAL_TYPING_OFFSETS.KeyA).toBe(0); // C
    expect(MUSICAL_TYPING_OFFSETS.KeyW).toBe(1); // C#
    expect(MUSICAL_TYPING_OFFSETS.KeyK).toBe(12); // C, one octave up
    expect(MUSICAL_TYPING_OFFSETS.Semicolon).toBe(16);
    expect(MUSICAL_TYPING_OFFSETS.Quote).toBe(17);
    expect(Object.keys(MUSICAL_TYPING_OFFSETS)).toHaveLength(18);
  });
});

describe('makeMidiNote', () => {
  it('clamps pitch, velocity, start, and duration', () => {
    const note = makeMidiNote(200, -5, 0, 500);
    expect(note.pitch).toBe(127);
    expect(note.velocity).toBe(127);
    expect(note.start).toBe(0);
    expect(note.duration).toBe(0.02);
    expect(note.id).toMatch(/^note_/);
  });
});

describe('Spot position parsing', () => {
  it('parses bar|beat|tick (one-based) into seconds', () => {
    expect(parseSpotTime(project, '001|1|000')).toBe(0);
    expect(parseSpotTime(project, '002|1|000')).toBe(2);
    expect(parseSpotTime(project, '005|3|000')).toBe(9); // 4 bars * 2s + 2 beats * 0.5s
    expect(parseSpotTime(project, '001|2|480')).toBeCloseTo(0.75, 6);
  });

  it('parses plain seconds and accepts an s suffix', () => {
    expect(parseSpotTime(project, '12.5')).toBe(12.5);
    expect(parseSpotTime(project, '12.5s')).toBe(12.5);
    expect(parseSpotTime(project, ' 0 ')).toBe(0);
  });

  it('rejects malformed or negative input', () => {
    expect(parseSpotTime(project, '')).toBeNull();
    expect(parseSpotTime(project, '0|1|000')).toBeNull();
    expect(parseSpotTime(project, '1|0|000')).toBeNull();
    expect(parseSpotTime(project, '1|2|abc')).toBeNull();
    expect(parseSpotTime(project, '1|2|3|4')).toBeNull();
    expect(parseSpotTime(project, '-5')).toBeNull();
  });

  it('formats a time as bar|beat|tick', () => {
    expect(formatSpotTime(project, 9)).toBe('005|3|000');
  });

  it('snaps spot parsing with a 3/4 meter and 6/8 meter', () => {
    const threeFour = { ...project, timeSigNum: 3, timeSigDen: 4 };
    expect(parseSpotTime(threeFour, '002|1|000')).toBe(1.5);
    const sixEight = { ...project, timeSigNum: 6, timeSigDen: 8 };
    expect(parseSpotTime(sixEight, '002|1|000')).toBe(1.5);
  });
});
