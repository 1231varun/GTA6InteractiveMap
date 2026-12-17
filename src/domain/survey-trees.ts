import { clamp, createRandom, noise } from './geometry';
import { GREENEST, PAVED } from './greens';
import type { SurveyedLand } from './surveyed-land';
import { COVER } from './survey-format';

export type Species = 'palm' | 'pine' | 'broadleaf';
export interface Tree {
  species: Species;
  x: number;
  y: number;
  size: number;
}

/** Pines grow in the hills of the north. Everything further south is subtropical. */
const PINE_LINE = 330;

/** Trees for the measured land: thick in the woods, loose on open ground, in rows along streets. */
export function plantTrees(land: SurveyedLand, most: number, greens?: Uint8Array): Tree[] {
  const random = createRandom(1977);
  const { cover } = land.survey.info;
  const cell = cover.cell * land.scale;
  const [x0, y0] = land.frame.toMap(land.survey.info.corner);
  const share = (i: number, j: number, layer: number) =>
    land.survey.cover[(j * cover.width + i) * 8 + layer] / 255;
  const trees: Tree[] = [];
  // Nothing grows on an airfield's tarmac.
  const airfield = land.runways.flatMap((r) => r.deck.filter((_, i) => i % 24 === 0));
  const isTarmac = (x: number, y: number) =>
    airfield.some(([ax, ay]) => Math.abs(ax - x) < 34 && Math.abs(ay - y) < 34);
  const isFree = (x: number, y: number, room: number) =>
    land.shoreAt(x, y) > 0.12 && land.roadAt(x, y) > room && land.buildingAt(x, y) > room;

  for (let j = 0; j < cover.height; j++)
    for (let i = 0; i < cover.width; i++) {
      const [forest, park, grass, field, urban, sand] = [COVER.forest, COVER.park, COVER.grass, COVER.field, COVER.urban, COVER.sand].map((k) => share(i, j, k)); // prettier-ignore
      if (forest + park + grass + field + urban + sand < 0.1) continue;
      const [cx, cy] = [x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell];
      const grove = noise(cx * 0.05 + 11, cy * 0.05) * 0.7 + noise(cx * 0.17, cy * 0.17 + 4) * 0.3;
      // Town lawns and verges have their own clumps of trees.
      const lawn = greens ? clamp((greens[j * cover.width + i] - PAVED) / (GREENEST - PAVED), 0, 1) : 0;
      const wanted = forest * 1.5 + park * 0.3 + grass * (grove > 0.56 ? 0.75 : 0.1) + field * 0.03 + urban * (0.1 + lawn * (grove > 0.52 ? 0.62 : 0.12)) + sand * 0.05; // prettier-ignore
      // Little grows on the bare stone of the high ground.
      const stone = forest < 0.4 && land.heightAt(cx, cy) > 7.5 ? 0.35 : 1;
      for (let k = Math.floor(wanted * stone + random()); k > 0; k--) {
        const [x, y] = [cx + (random() - 0.5) * cell, cy + (random() - 0.5) * cell];
        const paved = land.isPaved(x, y);
        if (!isFree(x, y, paved ? 0.12 : 0.22) || (paved && isTarmac(x, y)) || land.isAirfield(x, y))
          continue;
        const inWoods = forest > 0.4;
        const isPalm = paved ? random() < 0.75 : land.isSand(x, y) || random() < (inWoods ? 0.12 : 0.35);
        const species =
          cy < PINE_LINE && inWoods ? 'pine' : isPalm && cy > PINE_LINE - 60 ? 'palm' : 'broadleaf';
        trees.push({ species, x, y, size: (paved ? 0.42 : inWoods ? 0.7 : 0.55) * (0.75 + random() * 0.5) });
      }
    }
  // Street trees, evenly spaced just behind the kerb.
  for (const { roadClass, deck, halfWidth = 0.3, widths } of land.roads) {
    if (roadClass === 0) continue;
    for (let i = 4; i + 1 < deck.length; i += 6) {
      const [[ax, ay], [bx, by]] = [deck[i], deck[i + 1]];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      for (const side of [-1, 1]) {
        const off = ((widths?.[i] ?? halfWidth) + 0.2) * side;
        const [x, y] = [ax - ((by - ay) / length) * off, ay + ((bx - ax) / length) * off];
        if (land.urbanAt(x, y) < 0.3 || random() < 0.4 || !isFree(x, y, 0.07) || land.isAirfield(x, y))
          continue;
        trees.push({ species: y > PINE_LINE && random() < 0.8 ? 'palm' : 'broadleaf', x, y, size: 0.36 + random() * 0.14 }); // prettier-ignore
      }
    }
  }
  if (trees.length <= most) return trees;
  const keep = most / trees.length;
  return trees.filter(() => random() < keep);
}
