export type Tool = 'select' | 'grab' | 'trim' | 'range' | 'split';

export type EditMode = 'slip' | 'grid';

export type SnapDivision = 'bar' | '1/2' | '1/4' | '1/8' | '1/16';

export type TimeDisplay = 'time' | 'bars';

export type RightTab = 'inspector' | 'markers' | 'shortcuts';

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

export type Theme = 'dark' | 'light';

export interface Clip {
  id: string;
  assetId: string;
  name: string;
  /** Timeline start time in seconds. */
  start: number;
  /** Length on the timeline in seconds. */
  duration: number;
  /** Offset into the source asset in seconds. */
  offset: number;
  gainDb: number;
  fadeIn: number;
  fadeOut: number;
}

export interface Playlist {
  id: string;
  name: string;
  clips: Clip[];
}

export interface TrackEffects {
  eqEnabled: boolean;
  eqLowDb: number;
  eqMidDb: number;
  eqHighDb: number;
  compEnabled: boolean;
  compThresholdDb: number;
  compRatio: number;
}

export interface AutomationPoint {
  id: string;
  time: number;
  gainDb: number;
}

export interface Track {
  id: string;
  name: string;
  type: 'audio';
  color: string;
  gainDb: number;
  pan: number;
  muted: boolean;
  soloed: boolean;
  armed: boolean;
  /** 'master' or a bus id. */
  output: string;
  effects: TrackEffects;
  playlists: Playlist[];
  activePlaylistId: string;
  automation: AutomationPoint[];
}

export interface Bus {
  id: string;
  name: string;
  gainDb: number;
}

export interface Asset {
  id: string;
  name: string;
  mimeType: string;
  duration: number;
  sampleRate: number;
  channels: number;
  /** Precomputed normalized waveform peaks (0..1). */
  peaks: number[];
}

export interface Marker {
  id: string;
  time: number;
  name: string;
  color: string;
}

export interface CycleRegion {
  enabled: boolean;
  start: number;
  end: number;
}

export interface MasterSettings {
  gainDb: number;
  limiter: boolean;
}

export interface Project {
  id: string;
  schemaVersion: number;
  title: string;
  bpm: number;
  timeSigNum: number;
  timeSigDen: number;
  key: string;
  tracks: Track[];
  buses: Bus[];
  assets: Asset[];
  markers: Marker[];
  cycle: CycleRegion;
  master: MasterSettings;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  updatedAt: string;
  createdAt: string;
  isDemo?: boolean;
  trackCount: number;
  clipCount: number;
}

export interface SelectedClip {
  trackId: string;
  playlistId: string;
  clipId: string;
}

export interface RangeSelection {
  start: number;
  end: number;
  trackId: string | null;
}

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'error' | 'success';
}

export interface MeterLevel {
  peak: number;
  rms: number;
}

export const TRACK_COLORS = [
  '#f6b44c',
  '#ff7a6b',
  '#b08cff',
  '#5fb7ff',
  '#5fd6b4',
  '#ff7ac8',
];

export const DEFAULT_KEY = 'A minor';
