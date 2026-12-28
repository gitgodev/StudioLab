import type { Clip } from '../types';
import { clamp, dbToGain } from '../lib/project';

/**
 * Schedules a clip's gain envelope for a playback segment [segmentFrom, segmentTo)
 * in timeline seconds. The curve is anchored to the clip's own start/end, so
 * starting or looping in the middle of a fade resumes the correct gain value.
 */
export function scheduleClipEnvelope(
  param: AudioParam,
  clip: Clip,
  whenCtx: number,
  segmentFrom: number,
  segmentTo: number,
): void {
  if (segmentTo <= segmentFrom) return;

  const clipStart = clip.start;
  const clipEnd = clip.start + clip.duration;
  const base = dbToGain(clip.gainDb);
  const fadeIn = clamp(clip.fadeIn, 0, clip.duration);
  const fadeOut = clamp(clip.fadeOut, 0, Math.max(0, clip.duration - fadeIn));
  const fadeInEnd = clipStart + fadeIn;
  const fadeOutStart = clipEnd - fadeOut;

  const valueAt = (time: number): number => {
    if (fadeIn > 0 && time < fadeInEnd) {
      return base * clamp((time - clipStart) / fadeIn, 0, 1);
    }
    if (fadeOut > 0 && time > fadeOutStart) {
      return base * clamp((clipEnd - time) / fadeOut, 0, 1);
    }
    return base;
  };

  const at = (time: number) => whenCtx + Math.max(0, time - segmentFrom);

  param.setValueAtTime(valueAt(segmentFrom), whenCtx);

  const breakpoints: Array<{ time: number; value: number }> = [];
  if (fadeIn > 0 && fadeInEnd > segmentFrom && fadeInEnd < segmentTo) {
    breakpoints.push({ time: fadeInEnd, value: base });
  }
  if (fadeOut > 0) {
    if (fadeOutStart > segmentFrom && fadeOutStart < segmentTo) {
      breakpoints.push({ time: fadeOutStart, value: base });
    }
    if (clipEnd > segmentFrom && clipEnd <= segmentTo + 1e-6) {
      breakpoints.push({ time: Math.min(clipEnd, segmentTo), value: 0 });
    }
  }
  breakpoints.sort((a, b) => a.time - b.time);
  for (const point of breakpoints) {
    if (point.time <= segmentFrom + 1e-6) continue;
    param.linearRampToValueAtTime(point.value, at(point.time));
  }

  // Hold or finish the fade at the end of the scheduled segment.
  const endValue = valueAt(segmentTo);
  const endTime = at(segmentTo);
  if (breakpoints.length === 0 || endTime > at(breakpoints[breakpoints.length - 1].time) + 1e-6) {
    param.linearRampToValueAtTime(endValue, endTime);
  } else {
    // A breakpoint landed exactly on the segment end (e.g. the fade-out completing);
    // make sure the final value matches the envelope at that instant.
    param.setValueAtTime(endValue, endTime);
  }
}
