import type { Clip, MidiNote } from '../types';
import { normalizeClipFades, uid } from './project';

const EPS = 0.005;

/** Returns the portion of a MIDI note list that falls inside [from, to), re-based to `from`. */
export function sliceNotes(
  notes: MidiNote[] | undefined,
  from: number,
  to: number,
): MidiNote[] {
  const result: MidiNote[] = [];
  if (to - from <= EPS) return result;
  for (const note of notes ?? []) {
    const start = Math.max(note.start, from);
    const end = Math.min(note.start + note.duration, to);
    if (end - start <= EPS) continue;
    result.push({
      ...note,
      id: uid('note'),
      start: start - from,
      duration: end - start,
    });
  }
  return result;
}

/**
 * Splits a clip in place at timeline position `time`.
 * Returns the new right-hand clip id (or null when the cut is invalid).
 */
export function splitClipAt(
  clips: Clip[],
  clipId: string,
  time: number,
): string | null {
  const index = clips.findIndex((clip) => clip.id === clipId);
  if (index < 0) return null;
  const clip = clips[index];
  const clipEnd = clip.start + clip.duration;
  if (time <= clip.start + 0.02 || time >= clipEnd - 0.02) return null;
  const leftDuration = time - clip.start;
  const rightDuration = clipEnd - time;

  if (clip.kind === 'midi') {
    const leftNotes = sliceNotes(clip.notes, 0, leftDuration);
    const rightNotes = sliceNotes(clip.notes, leftDuration, clip.duration);
    const right: Clip = {
      ...clip,
      id: uid('clip'),
      kind: 'midi',
      start: time,
      duration: rightDuration,
      offset: 0,
      fadeIn: 0,
      fadeOut: 0,
      notes: rightNotes,
    };
    clip.duration = leftDuration;
    clip.notes = leftNotes;
    clip.fadeIn = 0;
    clip.fadeOut = 0;
    normalizeClipFades(clip);
    normalizeClipFades(right);
    clips.splice(index + 1, 0, right);
    return right.id;
  }

  const right: Clip = {
    ...clip,
    id: uid('clip'),
    kind: 'audio',
    start: time,
    duration: rightDuration,
    offset: clip.offset + leftDuration,
    fadeIn: 0,
    fadeOut: Math.min(clip.fadeOut, rightDuration),
  };
  delete right.notes;
  clip.duration = leftDuration;
  clip.fadeOut = 0;
  normalizeClipFades(clip);
  normalizeClipFades(right);
  clips.splice(index + 1, 0, right);
  return right.id;
}

/** Removes the timeline range [start, end) from every overlapping clip, splitting or trimming as needed. */
export function clearRange(clips: Clip[], start: number, end: number): void {
  if (end - start <= EPS) return;
  for (let index = clips.length - 1; index >= 0; index -= 1) {
    const clip = clips[index];
    const clipStart = clip.start;
    const clipEnd = clip.start + clip.duration;
    if (clipEnd <= start + EPS || clipStart >= end - EPS) continue;

    const coversStart = start <= clipStart + EPS;
    const coversEnd = end >= clipEnd - EPS;

    if (coversStart && coversEnd) {
      clips.splice(index, 1);
      continue;
    }

    const originalNotes = clip.notes;

    if (coversStart) {
      // Cut the front of the clip.
      const delta = end - clipStart;
      if (clip.kind === 'midi') {
        const originalDuration = clip.duration;
        clip.start = end;
        clip.duration = clipEnd - end;
        clip.offset = 0;
        clip.notes = sliceNotes(originalNotes, delta, originalDuration);
      } else {
        clip.start = end;
        clip.offset += delta;
        clip.duration = clipEnd - end;
      }
      clip.fadeIn = 0;
      normalizeClipFades(clip);
      continue;
    }

    if (coversEnd) {
      // Cut the tail of the clip.
      const newDuration = start - clipStart;
      if (clip.kind === 'midi') {
        clip.notes = sliceNotes(originalNotes, 0, newDuration);
      }
      clip.duration = newDuration;
      clip.fadeOut = 0;
      normalizeClipFades(clip);
      continue;
    }

    // Cut a hole in the middle: keep the left piece in place and insert a right piece.
    const leftDuration = start - clipStart;
    const rightDuration = clipEnd - end;
    const right: Clip = {
      ...clip,
      id: uid('clip'),
      start: end,
      duration: rightDuration,
      fadeIn: 0,
      fadeOut: clip.kind === 'midi' ? 0 : Math.min(clip.fadeOut, rightDuration),
    };
    if (clip.kind === 'midi') {
      clip.notes = sliceNotes(originalNotes, 0, leftDuration);
      right.offset = 0;
      right.notes = sliceNotes(originalNotes, end - clipStart, clip.duration);
    } else {
      right.offset = clip.offset + (end - clipStart);
      delete right.notes;
    }
    clip.duration = leftDuration;
    clip.fadeOut = 0;
    normalizeClipFades(clip);
    normalizeClipFades(right);
    clips.splice(index + 1, 0, right);
  }
}

/** Duplicates a clip at a new timeline start. Returns the new clip. */
export function duplicateClip(
  clips: Clip[],
  clipId: string,
  newStart: number,
): Clip | null {
  const source = clips.find((clip) => clip.id === clipId);
  if (!source) return null;
  const copy: Clip = {
    ...source,
    id: uid('clip'),
    start: Math.max(0, newStart),
  };
  if (source.kind === 'midi') {
    copy.notes = (source.notes ?? []).map((note) => ({ ...note, id: uid('note') }));
  }
  clips.push(copy);
  return copy;
}
