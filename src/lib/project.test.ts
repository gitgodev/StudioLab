import { describe, expect, it } from 'vitest';
import {
  createEmptyProject,
  createPlaylist,
  createTrack,
  formatBarsBeats,
  getArrangementEnd,
  getAutomationValueAt,
  getBarSeconds,
  getGridSeconds,
  getTimelineDuration,
  snapTime,
  summarizeProject,
} from './project';
import type { Clip, Project } from '../types';

const clip = (start: number, duration: number): Clip => ({
  id: Math.random().toString(36),
  kind: 'audio',
  assetId: 'asset',
  name: 'Clip',
  start,
  duration,
  offset: 0,
  gainDb: 0,
  fadeIn: 0,
  fadeOut: 0,
});

describe('musical time helpers', () => {
  const project = { bpm: 120, timeSigNum: 4, timeSigDen: 4 };

  it('computes beat, bar, and grid lengths', () => {
    expect(getBarSeconds(project)).toBe(2);
    expect(getGridSeconds(project, 'bar')).toBe(2);
    expect(getGridSeconds(project, '1/2')).toBe(1);
    expect(getGridSeconds(project, '1/4')).toBe(0.5);
    expect(getGridSeconds(project, '1/8')).toBe(0.25);
    expect(getGridSeconds(project, '1/16')).toBe(0.125);
  });

  it('handles compound and odd meters', () => {
    expect(getBarSeconds({ bpm: 120, timeSigNum: 6, timeSigDen: 8 })).toBe(1.5);
    expect(getBarSeconds({ bpm: 120, timeSigNum: 3, timeSigDen: 4 })).toBe(1.5);
    expect(getBarSeconds({ bpm: 120, timeSigNum: 5, timeSigDen: 4 })).toBe(2.5);
  });

  it('snaps in Grid mode and leaves timing free in Slip mode', () => {
    expect(snapTime(project, 0.74, 'grid', '1/4')).toBe(0.5);
    expect(snapTime(project, 0.76, 'grid', '1/4')).toBe(1);
    expect(snapTime(project, 0.74, 'slip', '1/4')).toBe(0.74);
    expect(snapTime(project, -3, 'grid', '1/4')).toBe(0);
  });

  it('formats bars, beats, and ticks', () => {
    expect(formatBarsBeats(project, 0)).toBe('001|1|000');
    expect(formatBarsBeats(project, 2)).toBe('002|1|000');
    expect(formatBarsBeats(project, 2 + 0.5)).toBe('002|2|000');
    expect(formatBarsBeats(project, 0.25)).toBe('001|1|480');
  });
});

describe('project arrangement helpers', () => {
  it('creates a usable default project', () => {
    const project = createEmptyProject('Test');
    expect(project.title).toBe('Test');
    expect(project.tracks).toHaveLength(1);
    expect(project.tracks[0].name).toBe('Audio 1');
    expect(project.tracks[0].playlists).toHaveLength(1);
    expect(project.tracks[0].activePlaylistId).toBe(project.tracks[0].playlists[0].id);
    expect(project.buses.map((bus) => bus.name)).toEqual(['Bus A', 'Bus B']);
    expect(project.master.limiter).toBe(true);
    expect(project.cycle.enabled).toBe(false);
  });

  it('measures arrangement length from active playlists only', () => {
    const active = createPlaylist('Main');
    const alternate = createPlaylist('Alt');
    active.clips.push(clip(0, 4), clip(8, 2));
    alternate.clips.push(clip(0, 100));
    const track = createTrack(1, 'Audio 1', undefined, {
      playlists: [active, alternate],
      activePlaylistId: active.id,
    });
    const project: Project = { ...createEmptyProject('Test'), tracks: [track] };
    expect(getArrangementEnd(project)).toBe(10);

    track.activePlaylistId = alternate.id;
    expect(getArrangementEnd(project)).toBe(100);
  });

  it('extends the timeline beyond the arrangement', () => {
    const project = createEmptyProject('Test');
    const duration = getTimelineDuration(project);
    const bar = getBarSeconds(project);
    expect(duration).toBeGreaterThanOrEqual(20 * bar);
    expect(Math.abs(duration / bar - Math.round(duration / bar))).toBeLessThan(1e-9);
  });

  it('summarizes active clip counts', () => {
    const track = createTrack(1, 'Drums');
    track.playlists[0].clips.push(clip(0, 2), clip(2, 2));
    const idle = createPlaylist('Unused');
    idle.clips.push(clip(0, 10));
    track.playlists.push(idle);
    const project: Project = { ...createEmptyProject('Test'), tracks: [track] };
    const summary = summarizeProject(project);
    expect(summary.trackCount).toBe(1);
    expect(summary.clipCount).toBe(2);
  });
});

describe('volume automation interpolation', () => {
  it('holds edge values and interpolates between points', () => {
    const points = [
      { id: 'b', time: 4, gainDb: 0 },
      { id: 'a', time: 0, gainDb: -12 },
      { id: 'c', time: 8, gainDb: -6 },
    ];
    expect(getAutomationValueAt([], 2)).toBe(0);
    expect(getAutomationValueAt(points, -5)).toBe(-12);
    expect(getAutomationValueAt(points, 2)).toBeCloseTo(-6, 5);
    expect(getAutomationValueAt(points, 6)).toBeCloseTo(-3, 5);
    expect(getAutomationValueAt(points, 20)).toBe(-6);
  });
});
