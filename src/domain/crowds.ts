import { createRandom, type Vec2 } from './geometry';
import { Spacing, facing, type Fixture } from './street-life';
import { COVER } from './survey-format';
import type { SurveyedLand } from './surveyed-land';

/** What someone is doing. Strollers are walkers in beachwear. */
export type Act = 'walk' | 'stroll' | 'stand' | 'dance' | 'sunbathe' | 'swim';
/** Someone who walks goes back and forth through their spot, this far each way. */
export interface Person extends Fixture {
  act: Act;
  reach?: number;
  /** How much higher the ground is at the far end, for each unit along. */
  slope?: number;
}
export interface Party extends Fixture {
  kind: 'club' | 'beach';
}
export interface Crowds {
  people: Person[];
  parties: Party[];
  /** Lifeguard huts, facing the sea. */
  huts: Fixture[];
}

const METRE = 0.0725;
/** Room a party needs on every side: the dance floor, the stage and most of the crowd. */
export const PARTY_ROOM = 0.62;
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How many people are about, from 0 to 1: most downtown and near the beach, few in the suburbs. */
const liveliness = (land: SurveyedLand, x: number, y: number) =>
  Math.min(1, smooth(0.02, 0.17, land.coverShare(x, y, COVER.building)) + smooth(0, 0.2, land.coverShare(x, y, COVER.sand))); // prettier-ignore

/** Along the pavements, each on a straight stretch. */
function onPavements(land: SurveyedLand, random: () => number) {
  const people: Person[] = [];
  const isFree = (x: number, y: number) => land.roadAt(x, y) > 0.025 && land.buildingAt(x, y) > 0.03 && land.shoreAt(x, y) > 0.1; // prettier-ignore
  for (const { deck, roadClass, halfWidth: usual = 0.3, widths } of land.roads) {
    if (roadClass === 0 || deck.length < 4) continue;
    const [mx, my] = deck[deck.length >> 1];
    if (land.isAirfield(mx, my)) continue;
    for (let i = 1; i + 3 < deck.length; i++) {
      const [ax, ay] = deck[i];
      if (land.urbanAt(ax, ay) < 0.35) continue;
      const busy = liveliness(land, ax, ay);
      for (const side of busy > 0.5 ? [-1, 1, -1, 1, -1, 1, -1, 1] : [-1, 1]) {
        if (random() > 0.09 + 0.6 * busy) continue;
        // As far as the road runs straight, up to about 45 m, which keeps clear of most side streets.
        const most = 0.9 + random() * 2.3;
        const [bx, by] = deck[i + 1];
        const first = Math.atan2(by - ay, bx - ax);
        let j = i + 1;
        while (j + 1 < deck.length && Math.hypot(deck[j][0] - ax, deck[j][1] - ay) < most) {
          const way = Math.atan2(deck[j + 1][1] - deck[j][1], deck[j + 1][0] - deck[j][0]);
          if (Math.abs(Math.sin(way - first)) > 0.06) break;
          j++;
        }
        const [cx, cy] = deck[j];
        const length = Math.hypot(cx - ax, cy - ay);
        if (length < 0.5) continue;
        const [dx, dy] = [(cx - ax) / length, (cy - ay) / length];
        const off = side * (Math.max(widths?.[i] ?? usual, widths?.[j] ?? usual) + 0.06 + random() * 0.1);
        const at = (t: number): Vec2 => [ax + (cx - ax) * t - dy * off, ay + (cy - ay) * t + dx * off];
        if (![0, 0.25, 0.5, 0.75, 1].every((t) => isFree(...at(t)))) continue;
        const [x, y] = at(0.5);
        const [h0, h1] = [land.heightAt(...at(0)), land.heightAt(...at(1))];
        people.push({ act: 'walk', x, y, h: (h0 + h1) / 2 + 0.01, turn: facing(dx, dy), reach: length / 2, slope: (h1 - h0) / length }); // prettier-ignore
        // Now and then a few stop for a chat.
        if (random() < 0.1 * busy)
          people.push(...group(land, at(random()), 2 + ((random() * 3) | 0), random));
      }
    }
  }
  return people;
}

/** A few people in a ring, facing each other. */
function group(land: SurveyedLand, [x, y]: Vec2, count: number, random: () => number): Person[] {
  const start = random() * 6.28;
  return Array.from({ length: count }, (_, k): Person => {
    const angle = start + (k / count) * 6.28;
    const [px, py] = [x + Math.cos(angle) * 0.055, y + Math.sin(angle) * 0.055];
    return { act: 'stand', x: px, y: py, h: land.heightAt(px, py) + 0.01, turn: facing(x - px, y - py) };
  });
}

/** Dancers packed towards the stage, and friends standing around the edge. */
function atParty(land: SurveyedLand, party: Party, count: number, random: () => number): Person[] {
  const [sx, sy] = [Math.cos(party.turn), -Math.sin(party.turn)];
  const spacing = new Spacing(0.052);
  const people: Person[] = [];
  for (let tries = 0; people.length < count && tries < count * 6; tries++) {
    const angle = random() * 6.28;
    const r = 0.06 + Math.sqrt(random()) * PARTY_ROOM;
    const [x, y] = [party.x + Math.cos(angle) * r, party.y + Math.sin(angle) * r];
    // The stage is at the front.
    const ahead = (x - party.x) * sx + (y - party.y) * sy;
    if (ahead > 0.2 || land.buildingAt(x, y) < 0.04 || land.roadAt(x, y) < 0.03 || land.shoreAt(x, y) < 0.1 || !spacing.take(x, y)) continue; // prettier-ignore
    const isDancing = r < 0.42 || random() < 0.4;
    const toStage = facing(party.x + sx * 0.4 - x, party.y + sy * 0.4 - y);
    people.push({ act: isDancing ? 'dance' : 'stand', x, y, h: party.h, turn: toStage + (random() - 0.5) * (isDancing ? 1.6 : 2.6) }); // prettier-ignore
  }
  return people;
}

/** The nearest open ground to each club, big enough for a dance floor. */
function outsideClubs(land: SurveyedLand, clubs: readonly Vec2[]): Party[] {
  return clubs.flatMap(([cx, cy]): Party[] => {
    for (let r = 0.5; r < 4.2; r += 0.22)
      for (let k = 0; k < 24; k++) {
        const [x, y] = [cx + Math.cos((k / 24) * 6.283) * r, cy + Math.sin((k / 24) * 6.283) * r];
        const isOpen = land.buildingAt(x, y) > 0.5 && land.roadAt(x, y) > 0.5 && land.shoreAt(x, y) > 0.6;
        if (isOpen)
          return [{ kind: 'club', x, y, h: land.heightAt(x, y) + 0.02, turn: facing(cx - x, cy - y) }];
      }
    return [];
  });
}

/** Which way the sea lies. */
function seaward(land: SurveyedLand, x: number, y: number): Vec2 | null {
  const e = 0.4;
  const [dx, dy] = [land.shoreAt(x - e, y) - land.shoreAt(x + e, y), land.shoreAt(x, y - e) - land.shoreAt(x, y + e)]; // prettier-ignore
  const length = Math.hypot(dx, dy);
  return length > 0.1 ? [dx / length, dy / length] : null;
}

/** Everyone on the sand, and in the water beside it, going by where the umbrellas stand. */
function onTheBeach(land: SurveyedLand, umbrellas: readonly Fixture[], random: () => number) {
  const crowds: Crowds = { people: [], parties: [], huts: [] };
  const [betweenParties, betweenHuts] = [new Spacing(15), new Spacing(7)];
  for (const { x, y, h, turn } of umbrellas) {
    const sea = seaward(land, x, y);
    const shore = land.shoreAt(x, y);
    if (!sea) continue;
    /** A spot straight ahead, this far from the waterline. */
    const ahead = (distance: number): Vec2 => [x + sea[0] * (shore - distance), y + sea[1] * (shore - distance)]; // prettier-ignore
    const isWide = shore > 1.5 && [0, 1, 2, 3].every((k) => land.isSand(x + Math.cos(k * 1.57) * 0.75, y + Math.sin(k * 1.57) * 0.75)); // prettier-ignore
    if (isWide && betweenParties.take(x, y)) {
      crowds.parties.push({ kind: 'beach', x, y, h: h + 0.01, turn: facing(...sea) });
      continue;
    }
    const [hx, hy] = ahead(1.35);
    if (shore > 1.1 && land.isSand(hx, hy) && betweenHuts.take(hx, hy))
      crowds.huts.push({ x: hx, y: hy, h: land.heightAt(hx, hy), turn: facing(...sea) });
    const beside = 1 + (random() < 0.55 ? 1 : 0);
    for (let k = 0; k < beside; k++) {
      const [px, py] = [x + Math.cos(turn) * 0.04 + (k ? 0.1 : -0.1) * Math.sin(turn), y - Math.sin(turn) * 0.04 + (k ? 0.1 : -0.1) * Math.cos(turn)]; // prettier-ignore
      crowds.people.push({ act: 'sunbathe', x: px, y: py, h: land.heightAt(px, py), turn });
    }
    if (random() < 0.42) {
      const [px, py] = ahead(0.14 + random() * 0.5);
      const reach = 0.8 + random() * 1.6;
      const ends = [-1, 1].map((s): Vec2 => [px - sea[1] * reach * s, py + sea[0] * reach * s]);
      if (ends.every(([a, b]) => land.isSand(a, b) && land.shoreAt(a, b) > 0.03))
        crowds.people.push({ act: 'stroll', x: px, y: py, h: land.heightAt(px, py), turn: facing(-sea[1], sea[0]), reach }); // prettier-ignore
    }
    if (random() < 0.3) {
      const [px, py] = ahead(-0.15 - random() * 0.7);
      if (land.shoreAt(px, py) < -0.08) crowds.people.push({ act: 'swim', x: px, y: py, h: 0, turn: random() * 6.28 }); // prettier-ignore
    }
    if (random() < 0.12) crowds.people.push(...group(land, ahead(0.5 + random()), 3, random));
  }
  return crowds;
}

/** Where people are. Clubs are given by position on the map, umbrellas by the plan for the streets. */
export function planCrowds(
  land: SurveyedLand,
  umbrellas: readonly Fixture[],
  clubs: readonly Vec2[],
): Crowds {
  const random = createRandom(1986);
  const beach = onTheBeach(land, umbrellas, random);
  const parties = [...outsideClubs(land, clubs), ...beach.parties];
  const nearby = ({ x, y }: Fixture) => parties.some((p) => Math.hypot(p.x - x, p.y - y) < PARTY_ROOM + 0.1);
  return {
    parties,
    huts: beach.huts.filter((hut) => !nearby(hut)),
    people: [
      ...onPavements(land, random),
      ...beach.people.filter((person) => !nearby(person)),
      ...parties.flatMap((party) => atParty(land, party, party.kind === 'club' ? 74 : 58, random)),
    ],
  };
}

/** Whether something would stand in the way of a party or a hut. */
export const isInTheWay = ({ parties, huts }: Crowds, { x, y }: Fixture) =>
  parties.some((p) => Math.hypot(p.x - x, p.y - y) < PARTY_ROOM) ||
  huts.some((p) => Math.hypot(p.x - x, p.y - y) < 5 * METRE);
