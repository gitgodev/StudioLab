import { clamp } from '../lib/project';

/** Draws normalized waveform peaks into a canvas, sizing for devicePixelRatio. */
export function drawPeaks(
  canvas: HTMLCanvasElement | null,
  peaks: number[] | undefined,
  sourceDuration: number,
  offset: number,
  duration: number,
  width: number,
  height: number,
  color?: string,
  topPadding = 0,
): void {
  if (!canvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(1, width);
  const cssH = Math.max(1, height);
  const pixelW = Math.round(cssW * dpr);
  const pixelH = Math.round(cssH * dpr);
  if (canvas.width !== pixelW) canvas.width = pixelW;
  if (canvas.height !== pixelH) canvas.height = pixelH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  if (!peaks || peaks.length === 0 || sourceDuration <= 0 || duration <= 0) return;

  ctx.fillStyle =
    color ?? (getComputedStyle(canvas).color || 'rgba(255,255,255,0.78)');

  const usable = Math.max(4, cssH - topPadding - 4);
  const mid = topPadding + usable / 2;
  const amp = usable / 2;
  const startFrac = clamp(offset / sourceDuration, 0, 1);
  const endFrac = clamp((offset + duration) / sourceDuration, startFrac, 1);
  const columns = Math.max(1, Math.floor(cssW));

  for (let x = 0; x < columns; x += 1) {
    const t0 = startFrac + (x / columns) * (endFrac - startFrac);
    const t1 = startFrac + ((x + 1) / columns) * (endFrac - startFrac);
    let peak = 0;
    const i0 = Math.floor(t0 * peaks.length);
    const i1 = Math.max(i0 + 1, Math.ceil(t1 * peaks.length));
    for (let i = i0; i < i1 && i < peaks.length; i += 1) {
      if (peaks[i] > peak) peak = peaks[i];
    }
    const barHeight = Math.max(1, peak * amp * 2);
    ctx.fillRect(x, mid - barHeight / 2, 1, barHeight);
  }
}
