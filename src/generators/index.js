import liquidStripes from './liquidStripes.js';
import contourBands from './contourBands.js';
import flowField from './flowField.js';
import voronoiShards from './voronoiShards.js';
import interference from './interference.js';
import meshGradient from './meshGradient.js';
import pixelSmear from './pixelSmear.js';
import blobContours from './blobContours.js';
import markField from './markField.js';

export const generators = [
  liquidStripes,
  contourBands,
  flowField,
  voronoiShards,
  interference,
  meshGradient,
  pixelSmear,
  blobContours,
  markField,
];

export function getGenerator(id) {
  return generators.find((g) => g.id === id) ?? generators[0];
}

/** Control defaults for a generator, as a plain params object. */
export function defaultParams(generator) {
  const params = {};
  for (const c of generator.controls) params[c.key] = c.default;
  return params;
}
