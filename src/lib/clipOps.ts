import type { Clip } from '../types';
import { normalizeClipFades, uid } from './project';

const EPS = 0.005;

/** Splits a clip in place at timeline position `time`. Returns the new right-hand clip id. */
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
  const right: Clip = {
    ...clip,
    id: uid('clip'),
    start: time,
    duration: rightDuration,
    offset: clip.offset + leftDuration,
    fadeIn: 0,
    fadeOut: Math.min(clip.fadeOut, rightDuration),
  };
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
    } else if (coversStart) {
      // Cut the front of the clip.
      const delta = end - clipStart;
      clip.start = end;
      clip.offset += delta;
      clip.duration = clipEnd - end;
      clip.fadeIn = 0;
      normalizeClipFades(clip);
    } else if (coversEnd) {
      // Cut the tail of the clip.
      clip.duration = start - clipStart;
      clip.fadeOut = 0;
      normalizeClipFades(clip);
    } else {
      // Cut a hole in the middle: keep the left piece in place and insert a right piece.
      const leftDuration = start - clipStart;
      const rightDuration = clipEnd - end;
      const right: Clip = {
        ...clip,
        id: uid('clip'),
        start: end,
        duration: rightDuration,
        offset: clip.offset + (end - clipStart),
        fadeIn: 0,
        fadeOut: Math.min(clip.fadeOut, rightDuration),
      };
      clip.duration = leftDuration;
      clip.fadeOut = 0;
      normalizeClipFades(clip);
      normalizeClipFades(right);
      clips.splice(index + 1, 0, right);
    }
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
  clips.push(copy);
  return copy;
}
