import { Noise2D } from '../noise.js';
import { ramp, rgbToHex, clamp } from '../color.js';
import { drift } from '../motion.js';

const BATCH = 600; // marks per chunk

/**
 * A dense all-over field of short brush marks. Each mark takes its direction
 * from a noise field and its colour from anywhere in the palette, so the
 * surface stays busy and hand-made rather than resolving into smooth flow.
 */
export default {
  id: 'mark-field',
  name: 'Mark Field',
  kind: 'canvas',
  description: 'Thousands of short painted marks packed into a dense surface.',
  controls: [
    { key: 'marks', label: 'Marks', min: 500, max: 40000, step: 500, default: 14000 },
    { key: 'size', label: 'Mark size', min: 1, max: 20, step: 0.5, default: 6 },
    { key: 'length', label: 'Mark length', min: 4, max: 80, step: 1, default: 30 },
    { key: 'align', label: 'Alignment', min: 0, max: 1, step: 0.01, default: 0.65 },
    { key: 'clumping', label: 'Clumping', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    const [driftX, driftY] = drift(motion, 1.4, 0);
    const field = new Noise2D(rng);
    const offX = rng.range(-40, 40) + driftX;
    const offY = rng.range(-40, 40) + driftY;
    // Sizes are quoted against a 1080px canvas so density holds at any export
    // resolution: more pixels means bigger marks, not more gaps between them.
    const scale = Math.min(width, height) / 1080;
    const marks = [];

    for (let i = 0; i < params.marks; i++) {
      marks.push({
        x: rng.range(-0.02, 1.02) * width,
        y: rng.range(-0.02, 1.02) * height,
        tone: rng.float(),
        wobble: rng.range(-1, 1),
        size: rng.range(0.6, 1.5),
        length: rng.range(0.5, 1.6),
        alpha: rng.range(0.55, 1),
      });
    }

    return {
      width,
      height,
      marks,
      palette: palette.rgb,
      background: rgbToHex(palette.rgb[0]),
      // Marks are drawn in every ink except the ground they sit on.
      inks: palette.rgb.length > 1 ? palette.rgb.slice(1) : palette.rgb,
      size: params.size * scale,
      length: params.length * scale,
      align: params.align,
      clumping: params.clumping,
      field,
      offX,
      offY,
      inv: 1.4 / height,
    };
  },

  steps(s) {
    return Math.ceil(s.marks.length / BATCH);
  },

  begin(s, ctx) {
    ctx.fillStyle = s.background;
    ctx.fillRect(0, 0, s.width, s.height);
    ctx.lineCap = 'round';
  },

  drawStep(s, ctx, index) {
    const start = index * BATCH;
    const end = Math.min(start + BATCH, s.marks.length);

    for (let i = start; i < end; i++) {
      const mark = s.marks[i];
      const flow = s.field.fbm(mark.x * s.inv + s.offX, mark.y * s.inv + s.offY, 3);

      // Alignment mixes the field direction with the mark's own random angle.
      const angle = (flow * Math.PI * 2) * s.align + mark.wobble * Math.PI * (1 - s.align);

      // Clumping biases colour choice by the field, so like colours gather
      // into regions instead of scattering evenly across the canvas.
      const tone = clamp(mark.tone * (1 - s.clumping) + (flow * 0.5 + 0.5) * s.clumping);
      const color = ramp(s.inks, tone);

      const half = (s.length * mark.length) / 2;
      const dx = Math.cos(angle) * half;
      const dy = Math.sin(angle) * half;

      ctx.strokeStyle = `rgba(${Math.round(color[0])},${Math.round(color[1])},${Math.round(color[2])},${mark.alpha})`;
      ctx.lineWidth = Math.max(0.5, s.size * mark.size);
      ctx.beginPath();
      ctx.moveTo(mark.x - dx, mark.y - dy);
      ctx.lineTo(mark.x + dx, mark.y + dy);
      ctx.stroke();
    }
  },
};
