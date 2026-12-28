import type { MidiNote, Project } from '../types';
import {
  clamp,
  formatBarsBeats,
  getBarSeconds,
  getBeatSeconds,
  uid,
} from './project';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK_KEY_OFFSETS = new Set([1, 3, 6, 8, 10]);

export function pitchName(pitch: number): string {
  const rounded = Math.round(pitch);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  return `${name}${Math.floor(rounded / 12) - 1}`;
}

export function isBlackKey(pitch: number): boolean {
  return BLACK_KEY_OFFSETS.has(((pitch % 12) + 12) % 12);
}

export function makeMidiNote(
  pitch: number,
  start: number,
  duration: number,
  velocity = 100,
): MidiNote {
  return {
    id: uid('note'),
    pitch: clamp(Math.round(pitch), 0, 127),
    velocity: clamp(Math.round(velocity), 1, 127),
    start: Math.max(0, start),
    duration: Math.max(0.02, duration),
  };
}

/** Formats a timeline position as a Spot-style bar|beat|tick value. */
export function formatSpotTime(project: Project, seconds: number): string {
  return formatBarsBeats(project, seconds);
}

/**
 * Parses a Spot position. Accepts either bar|beat|tick (e.g. "005|2|480",
 * one-based bars/beats) or seconds ("12.5" / "12.5s").
 */
export function parseSpotTime(project: Project, input: string): number | null {
  const text = input.trim().toLowerCase();
  if (!text) return null;
  if (text.includes('|')) {
    const parts = text.split('|').map((part) => part.trim());
    if (parts.length < 2 || parts.length > 3) return null;
    const bar = Number(parts[0]);
    const beat = Number(parts[1]);
    const tick = parts.length === 3 ? Number(parts[2]) : 0;
    if (![bar, beat, tick].every(Number.isFinite)) return null;
    if (bar < 1 || beat < 1 || tick < 0) return null;
    const barSec = getBarSeconds(project);
    const beatSec = getBeatSeconds(project);
    return (bar - 1) * barSec + (beat - 1) * beatSec + (tick / 960) * beatSec;
  }
  const numeric = Number(text.replace(/s$/, ''));
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return numeric;
}

export function notesToSeconds(
  notes: MidiNote[] | undefined,
  pxPerSec: number,
): Array<MidiNote & { x: number; width: number }> {
  return (notes ?? []).map((note) => ({
    ...note,
    x: note.start * pxPerSec,
    width: Math.max(3, note.duration * pxPerSec),
  }));
}
