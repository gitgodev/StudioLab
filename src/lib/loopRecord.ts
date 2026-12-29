export interface LoopRecordSegment {
  /** Start sample offset inside the continuous recorded buffer (seconds). */
  bufferStart: number;
  bufferEnd: number;
  /** Where this pass's clip starts on the timeline (seconds). */
  timelineStart: number;
  duration: number;
}

/**
 * Splits a continuous loop-recording buffer into one segment per loop pass.
 * The first pass runs from `startPos` to the cycle end (a partial pass when
 * recording starts inside or before the loop); every later pass is a full loop.
 */
export function planLoopRecordSegments(
  bufferDuration: number,
  startPos: number,
  cycle: { start: number; end: number },
  maxSegments = 32,
): LoopRecordSegment[] {
  const loopLength = cycle.end - cycle.start;
  if (!(loopLength > 0.05) || !(bufferDuration > 0.05) || maxSegments < 1) return [];
  let firstStart = Math.max(0, startPos);
  if (firstStart >= cycle.end - 0.02) firstStart = cycle.start;
  const firstLength = Math.max(0.02, cycle.end - firstStart);

  const segments: LoopRecordSegment[] = [];
  let bufferCursor = 0;
  let first = true;
  while (
    segments.length < maxSegments &&
    bufferDuration - bufferCursor > 0.05
  ) {
    const wanted = first ? firstLength : loopLength;
    const remaining = bufferDuration - bufferCursor;
    const take = Math.min(wanted, remaining);
    if (take >= 0.1) {
      segments.push({
        bufferStart: bufferCursor,
        bufferEnd: bufferCursor + take,
        timelineStart: first ? firstStart : cycle.start,
        duration: take,
      });
    }
    bufferCursor += take;
    first = false;
    // Stopped partway through a pass: nothing more to split.
    if (take < wanted - 0.001) break;
  }
  return segments;
}

/** Copies a time slice out of a decoded AudioBuffer into a new AudioBuffer. */
export function sliceAudioBuffer(
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  startSeconds: number,
  endSeconds: number,
): AudioBuffer {
  const sr = buffer.sampleRate;
  const startFrame = Math.max(0, Math.floor(startSeconds * sr));
  const endFrame = Math.min(buffer.length, Math.ceil(endSeconds * sr));
  const frames = Math.max(1, endFrame - startFrame);
  const output = ctx.createBuffer(buffer.numberOfChannels, frames, sr);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const source = buffer.getChannelData(channel);
    output.getChannelData(channel).set(source.subarray(startFrame, startFrame + frames));
  }
  return output;
}
