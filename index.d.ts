export type RGB = [number, number, number];
export interface Motion { time: number; amount: number }
export interface Palette { id: string; name: string; colors: string[]; rgb: RGB[] }
export interface Control { key: string; label: string; min: number; max: number; step: number; default: number }

export class Rng {
  constructor(seed: string | number);
  readonly seed: string;
  float(): number;
  range(min: number, max: number): number;
  int(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(list: readonly T[]): T;
  gauss(deviation?: number): number;
  shuffled<T>(list: readonly T[]): T[];
}
export function hashSeed(str: string): number;
export function randomSeed(): string;

export class Noise2D {
  constructor(rng: Rng);
  noise(x: number, y: number): number;
  fbm(x: number, y: number, octaves?: number, lacunarity?: number, gain?: number): number;
  turbulence(x: number, y: number, octaves?: number, lacunarity?: number, gain?: number): number;
}

export const TAU: number;
export const STILL: Motion;
export function drift(motion: Motion, frequency?: number, phase?: number): [number, number];
export function orbit(motion: Motion, radius: number, phase?: number): [number, number];

export function hexToRgb(hex: string): RGB;
export function rgbToHex(rgb: RGB): string;
export function mix(a: RGB, b: RGB, t: number): RGB;
export function clamp(v: number, min?: number, max?: number): number;
export function smoothstep(edge0: number, edge1: number, x: number): number;
export function ramp(colors: RGB[], t: number): RGB;
export function luminance(rgb: RGB): number;

export const palettes: Palette[];
export function getPalette(id: string): Palette;

export type Screen = (x: number, y: number) => number;
export const SCREENS: { id: string; name: string }[];
export function makeScreen(kind: string, size: number): Screen;
export function inkSet(palette: Palette, count: number): RGB[];
export function applyInks(data: Uint8ClampedArray, width: number, height: number, inks: RGB[], screen: Screen): void;
export function applyMisregistration(data: Uint8ClampedArray, width: number, height: number, amount: number): void;
export function applySymmetry(data: Uint8ClampedArray, width: number, height: number, folds: number): void;

export interface SetupArgs {
  width: number;
  height: number;
  rng: Rng;
  params: Record<string, number>;
  palette: Palette;
  motion: Motion;
}
interface GeneratorBase {
  id: string;
  name: string;
  description: string;
  controls: Control[];
  setup(args: SetupArgs): unknown;
}
/** Writes one pixel's RGB into `out`; no canvas needed, so it runs anywhere. */
export interface PixelGenerator extends GeneratorBase {
  kind: 'pixel';
  pixel(state: any, x: number, y: number, out: RGB): void;
}
/** Draws onto a 2D canvas context in `steps(state)` chunks. */
export interface CanvasGenerator extends GeneratorBase {
  kind: 'canvas';
  steps(state: any): number;
  begin(state: any, ctx: CanvasRenderingContext2D): void;
  drawStep(state: any, ctx: CanvasRenderingContext2D, index: number): void;
}
export type Generator = PixelGenerator | CanvasGenerator;

export const generators: Generator[];
export function getGenerator(id: string): Generator;
export function defaultParams(generator: Generator): Record<string, number>;

export const liquidStripes: PixelGenerator;
export const contourBands: PixelGenerator;
export const voronoiShards: PixelGenerator;
export const interference: PixelGenerator;
export const meshGradient: PixelGenerator;
export const blobContours: PixelGenerator;
export const flowField: CanvasGenerator;
export const pixelSmear: CanvasGenerator;
export const markField: CanvasGenerator;
