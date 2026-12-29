export type Tool = 'select' | 'grab' | 'trim' | 'range' | 'split';

export type EditMode = 'slip' | 'grid' | 'shuffle' | 'spot';

export type BottomPanel = 'mixer' | 'pianoRoll' | 'comp';

export type SnapDivision = 'bar' | '1/2' | '1/4' | '1/8' | '1/16';

export type TimeDisplay = 'time' | 'bars';

export type RightTab = 'inspector' | 'markers' | 'shortcuts';

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

export type Theme = 'dark' | 'light';

export type InstrumentType = 'keys' | 'bass' | 'lead' | 'drums';

export interface InstrumentSettings {
  type: InstrumentType;
  gainDb: number;
  /** Amplitude attack in seconds. */
  attack: number;
  /** Amplitude release in seconds. */
  release: number;
  /** Low-pass filter cutoff in Hz. */
  cutoff: number;
}

export interface MidiNote {
  id: string;
  pitch: number;
  velocity: number;
  /** Seconds relative to the clip's timeline start. */
  start: number;
  /** Length in seconds. */
  duration: number;
}

export interface Clip {
  id: string;
  kind: 'audio' | 'midi';
  /** Audio clips reference an asset; MIDI clips leave this undefined. */
  assetId?: string;
  name: string;
  /** Timeline start time in seconds. */
  start: number;
  /** Length on the timeline in seconds. */
  duration: number;
  /** Offset into the source asset in seconds (audio clips only). */
  offset: number;
  gainDb: number;
  fadeIn: number;
  fadeOut: number;
  /** MIDI notes for instrument clips (seconds relative to clip start). */
  notes?: MidiNote[];
}

export interface TrackSend {
  id: string;
  returnId: string;
  /** Send level in dB; -60 means off. */
  gainDb: number;
  /** Tap point: after inserts/compressor (pre) or after fader/pan (post). */
  preFader: boolean;
}

export type ReturnEffect = 'reverb' | 'delay';

export interface ReturnTrack {
  id: string;
  name: string;
  gainDb: number;
  effect: ReturnEffect;
  params: {
    delayTime: number;
    feedback: number;
  };
}

export interface VcaGroup {
  id: string;
  name: string;
  gainDb: number;
}

export interface TempoEvent {
  id: string;
  /** Timeline position in seconds where this tempo takes effect (must be > 0). */
  time: number;
  bpm: number;
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface SpotTarget {
  trackId: string;
  playlistId: string;
  clipId: string;
  clipName: string;
}

export const PIANO_MIN_PITCH = 36;
export const PIANO_MAX_PITCH = 84;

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
  type: 'audio' | 'instrument';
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
  /** Instrument settings (only for instrument tracks). */
  instrument?: InstrumentSettings;
  /** Post/pre-fader sends to the effect returns (one slot per default return). */
  sends: TrackSend[];
  /** Optional VCA group controlling this track's gain. */
  vcaGroupId: string | null;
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
  /** Fixed auxiliary effects fed by track sends. */
  returns: ReturnTrack[];
  /** VCA master faders that offset groups of tracks. */
  vcas: VcaGroup[];
  /** Tempo changes after time zero (project.bpm is the tempo at 0). */
  tempoEvents: TempoEvent[];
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
