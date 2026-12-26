import { Noise2D } from '../noise.js';
import { ramp, clamp, luminance } from '../color.js';
import { drift } from '../motion.js';

const BAND = 24; // rows per chunk

/**
 * A colour field dragged sideways: rows are broken into spans wherever a mask
 * field opens up, and each span is either sorted by brightness or smeared
 * from its leading pixel. Sorting produces the hard "coastline" edges, the
 * smear produces the long streaks, and the two together read as an image
 * that has been pulled apart along its own scan lines.
 *
 * It is a canvas generator rather than a pixel one because a span depends on
 * its whole row, which a per-pixel function cannot see.
 */
export default {
  id: 'pixel-smear',
  name: 'Pixel Smear',
  kind: 'canvas',
  description: 'A colour field torn sideways into sorted, smeared scan lines.',
  controls: [
    { key: 'detail', label: 'Field scale', min: 0.3, max: 4, step: 0.05, default: 1.3 },
    { key: 'coverage', label: 'Coverage', min: 0, max: 1, step: 0.01, default: 0.55 },
    { key: 'length', label: 'Streak length', min: 0.01, max: 0.6, step: 0.01, default: 0.22 },
    { key: 'sorting', label: 'Sorting', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'ripple', label: 'Ripple', min: 0, max: 1, step: 0.01, default: 0.45 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    // Every layer here is sampled at a different frequency, including the
    // fine ripple, which previously had no offset at all and so sat still
    // while the rest of the image moved underneath it.
    const [fieldX, fieldY] = drift(motion, params.detail, 0);
    const [shadeX, shadeY] = drift(motion, params.detail * 2.1, 1.4);
    const [rippleX, rippleY] = drift(motion, params.detail * 11, 2.8);
    const [maskX, maskY] = drift(motion, 1.6, 0.7);
    return {
      width,
      height,
      invH: 1 / height,
      palette: palette.rgb,
      detail: params.detail,
      coverage: params.coverage,
      maxSpan: Math.max(2, Math.round(params.length * width)),
      sorting: params.sorting,
      ripple: params.ripple,
      dark: palette.rgb[0],
      light: palette.rgb[palette.rgb.length - 1],
      field: new Noise2D(rng),
      mask: new Noise2D(rng),
      shader: new Noise2D(rng),
      fieldX: rng.range(-40, 40) + fieldX,
      fieldY: rng.range(-40, 40) + fieldY,
      shadeX: rng.range(-40, 40) + shadeX,
      shadeY: rng.range(-40, 40) + shadeY,
      rippleX: rng.range(-40, 40) + rippleX,
      rippleY: rng.range(-40, 40) + rippleY,
      maskX: rng.range(-40, 40) + maskX,
      maskY: rng.range(-40, 40) + maskY,
      // Pre-allocated row scratch, reused for every row of every band.
      row: new Float32Array(width * 3),
      order: new Uint32Array(width),
    };
  },

  steps(s) {
    return Math.ceil(s.height / BAND);
  },

  begin() {},

  drawStep(s, ctx, index) {
    const y0 = index * BAND;
    const y1 = Math.min(y0 + BAND, s.height);
    const image = ctx.createImageData(s.width, y1 - y0);
    const data = image.data;

    for (let y = y0; y < y1; y++) {
      paintRow(s, y);
      smearRow(s, y);

      const out = (y - y0) * s.width * 4;
      for (let x = 0; x < s.width; x++) {
        const i = out + x * 4;
        data[i] = s.row[x * 3];
        data[i + 1] = s.row[x * 3 + 1];
        data[i + 2] = s.row[x * 3 + 2];
        data[i + 3] = 255;
      }
    }

    ctx.putImageData(image, 0, y0);
  },
};

/** Lay down the untouched colour field for one row. */
function paintRow(s, y) {
  const v = y * s.invH * s.detail;
  for (let x = 0; x < s.width; x++) {
    const u = x * s.invH * s.detail;

    // Pushing the colour field through a contrast curve makes the palette
    // read as distinct regions of colour rather than one continuous ramp.
    const raw = s.field.fbm(u + s.fieldX, v + s.fieldY, 5);
    const tone = clamp(raw * 1.6 * 0.5 + 0.5);
    const color = ramp(s.palette, tone);

    // Shading mixes toward the palette's own extremes; multiplying instead
    // would just wash bright inks out to white.
    const shade = s.shader.fbm(u * 2.1 + s.shadeX, v * 2.1 + s.shadeY, 3);
    const target = shade > 0 ? s.light : s.dark;
    const mixAmount = Math.abs(shade) * 0.4;

    // Fine ripple is laid down before the smear, so dragging a span pulls it
    // into the long filaments that keep a streak from going flat.
    const ripple =
      s.ripple > 0
        ? (s.field.turbulence(u * 11 + s.rippleX, v * 11 + s.rippleY, 3) - 0.35) * s.ripple
        : 0;
    const rippleTarget = ripple > 0 ? s.light : s.dark;
    const rippleMix = clamp(Math.abs(ripple) * 1.4);

    for (let c = 0; c < 3; c++) {
      const base = color[c] + (target[c] - color[c]) * mixAmount;
      s.row[x * 3 + c] = clamp(base + (rippleTarget[c] - base) * rippleMix, 0, 255);
    }
  }
}

/** Break the row into spans and sort or smear each one. */
function smearRow(s, y) {
  if (s.coverage <= 0) return;
  const v = y * s.invH;
  // Coverage 0 opens no spans, coverage 1 opens the whole row.
  const gate = 1 - s.coverage * 2;

  let x = 0;
  while (x < s.width) {
    const u = x * s.invH;
    if (s.mask.fbm(u * 1.6 + s.maskX, v * 1.6 + s.maskY, 3) < gate) {
      x++;
      continue;
    }

    let end = x;
    while (
      end < s.width &&
      end - x < s.maxSpan &&
      s.mask.fbm((end * s.invH) * 1.6 + s.maskX, v * 1.6 + s.maskY, 3) >= gate
    ) {
      end++;
    }

    if (end - x > 2) {
      if (s.sorting > 0) sortSpan(s, x, end);
      smearSpan(s, x, end);
    }
    x = end + 1;
  }
}

/** Sort a span by brightness, blended back by the sorting amount. */
function sortSpan(s, from, to) {
  const count = to - from;
  for (let i = 0; i < count; i++) s.order[i] = from + i;

  const keys = s.row;
  const slice = Array.prototype.slice.call(s.order, 0, count);
  slice.sort((a, b) => {
    const la = luminance([keys[a * 3], keys[a * 3 + 1], keys[a * 3 + 2]]);
    const lb = luminance([keys[b * 3], keys[b * 3 + 1], keys[b * 3 + 2]]);
    return la - lb;
  });

  const sorted = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const src = slice[i] * 3;
    sorted[i * 3] = keys[src];
    sorted[i * 3 + 1] = keys[src + 1];
    sorted[i * 3 + 2] = keys[src + 2];
  }
  for (let i = 0; i < count; i++) {
    const dst = (from + i) * 3;
    for (let c = 0; c < 3; c++) {
      keys[dst + c] += (sorted[i * 3 + c] - keys[dst + c]) * s.sorting;
    }
  }
}

/** Drag the span's leading colour across it, fading as it goes. */
function smearSpan(s, from, to) {
  const count = to - from;
  let r = s.row[from * 3];
  let g = s.row[from * 3 + 1];
  let b = s.row[from * 3 + 2];

  for (let i = 1; i < count; i++) {
    // The streak holds its colour hard at first and only lets go near the
    // end, which is what makes it read as a drag rather than a blur.
    const hold = 0.93 - 0.2 * (i / count);
    const x = (from + i) * 3;
    r += (s.row[x] - r) * (1 - hold);
    g += (s.row[x + 1] - g) * (1 - hold);
    b += (s.row[x + 2] - b) * (1 - hold);
    s.row[x] = r;
    s.row[x + 1] = g;
    s.row[x + 2] = b;
  }
}
