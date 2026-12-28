/** PCM16 WAV encoding and waveform peak analysis. */

export function encodePcm16Wav(
  channels: Float32Array[],
  sampleRate: number,
): Blob {
  const numChannels = Math.max(1, channels.length);
  const frames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < numChannels; channel += 1) {
      const data = channels[channel];
      const sample = data ? data[frame] ?? 0 : 0;
      const clamped = Math.max(-1, Math.min(1, sample));
      const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, Math.round(int16), true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function encodeAudioBufferToWav(audioBuffer: AudioBuffer): Blob {
  const channels: Float32Array[] = [];
  for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
    channels.push(audioBuffer.getChannelData(channel));
  }
  return encodePcm16Wav(channels, audioBuffer.sampleRate);
}

export function computePeaks(
  channels: Float32Array[],
  bucketCount = 1024,
): number[] {
  const frames = channels[0]?.length ?? 0;
  const buckets = new Array<number>(bucketCount).fill(0);
  if (frames === 0 || channels.length === 0) return buckets;
  let globalPeak = 0;
  for (let i = 0; i < frames; i += 1) {
    let abs = 0;
    for (const channel of channels) {
      const value = Math.abs(channel[i] ?? 0);
      if (value > abs) abs = value;
    }
    if (abs > globalPeak) globalPeak = abs;
    const bucket = Math.min(bucketCount - 1, Math.floor((i / frames) * bucketCount));
    if (abs > buckets[bucket]) buckets[bucket] = abs;
  }
  if (globalPeak <= 0) return buckets;
  return buckets.map((value) => value / globalPeak);
}

export function computePeaksFromAudioBuffer(
  audioBuffer: AudioBuffer,
  bucketCount = 1024,
): number[] {
  const channels: Float32Array[] = [];
  for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
    channels.push(audioBuffer.getChannelData(channel));
  }
  return computePeaks(channels, bucketCount);
}
