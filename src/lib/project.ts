import {
  DEFAULT_KEY,
  TRACK_COLORS,
  type Asset,
  type AutomationPoint,
  type Bus,
  type Clip,
  type EditMode,
  type Playlist,
  type Project,
  type ProjectSummary,
  type SelectedClip,
  type SnapDivision,
  type Track,
  type TrackEffects,
} from '../types';

export function uid(prefix = 'id'): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${random}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function dbToGain(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number): number {
  if (gain <= 0) return -60;
  return 20 * Math.log10(gain);
}

export function formatDb(db: number): string {
  if (db <= -59.95) return '-∞ dB';
  const rounded = Math.round(db * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} dB`;
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function getBeatSeconds(project: Pick<Project, 'bpm'>): number {
  return 60 / project.bpm;
}

export function getBarSeconds(
  project: Pick<Project, 'bpm' | 'timeSigNum' | 'timeSigDen'>,
): number {
  return getBeatSeconds(project) * project.timeSigNum * (4 / project.timeSigDen);
}

export function getGridSeconds(
  project: Pick<Project, 'bpm' | 'timeSigNum' | 'timeSigDen'>,
  division: SnapDivision,
): number {
  const bar = getBarSeconds(project);
  switch (division) {
    case 'bar':
      return bar;
    case '1/2':
      return bar / 2;
    case '1/4':
      return bar / 4;
    case '1/8':
      return bar / 8;
    case '1/16':
      return bar / 16;
    default:
      return bar / 4;
  }
}

export const SNAP_LABELS: Record<SnapDivision, string> = {
  bar: '1 Bar',
  '1/2': '1/2 Note',
  '1/4': '1/4 Note',
  '1/8': '1/8 Note',
  '1/16': '1/16 Note',
};

export function snapTime(
  project: Pick<Project, 'bpm' | 'timeSigNum' | 'timeSigDen'>,
  time: number,
  editMode: EditMode,
  division: SnapDivision,
): number {
  if (editMode !== 'grid') return Math.max(0, time);
  const grid = getGridSeconds(project, division);
  return Math.max(0, Math.round(time / grid) * grid);
}

export function formatBarsBeats(
  project: Pick<Project, 'bpm' | 'timeSigNum' | 'timeSigDen'>,
  time: number,
): string {
  const safe = Math.max(0, time);
  const barSec = getBarSeconds(project);
  const beatSec = getBeatSeconds(project);
  const bar = Math.floor(safe / barSec) + 1;
  const inBar = safe % barSec;
  const beat = Math.floor(inBar / beatSec) + 1;
  const tick = Math.floor(((inBar % beatSec) / beatSec) * 960);
  return `${String(bar).padStart(3, '0')}|${beat}|${String(tick).padStart(3, '0')}`;
}

export function getActivePlaylist(track: Track): Playlist {
  return (
    track.playlists.find((playlist) => playlist.id === track.activePlaylistId) ??
    track.playlists[0]
  );
}

export function getArrangementEnd(project: Project): number {
  let end = 0;
  for (const track of project.tracks) {
    const playlist = getActivePlaylist(track);
    if (!playlist) continue;
    for (const clip of playlist.clips) {
      end = Math.max(end, clip.start + clip.duration);
    }
  }
  return end;
}

export function getTimelineDuration(project: Project): number {
  const barSec = getBarSeconds(project);
  const maxTime = Math.max(
    getArrangementEnd(project),
    project.cycle.enabled ? project.cycle.end : 0,
    16 * barSec,
  );
  const bars = Math.ceil(maxTime / barSec) + 4;
  return bars * barSec;
}

export function findClip(
  project: Project,
  selected: SelectedClip | null,
): { track: Track; playlist: Playlist; clip: Clip } | null {
  if (!selected) return null;
  const track = project.tracks.find((t) => t.id === selected.trackId);
  if (!track) return null;
  const playlist = track.playlists.find((p) => p.id === selected.playlistId);
  if (!playlist) return null;
  const clip = playlist.clips.find((c) => c.id === selected.clipId);
  if (!clip) return null;
  return { track, playlist, clip };
}

export function findAsset(project: Project, assetId: string): Asset | undefined {
  return project.assets.find((asset) => asset.id === assetId);
}

export function findClipAtTime(
  project: Project,
  trackId: string,
  time: number,
): Clip | null {
  const track = project.tracks.find((t) => t.id === trackId);
  if (!track) return null;
  const playlist = getActivePlaylist(track);
  return (
    playlist.clips.find(
      (clip) => time >= clip.start && time <= clip.start + clip.duration,
    ) ?? null
  );
}

export function getAutomationValueAt(
  points: AutomationPoint[],
  time: number,
): number {
  if (points.length === 0) return 0;
  const sorted = [...points].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) return sorted[0].gainDb;
  const last = sorted[sorted.length - 1];
  if (time >= last.time) return last.gainDb;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time;
      if (span <= 0) return b.gainDb;
      const t = (time - a.time) / span;
      return a.gainDb + (b.gainDb - a.gainDb) * t;
    }
  }
  return last.gainDb;
}

export function defaultEffects(): TrackEffects {
  return {
    eqEnabled: false,
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0,
    compEnabled: false,
    compThresholdDb: -18,
    compRatio: 4,
  };
}

export function createPlaylist(name = 'Main'): Playlist {
  return { id: uid('pl'), name, clips: [] };
}

export function createTrack(
  index: number,
  name?: string,
  color?: string,
  overrides: Partial<Track> = {},
): Track {
  const playlist = createPlaylist('Main');
  return {
    id: uid('trk'),
    name: name ?? `Audio ${index}`,
    type: 'audio',
    color: color ?? TRACK_COLORS[(index - 1) % TRACK_COLORS.length],
    gainDb: 0,
    pan: 0,
    muted: false,
    soloed: false,
    armed: false,
    output: 'master',
    effects: defaultEffects(),
    playlists: [playlist],
    activePlaylistId: playlist.id,
    automation: [],
    ...overrides,
  };
}

export function createDefaultBuses(): Bus[] {
  return [
    { id: 'bus-a', name: 'Bus A', gainDb: 0 },
    { id: 'bus-b', name: 'Bus B', gainDb: 0 },
  ];
}

export function createEmptyProject(title = 'Untitled Session'): Project {
  const now = new Date().toISOString();
  const firstTrack = createTrack(1, 'Audio 1');
  return {
    id: uid('prj'),
    schemaVersion: 1,
    title,
    bpm: 92,
    timeSigNum: 4,
    timeSigDen: 4,
    key: DEFAULT_KEY,
    tracks: [firstTrack],
    buses: createDefaultBuses(),
    assets: [],
    markers: [],
    cycle: { enabled: false, start: 0, end: 0 },
    master: { gainDb: 0, limiter: true },
    createdAt: now,
    updatedAt: now,
  };
}

export function summarizeProject(project: Project): ProjectSummary {
  const clipCount = project.tracks.reduce(
    (sum, track) => sum + getActivePlaylist(track).clips.length,
    0,
  );
  return {
    id: project.id,
    title: project.title,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    isDemo: project.isDemo,
    trackCount: project.tracks.length,
    clipCount,
  };
}

export function normalizeClipFades(clip: Clip): void {
  const maxTotal = Math.max(0, clip.duration);
  clip.fadeIn = clamp(clip.fadeIn, 0, maxTotal);
  clip.fadeOut = clamp(clip.fadeOut, 0, Math.max(0, maxTotal - clip.fadeIn));
}
