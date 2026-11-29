import type { Glyph } from './sessionControls';

/**
 * The symbols on the taskbar thumbnail buttons, drawn in code rather than
 * shipped as image files: a few solid shapes, so each pixel is the share of
 * its area the shape covers (sampled on a grid), giving smooth edges at any
 * size.
 */

type Shape = (x: number, y: number) => boolean;

const rect =
  (x0: number, y0: number, x1: number, y1: number): Shape =>
  (x, y) =>
    x >= x0 && x <= x1 && y >= y0 && y <= y1;

/** A triangle pointing right: its left edge from y0 to y1 at x0, its tip at (x1, middle). */
const playTriangle =
  (x0: number, y0: number, x1: number, y1: number): Shape =>
  (x, y) => {
    if (x < x0 || x > x1) return false;
    const half = ((y1 - y0) / 2) * (1 - (x - x0) / (x1 - x0));
    const middle = (y0 + y1) / 2;
    return y >= middle - half && y <= middle + half;
  };

const either =
  (...shapes: Shape[]): Shape =>
  (x, y) =>
    shapes.some((shape) => shape(x, y));

/** Each glyph in a unit square, with room around it as Windows' own buttons have. */
const SHAPES: Record<Glyph, Shape> = {
  play: playTriangle(0.3, 0.2, 0.8, 0.8),
  pause: either(rect(0.27, 0.2, 0.43, 0.8), rect(0.57, 0.2, 0.73, 0.8)),
  next: either(playTriangle(0.22, 0.2, 0.62, 0.8), rect(0.64, 0.2, 0.78, 0.8)),
  stop: rect(0.25, 0.25, 0.75, 0.75),
};

const SAMPLES = 4;

/**
 * The glyph as a `size`×`size` bitmap in Electron's raw format (BGRA,
 * premultiplied alpha), in the colour `rgb`.
 */
export function glyphBitmap(glyph: Glyph, size: number, rgb: [number, number, number]): Buffer {
  const shape = SHAPES[glyph];
  const buffer = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let covered = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = (px + (sx + 0.5) / SAMPLES) / size;
          const y = (py + (sy + 0.5) / SAMPLES) / size;
          if (shape(x, y)) covered++;
        }
      }
      const alpha = covered / (SAMPLES * SAMPLES);
      const at = (py * size + px) * 4;
      buffer[at] = Math.round(rgb[2] * alpha);
      buffer[at + 1] = Math.round(rgb[1] * alpha);
      buffer[at + 2] = Math.round(rgb[0] * alpha);
      buffer[at + 3] = Math.round(255 * alpha);
    }
  }
  return buffer;
}
