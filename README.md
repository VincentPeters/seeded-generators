# seeded-generators

Seeded generative art in plain JavaScript, with no dependencies. The same seed always renders the same image, at any size. Each generator can also animate as a loop that ends exactly where it began.

This repo holds the algorithms only:

- `src/rng.js`: a seeded PRNG (mulberry32) and readable random seeds such as `neon-warp-8412`.
- `src/noise.js`: seeded 2D simplex noise, fbm and turbulence.
- `src/motion.js`: `drift` and `orbit`, which make the loops seamless (see below).
- `src/color.js`: colour mixing, ramps and smoothstep.
- `src/palettes.js`: fifteen palettes. `colors[0]` is the ground and the rest are inks.
- `src/print.js`: print finishing that works on raw RGBA buffers: flat inks, dither and halftone screens, misregistration, and symmetry folds.
- `src/generators/`: nine generators.

## Install

```bash
pnpm add github:VincentPeters/seeded-generators#v0.1.0
```

Pin a tag. A new tag can change pixels, and pinning keeps your images from moving under you.

## Generators

There are two kinds of generator.

**Pixel generators** compute one pixel at a time and need no canvas, so they also run in Node, in a worker, or on a server:

- `liquidStripes`
- `contourBands`
- `voronoiShards`
- `interference`
- `meshGradient`
- `blobContours`

**Canvas generators** draw on a 2D canvas context:

- `flowField`
- `pixelSmear`
- `markField`

A pixel generator in Node:

```js
import { Rng, STILL, getPalette, liquidStripes, defaultParams } from 'seeded-generators';

const width = 1200, height = 630;
const state = liquidStripes.setup({
  width, height,
  rng: new Rng('my-seed'),
  params: defaultParams(liquidStripes),
  palette: getPalette('ink-gold'),
  motion: STILL,
});

const rgb = new Uint8Array(width * height * 3);
const out = [0, 0, 0];
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    liquidStripes.pixel(state, x, y, out);
    rgb.set(out, (y * width + x) * 3);
  }
// Hand rgb to sharp, a canvas, a PNG encoder or anything else that takes raw pixels.
```

A canvas generator: call `setup()` and then `begin(state, ctx)`. After that, call `drawStep(state, ctx, i)` for each `i` below `steps(state)`.

Each generator lists its tunable parameters in `controls`. Each control has a min, a max and a default, so you can build sliders straight from it.

## Animation

Pass a `motion` of `{ time, amount }`:

- `time` runs from 0 to 1 over one loop.
- `amount` sets how far the image travels during that loop.

Each noise layer moves its sampling point around a circle in noise space. After one full turn, `time: 1` gives exactly the same image as `time: 0`, so the loop needs no crossfade. `STILL` (`amount: 0`) gives the still image.

## Test

```bash
node --test
```

The test checks that every pixel generator gives the same image for the same seed, and that its loop closes exactly.

## License

MIT
