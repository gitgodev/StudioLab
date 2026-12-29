import { describe, expect, it } from 'vitest';
import {
  createDefaultReturns,
  createInstrumentTrack,
  createMidiClip,
  DEFAULT_RETURN_IDS,
  migrateProject,
} from './project';
import type { Project } from '../types';

/** A minimal v1 (pre-MIDI/sends/VCA) project as it might exist in IndexedDB. */
function legacyProject(): Project {
  return {
    id: 'old',
    schemaVersion: 1,
    title: 'Legacy Song',
    bpm: 100,
    timeSigNum: 4,
    timeSigDen: 4,
    key: 'C major',
    tracks: [
      {
        id: 'trk-old',
        name: 'Guitar',
        type: 'audio',
        color: '#f6b44c',
        gainDb: -1,
        pan: 0.2,
        muted: false,
        soloed: false,
        armed: false,
        output: 'master',
        effects: {
          eqEnabled: true,
          eqLowDb: 2,
          eqMidDb: 0,
          eqHighDb: 1,
          compEnabled: false,
          compThresholdDb: -18,
          compRatio: 4,
        },
        playlists: [
          {
            id: 'pl-old',
            name: 'Main',
            clips: [
              {
                id: 'clip-old',
                kind: undefined as unknown as 'audio',
                assetId: 'asset-old',
                name: 'Take',
                start: 0,
                duration: 5,
                offset: 1,
                gainDb: 0,
                fadeIn: 0.1,
                fadeOut: 0.2,
              },
            ],
          },
        ],
        activePlaylistId: 'pl-old',
        automation: [],
        instrument: undefined,
        sends: undefined as never,
        vcaGroupId: null,
      },
    ],
    buses: [{ id: 'bus-a', name: 'Bus A', gainDb: 0 }],
    returns: undefined as never,
    vcas: undefined as never,
    assets: [
      {
        id: 'asset-old',
        name: 'Guitar.wav',
        mimeType: 'audio/wav',
        duration: 10,
        sampleRate: 44100,
        channels: 1,
        peaks: [0.5],
      },
    ],
    markers: [],
    cycle: { enabled: false, start: 0, end: 0 },
    master: { gainDb: -2, limiter: true },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  } as unknown as Project;
}

describe('migrateProject', () => {
  it('upgrades a v1 project without losing existing audio material', () => {
    const migrated = migrateProject(legacyProject());
    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.tempoEvents).toEqual([]);
    expect(migrated.title).toBe('Legacy Song');
    expect(migrated.buses).toHaveLength(1);
    expect(migrated.returns.map((ret) => ret.effect)).toEqual(['reverb', 'delay']);
    expect(migrated.vcas).toEqual([]);
    const track = migrated.tracks[0];
    expect(track.type).toBe('audio');
    expect(track.instrument).toBeUndefined();
    expect(track.effects.eqLowDb).toBe(2);
    expect(track.sends).toHaveLength(2);
    expect(track.sends.map((send) => send.returnId)).toEqual([
      DEFAULT_RETURN_IDS.reverb,
      DEFAULT_RETURN_IDS.delay,
    ]);
    expect(track.sends.every((send) => send.gainDb === -60)).toBe(true);
    expect(track.vcaGroupId).toBeNull();
    const clip = track.playlists[0].clips[0];
    expect(clip.kind).toBe('audio');
    expect(clip.assetId).toBe('asset-old');
    expect(clip.duration).toBe(5);
    expect(clip.fadeIn).toBe(0.1);
    expect(migrated.master.gainDb).toBe(-2);
  });

  it('preserves default factory send slots and returns cleanly', () => {
    const returns = createDefaultReturns();
    expect(returns.map((ret) => ret.name)).toEqual(['Reverb', 'Delay']);
    const delay = returns.find((ret) => ret.effect === 'delay')!;
    expect(delay.params.feedback).toBeGreaterThan(0);
  });

  it('seeds new instrument tracks and MIDI clips with usable defaults', () => {
    const track = createInstrumentTrack(1, 'lead', 'Lead');
    expect(track.type).toBe('instrument');
    expect(track.instrument?.type).toBe('lead');
    expect(track.instrument?.cutoff).toBeGreaterThan(500);
    expect(track.sends).toHaveLength(2);
    expect(track.vcaGroupId).toBeNull();

    const clip = createMidiClip('Riff', 2, 4);
    expect(clip.kind).toBe('midi');
    expect(clip.assetId).toBeUndefined();
    expect(clip.notes).toEqual([]);
    expect(clip.start).toBe(2);
    expect(clip.duration).toBe(4);
  });
});
