import { describe, expect, it } from 'vitest';
import { scaledFrame } from './frames';
import { GREENEST, PAVED, planGreens } from './greens';
import { COVER, COVER_LAYERS, SHORE_STEP, SURFACE, SURFACE_LAYERS } from './survey-format';
import { SurveyedLand } from './surveyed-land';

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
const SEA: Box = [1200, -1e4, 1e4, 1e4];
/** Runs inland from the sea, at the same height. */
const CANAL: Box = [192, 456, 1200, 480];
const POND: Box = [240, 120, 300, 180];
const POOL: Box = [720, 120, 732, 144];
const TOWERS: Box = [744, 48, 1056, 336];

const within = (x: number, y: number, [x0, y0, x1, y1]: Box) => Math.min(x - x0, x1 - x, y - y0, y1 - y);

/** A town on high ground beside the sea, with a canal, a pond, a block of towers and the pool beside it. */
function town() {
  const cover = { cell: 24, width: 60, height: 40 };
  const base = { cell: 6, width: 240, height: 160 };
  const surface = new Uint8Array(base.width * base.height * SURFACE_LAYERS);
  for (let i = 0; i < base.width * base.height; i++) {
    const [x, y] = [((i % base.width) + 0.5) * 6, (Math.floor(i / base.width) + 0.5) * 6];
    const wet = Math.max(...[SEA, CANAL, POND, POOL].map((box) => within(x, y, box)));
    surface[i * SURFACE_LAYERS + SURFACE.shore] = Math.max(0, Math.min(255, Math.round(128 - wet / SHORE_STEP))); // prettier-ignore
  }
  const ground = new Uint8Array(cover.width * cover.height * COVER_LAYERS);
  const relief = new Uint16Array(cover.width * cover.height);
  for (let i = 0; i < relief.length; i++) {
    const [x, y] = [((i % cover.width) + 0.5) * 24, (Math.floor(i / cover.width) + 0.5) * 24];
    const isLand = within(x, y, SEA) < 0;
    ground[i * COVER_LAYERS + COVER.urban] = isLand ? 255 : 0;
    ground[i * COVER_LAYERS + COVER.building] = within(x, y, TOWERS) > 0 ? 255 : 0;
    relief[i] = isLand && within(x, y, CANAL) < -24 ? 50 : 0;
  }
  const info = { corner: [0, 960] as [number, number], base, cover, relief: { ...cover, step: 0.1 }, levels: [], helipads: [], roofs: [] }; // prettier-ignore
  const land = new SurveyedLand({ info, base: surface, cover: ground, relief, lines: [], buildings: [] }, scaledFrame([0, 0], [0, 0], 0.0725), 0.0725, {}); // prettier-ignore
  return { land, at: (greens: Uint8Array, x: number, y: number) => greens[Math.floor(y / 24) * cover.width + Math.floor(x / 24)] }; // prettier-ignore
}

describe('greens', () => {
  const { land, at } = town();
  const greens = planGreens(land, []);

  it('covers open ground with lawn, but not the gaps between towers', () => {
    expect(at(greens, 450, 800)).toBe(GREENEST);
    expect(at(greens, 900, 190)).toBe(PAVED);
  });

  it('marks ponds and canals, and leaves the sea and swimming pools alone', () => {
    expect(at(greens, 270, 150)).toBe(255);
    expect(at(greens, 300, 468)).toBe(255);
    expect(at(greens, 1300, 800)).toBeLessThanOrEqual(GREENEST);
    expect(at(greens, 1190, 468)).toBeLessThanOrEqual(GREENEST);
    expect(at(greens, 726, 132)).toBeLessThanOrEqual(GREENEST);
  });

  it('keeps a working yard paved', () => {
    const [x, y] = [450 * 0.0725, (800 - 960) * 0.0725];
    const paved = planGreens(land, [{ x, y, radius: 4 }]);
    expect(at(paved, 450, 800)).toBe(PAVED);
  });
});
