import type { Clip, Playlist } from '../types';
import { clearRange, sliceNotes } from './clipOps';
import { normalizeClipFades, uid } from './project';

/** Packs clips end-to-end from time zero, ordered by their current start. */
export function repackClips(clips: Clip[]): void {
  clips.sort((a, b) => a.start - b.start);
  let cursor = 0;
  for (const clip of clips) {
    clip.start = cursor;
    cursor += clip.duration;
  }
}

/**
 * Shuffle-mode move: removes the clip and reinserts it into the target playlist
 * at the position nearest `insertTime`, then repacks both playlists with no gaps.
 */
export function shuffleMoveClip(
  source: Playlist,
  target: Playlist,
  clipId: string,
  insertTime: number,
): string | null {
  repackClips(source.clips);
  const samePlaylist = source.id === target.id;
  if (!samePlaylist) repackClips(target.clips);

  const index = source.clips.findIndex((clip) => clip.id === clipId);
  if (index < 0) return null;
  const [clip] = source.clips.splice(index, 1);
  if (!samePlaylist) repackClips(source.clips);
  repackClips(target.clips);

  let insertIndex = target.clips.findIndex(
    (item) => insertTime < item.start + item.duration / 2,
  );
  if (insertIndex < 0) insertIndex = target.clips.length;
  // Give the removed clip a start consistent with its new slot before repacking;
  // otherwise its stale start would sort it back toward its old position.
  if (insertIndex === 0) {
    clip.start = -1;
  } else {
    const previous = target.clips[insertIndex - 1];
    clip.start = previous.start + previous.duration;
  }
  target.clips.splice(insertIndex, 0, clip);
  repackClips(target.clips);
  return clip.id;
}

/**
 * Take comping: replaces the comp playlist's [start, end) range with the
 * overlapping material from `source`, creating new clips that reference the
 * same audio assets or MIDI notes (non-destructive).
 */
export function compRangeFromPlaylist(
  source: Playlist,
  comp: Playlist,
  start: number,
  end: number,
): number {
  if (end - start <= 0.005) return 0;
  clearRange(comp.clips, start, end);
  let copied = 0;
  const sourceClips = [...source.clips];
  for (const clip of sourceClips) {
    const clipStart = clip.start;
    const clipEnd = clip.start + clip.duration;
    const pieceStart = Math.max(start, clipStart);
    const pieceEnd = Math.min(end, clipEnd);
    if (pieceEnd - pieceStart <= 0.005) continue;

    const piece: Clip = {
      ...clip,
      id: uid('clip'),
      start: pieceStart,
      duration: pieceEnd - pieceStart,
      fadeIn: pieceStart > clipStart + 0.005 ? 0 : clip.fadeIn,
      fadeOut: pieceEnd < clipEnd - 0.005 ? 0 : clip.fadeOut,
    };
    if (clip.kind === 'midi') {
      piece.offset = 0;
      piece.notes = sliceNotes(
        clip.notes,
        pieceStart - clipStart,
        pieceEnd - clipStart,
      );
      piece.fadeIn = 0;
      piece.fadeOut = 0;
    } else {
      const delta = pieceStart - clipStart;
      piece.offset = (clip.offset ?? 0) + delta;
      delete piece.notes;
    }
    normalizeClipFades(piece);
    comp.clips.push(piece);
    copied += 1;
  }
  comp.clips.sort((a, b) => a.start - b.start);
  return copied;
}
