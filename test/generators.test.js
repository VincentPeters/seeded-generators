import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rng, STILL, palettes, generators, defaultParams } from '../index.js';

const W = 48;
const H = 32;

function render(generator, seed, motion) {
  const rng = new Rng(seed);
  const state = generator.setup({ width: W, height: H, rng, params: defaultParams(generator), palette: palettes[0], motion });
  const px = new Uint8ClampedArray(W * H * 3);
  const out = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      generator.pixel(state, x, y, out);
      px.set(out, (y * W + x) * 3);
    }
  }
  return px;
}

for (const g of generators.filter((g) => g.kind === 'pixel')) {
  test(`${g.id}: same seed, same image`, () => {
    assert.deepEqual(render(g, 'a', STILL), render(g, 'a', STILL));
    assert.notDeepEqual(render(g, 'a', STILL), render(g, 'b', STILL));
  });
  test(`${g.id}: the loop closes exactly`, () => {
    assert.deepEqual(render(g, 'a', { time: 0, amount: 1 }), render(g, 'a', { time: 1, amount: 1 }));
  });
}
