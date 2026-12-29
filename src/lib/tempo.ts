import type { Project, SnapDivision, TempoEvent } from '../types';

/** Minimal project shape needed for tempo/grid math (works with constant-tempo picks too). */
export type TempoProject = Pick<Project, 'bpm' | 'timeSigNum' | 'timeSigDen'> & {
  tempoEvents?: TempoEvent[];
};

export interface TempoSegment {
  start: number;
  end: number;
  bpm: number;
  startBeats: number;
}

export interface GridLine {
  time: number;
  kind: 'bar' | 'beat' | 'sub';
  /** One-based bar number at this position. */
  bar: number;
  /** Zero-based linear grid index (in grid steps). */
  index: number;
}

const EPS = 1e-6;

export function getBeatsPerBar(project: Pick<Project, 'timeSigNum' | 'timeSigDen'>): number {
  return project.timeSigNum * (4 / project.timeSigDen);
}

export function getDivisionBarFraction(division: SnapDivision): number {
  switch (division) {
    case 'bar':
      return 1;
    case '1/2':
      return 0.5;
    case '1/4':
      return 0.25;
    case '1/8':
      return 0.125;
    case '1/16':
      return 0.0625;
    default:
      return 0.25;
  }
}

/** Tempo changes after time zero, ordered, with invalid/start events filtered out. */
export function getTempoEventsSorted(project: TempoProject): TempoEvent[] {
  return (project.tempoEvents ?? [])
    .filter((event) => event.time > 0.0001 && Number.isFinite(event.bpm) && event.bpm > 0)
    .sort((a, b) => a.time - b.time);
}

export function getTempoSegments(project: TempoProject): TempoSegment[] {
  const segments: TempoSegment[] = [];
  let start = 0;
  let bpm = project.bpm;
  let startBeats = 0;
  for (const event of getTempoEventsSorted(project)) {
    if (event.time <= start + EPS) {
      bpm = event.bpm;
      continue;
    }
    segments.push({ start, end: event.time, bpm, startBeats });
    startBeats += ((event.time - start) * bpm) / 60;
    start = event.time;
    bpm = event.bpm;
  }
  segments.push({ start, end: Infinity, bpm, startBeats });
  return segments;
}

export function getTempoAt(project: TempoProject, time: number): number {
  let bpm = project.bpm;
  for (const event of getTempoEventsSorted(project)) {
    if (event.time <= time + 1e-9) bpm = event.bpm;
    else break;
  }
  return bpm;
}

/** Converts timeline seconds to total quarter-note beats (integrated across the tempo map). */
export function secondsToBeats(project: TempoProject, seconds: number): number {
  if (seconds <= 0) return (seconds * project.bpm) / 60;
  let total = 0;
  let previousTime = 0;
  let bpm = project.bpm;
  for (const event of getTempoEventsSorted(project)) {
    if (event.time > seconds) break;
    total += ((event.time - previousTime) * bpm) / 60;
    previousTime = event.time;
    bpm = event.bpm;
  }
  return total + ((seconds - previousTime) * bpm) / 60;
}

/** Converts total quarter-note beats to timeline seconds across the tempo map. */
export function beatsToSeconds(project: TempoProject, beats: number): number {
  if (beats <= 0) return (beats * 60) / project.bpm;
  let remaining = beats;
  let previousTime = 0;
  let bpm = project.bpm;
  for (const event of getTempoEventsSorted(project)) {
    const span = event.time - previousTime;
    const spanBeats = (span * bpm) / 60;
    if (remaining <= spanBeats + EPS) {
      return previousTime + (remaining * 60) / bpm;
    }
    remaining -= spanBeats;
    previousTime = event.time;
    bpm = event.bpm;
  }
  return previousTime + (remaining * 60) / bpm;
}

/** Returns the local width of one snap-grid step at a timeline position. */
export function getGridStepAt(
  project: TempoProject,
  time: number,
  division: SnapDivision,
): number {
  const gridBeats = getBeatsPerBar(project) * getDivisionBarFraction(division);
  const bpm = getTempoAt(project, Math.max(0, time));
  return (gridBeats * 60) / bpm;
}

/** Snaps to the nearest musical grid line (handles tempo-map segments). */
export function snapToGrid(project: TempoProject, time: number, division: SnapDivision): number {
  const gridBeats = getBeatsPerBar(project) * getDivisionBarFraction(division);
  const totalBeats = secondsToBeats(project, Math.max(0, time));
  const snappedBeats = Math.round(totalBeats / gridBeats) * gridBeats;
  return Math.max(0, beatsToSeconds(project, snappedBeats));
}

/** Rounds up to the next grid boundary at or after `time`. */
export function snapUpToGrid(project: TempoProject, time: number, division: SnapDivision): number {
  const gridBeats = getBeatsPerBar(project) * getDivisionBarFraction(division);
  const totalBeats = secondsToBeats(project, Math.max(0, time));
  const snappedBeats = Math.ceil(totalBeats / gridBeats - 1e-7) * gridBeats;
  return Math.max(0, beatsToSeconds(project, snappedBeats));
}

export function formatMusicalPosition(
  project: TempoProject,
  seconds: number,
): { bar: number; beat: number; tick: number; totalBeats: number } {
  const totalBeats = secondsToBeats(project, Math.max(0, seconds));
  const beatsPerBar = getBeatsPerBar(project);
  const barIndex = Math.floor(totalBeats / beatsPerBar + 1e-9);
  const inBar = Math.max(0, totalBeats - barIndex * beatsPerBar);
  const beatIndex = Math.floor(inBar + 1e-9);
  const fraction = Math.max(0, inBar - beatIndex);
  return {
    bar: barIndex + 1,
    beat: beatIndex + 1,
    tick: Math.min(959, Math.floor(fraction * 960 + 1e-7)),
    totalBeats,
  };
}

/**
 * Grid lines between two timeline positions. Bar and beat lines are anchored
 * to absolute musical time, so they stay correct after tempo changes.
 */
export function getGridLines(
  project: TempoProject,
  startSeconds: number,
  endSeconds: number,
  division: SnapDivision,
  includeSubdivisions = true,
): GridLine[] {
  const beatsPerBar = getBeatsPerBar(project);
  const gridBeats = beatsPerBar * getDivisionBarFraction(division);
  if (!(gridBeats > 0) || endSeconds < startSeconds) return [];
  const startBeat = secondsToBeats(project, Math.max(0, startSeconds));
  const endBeat = secondsToBeats(project, Math.max(0, endSeconds));
  let index = Math.max(0, Math.floor(startBeat / gridBeats + 1e-7));
  const lines: GridLine[] = [];
  let guard = 0;
  while (guard < 20000) {
    guard += 1;
    const beat = index * gridBeats;
    if (beat > endBeat + 1e-5) break;
    const time = beatsToSeconds(project, beat);
    if (time > endSeconds + 1e-5) break;
    const barRatio = beat / beatsPerBar;
    const isBar = Math.abs(barRatio - Math.round(barRatio)) < 1e-5;
    const isBeat = Math.abs(beat - Math.round(beat)) < 1e-5;
    const kind: GridLine['kind'] = isBar ? 'bar' : isBeat ? 'beat' : 'sub';
    if (time >= startSeconds - 1e-5 && (kind !== 'sub' || includeSubdivisions)) {
      lines.push({
        time,
        kind,
        bar: Math.floor(barRatio + 1e-6) + 1,
        index,
      });
    }
    index += 1;
  }
  return lines;
}

/** Bar starts within [0, endSeconds). */
export function getBars(project: TempoProject, endSeconds: number): GridLine[] {
  return getGridLines(project, 0, endSeconds, 'bar', true);
}

/** Quarter-note beat lines (plus bar lines) inside a playback window, for the metronome. */
export function getBeatEvents(
  project: TempoProject,
  startSeconds: number,
  endSeconds: number,
): Array<{ time: number; accent: boolean; beatIndex: number }> {
  const beatsPerBar = getBeatsPerBar(project);
  const startBeat = Math.max(0, Math.floor(secondsToBeats(project, startSeconds) + 1e-7));
  const endBeat = secondsToBeats(project, endSeconds);
  const events: Array<{ time: number; accent: boolean; beatIndex: number }> = [];
  let index = startBeat;
  let guard = 0;
  while (index <= endBeat + 1e-5 && guard < 5000) {
    guard += 1;
    const time = beatsToSeconds(project, index);
    if (time >= endSeconds - 1e-5) break;
    if (time >= startSeconds - 1e-4) {
      const ratio = index / beatsPerBar;
      events.push({
        time,
        accent: Math.abs(ratio - Math.round(ratio)) < 1e-5,
        beatIndex: index,
      });
    }
    index += 1;
  }
  return events;
}
