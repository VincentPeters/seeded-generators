import { Noise2D } from '../noise.js';
import { ramp, rgbToHex } from '../color.js';
import { drift } from '../motion.js';

const BATCH = 120; // strands drawn per chunk, keeps the UI responsive

/** Ink strands released into a noise vector field. */
export default {
  id: 'flow-field',
  name: 'Flow Field',
  kind: 'canvas',
  description: 'Thousands of ink strands carried along a noise vector field.',
  controls: [
    { key: 'strands', label: 'Strands', min: 200, max: 6000, step: 100, default: 2200 },
    { key: 'length', label: 'Strand length', min: 20, max: 600, step: 10, default: 220 },
    { key: 'scale', label: 'Field scale', min: 0.3, max: 5, step: 0.05, default: 1.4 },
    { key: 'weight', label: 'Line weight', min: 0.3, max: 6, step: 0.1, default: 1.2 },
    { key: 'curl', label: 'Curl', min: 0, max: 3, step: 0.05, default: 1 },
  ],

  setup({ width, height, rng, params, palette, motion }) {
    const [driftX, driftY] = drift(motion, params.scale, 0);
    const strands = [];
    for (let i = 0; i < params.strands; i++) {
      strands.push({
        x: rng.range(-0.05, 1.05) * width,
        y: rng.range(-0.05, 1.05) * height,
        tone: Math.min(1, Math.max(0, rng.gauss(0.28) + 0.55)),
        life: Math.round(params.length * rng.range(0.4, 1.3)),
        alpha: rng.range(0.15, 0.7),
      });
    }
    return {
      width,
      height,
      strands,
      palette: palette.rgb,
      background: rgbToHex(palette.rgb[0]),
      inkColors: palette.rgb.slice(1),
      scale: params.scale,
      weight: params.weight,
      curl: params.curl,
      step: Math.max(1, Math.min(width, height) / 500),
      noise: new Noise2D(rng),
      offX: rng.range(-40, 40) + driftX,
      offY: rng.range(-40, 40) + driftY,
    };
  },

  steps(s) {
    return Math.ceil(s.strands.length / BATCH);
  },

  begin(s, ctx) {
    ctx.fillStyle = s.background;
    ctx.fillRect(0, 0, s.width, s.height);
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'source-over';
  },

  drawStep(s, ctx, index) {
    const start = index * BATCH;
    const end = Math.min(start + BATCH, s.strands.length);
    const inv = s.scale / s.height;
    const scale = Math.min(s.width, s.height) / 1080;

    for (let i = start; i < end; i++) {
      const strand = s.strands[i];
      const color = ramp(s.inkColors.length ? s.inkColors : s.palette, strand.tone);
      ctx.strokeStyle = `rgba(${Math.round(color[0])},${Math.round(color[1])},${Math.round(color[2])},${strand.alpha})`;
      ctx.lineWidth = Math.max(0.35, s.weight * scale * (0.5 + strand.tone));

      let x = strand.x;
      let y = strand.y;
      ctx.beginPath();
      ctx.moveTo(x, y);

      for (let n = 0; n < strand.life; n++) {
        const angle =
          s.noise.fbm(x * inv + s.offX, y * inv + s.offY, 4) * Math.PI * 2 * s.curl;
        x += Math.cos(angle) * s.step;
        y += Math.sin(angle) * s.step;
        if (x < -50 || y < -50 || x > s.width + 50 || y > s.height + 50) break;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },
};
