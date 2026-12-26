import { ramp } from './color.js';

/**
 * Print finishing: the stage that turns a smooth render into something that
 * looks pressed onto paper — a handful of flat inks, texture carried by a
 * screen rather than by gradients, and the small registration errors real
 * presses make.
 *
 * Everything here is a pure function of pixel position, so an animated loop
 * stays seamless and a still image stays reproducible.
 */

// 8x8 ordered dither matrix, normalised to [0, 1).
const BAYER = new Float32Array(
  [
    0, 32, 8, 40, 2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ].map((v) => v / 64),
);

export const SCREENS = [
  { id: 'dither', name: 'Ordered dither' },
  { id: 'dots', name: 'Halftone dots' },
  { id: 'lines', name: 'Halftone lines' },
  { id: 'grain', name: 'Random grain' },
  { id: 'off', name: 'Hard edges' },
];

const TAU = Math.PI * 2;

/** Deterministic white noise from a pixel coordinate. */
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * A screen returns a threshold in [0, 1) for each pixel. Quantisation nudges
 * the colour by that threshold before snapping it to an ink, so the screen's
 * pattern is what survives in the transitions between flat areas.
 */
export function makeScreen(kind, size) {
  switch (kind) {
    case 'dither': {
      const block = Math.max(1, Math.round(size / 2));
      return (x, y) => BAYER[(((y / block) | 0) & 7) * 8 + (((x / block) | 0) & 7)];
    }
    case 'dots': {
      // A screen rotated off-axis reads as print rather than as a bug.
      const k = TAU / Math.max(2, size);
      const ca = Math.cos(0.4);
      const sa = Math.sin(0.4);
      return (x, y) => {
        const u = x * ca - y * sa;
        const v = x * sa + y * ca;
        return 0.5 + 0.5 * Math.sin(u * k) * Math.sin(v * k);
      };
    }
    case 'lines': {
      const k = TAU / Math.max(2, size);
      const ca = Math.cos(0.6);
      const sa = Math.sin(0.6);
      return (x, y) => 0.5 + 0.5 * Math.sin((x * ca - y * sa) * k);
    }
    case 'grain':
      return hash2;
    default:
      return () => 0.5;
  }
}

/**
 * Pick exactly `count` flat inks from a palette. Real inks are never mixed
 * with each other, so while the palette has enough colours these are its own,
 * chosen evenly by index; only past that does it fall back to the ramp.
 */
export function inkSet(palette, count) {
  const n = Math.max(2, Math.min(8, Math.round(count)));
  const available = palette.rgb.length;
  if (n <= available) {
    return Array.from(
      { length: n },
      (_, i) => palette.rgb[Math.round((i * (available - 1)) / (n - 1))],
    );
  }
  return Array.from({ length: n }, (_, i) => ramp(palette.rgb, i / (n - 1)));
}

/**
 * Snap every pixel to its nearest ink, perturbed by the screen first. The
 * perturbation is scaled to the gap between inks so the screen always has
 * just enough authority to break up a transition without destroying flats.
 */
export function applyInks(data, width, height, inks, screen) {
  const spacing = 255 / (inks.length - 1);
  const flat = new Float32Array(inks.length * 3);
  for (let i = 0; i < inks.length; i++) {
    flat[i * 3] = inks[i][0];
    flat[i * 3 + 1] = inks[i][1];
    flat[i * 3 + 2] = inks[i][2];
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const push = (screen(x, y) - 0.5) * spacing;
      const r = data[i] + push;
      const g = data[i + 1] + push;
      const b = data[i + 2] + push;

      let best = 0;
      let bestDistance = Infinity;
      for (let k = 0; k < inks.length; k++) {
        const dr = r - flat[k * 3];
        const dg = g - flat[k * 3 + 1];
        const db = b - flat[k * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDistance) {
          bestDistance = d;
          best = k;
        }
      }

      data[i] = flat[best * 3];
      data[i + 1] = flat[best * 3 + 1];
      data[i + 2] = flat[best * 3 + 2];
    }
  }
}

// Each ink layer lands slightly off from the others on a real press.
const PLATE_OFFSETS = [
  [-1, -0.35],
  [0.45, 0.8],
  [0.8, -0.55],
];

/** Shift the colour channels apart to fake plate misregistration. */
export function applyMisregistration(data, width, height, amount) {
  if (amount <= 0) return;
  const source = data.slice();

  for (let c = 0; c < 3; c++) {
    const dx = Math.round(PLATE_OFFSETS[c][0] * amount);
    const dy = Math.round(PLATE_OFFSETS[c][1] * amount);
    if (dx === 0 && dy === 0) continue;

    for (let y = 0; y < height; y++) {
      const sy = Math.min(height - 1, Math.max(0, y + dy));
      for (let x = 0; x < width; x++) {
        const sx = Math.min(width - 1, Math.max(0, x + dx));
        data[(y * width + x) * 4 + c] = source[(sy * width + sx) * 4 + c];
      }
    }
  }
}

/**
 * Fold the image into a rotationally symmetric star. Each output pixel is
 * read from a mirrored wedge, which is what gives the burst compositions
 * their kaleidoscopic repeat.
 */
export function applySymmetry(data, width, height, folds) {
  if (folds < 2) return;
  const source = data.slice();
  const cx = width / 2;
  const cy = height / 2;
  const wedge = TAU / folds;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const radius = Math.sqrt(dx * dx + dy * dy);
      let angle = Math.atan2(dy, dx) % wedge;
      if (angle < 0) angle += wedge;
      // Mirror inside the wedge so neighbouring segments meet cleanly.
      if (angle > wedge / 2) angle = wedge - angle;

      const sx = Math.min(width - 1, Math.max(0, Math.round(cx + Math.cos(angle) * radius)));
      const sy = Math.min(height - 1, Math.max(0, Math.round(cy + Math.sin(angle) * radius)));
      const to = (y * width + x) * 4;
      const from = (sy * width + sx) * 4;
      data[to] = source[from];
      data[to + 1] = source[from + 1];
      data[to + 2] = source[from + 2];
    }
  }
}
