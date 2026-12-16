import type { Road, RoadClass } from './landform';

/** What a stripe is painted with. */
export type Paint = 'white' | 'yellow';

/** A painted stripe along one stretch of road, with distances to the side of its centre at both ends. */
export interface Stripe {
  paint: Paint;
  /** First and last spot of the deck it covers. */
  from: number;
  to: number;
  /** How much of the last stretch is painted, for dashes. */
  share: number;
  /** Nearer edge at the start and the end, and how wide the stripe is. */
  start: number;
  end: number;
  width: number;
}

/** A lane is about 3.7 m wide. */
const LANE = 0.27;
const THIN = 0.012;
/** The longest straight stretch that is drawn as one piece. */
const LONGEST = 8;

interface Lie {
  /** Whether another road crosses at a spot. */
  isJunction: (i: number) => boolean;
  isTown: (i: number) => boolean;
  /** Whether the road really ends on that side: -1 or 1. It doesn't where a slip road joins. */
  isEdge: (i: number, side: number) => boolean;
}

/** Where the deck runs straight enough for one long piece: each spot that has to be kept. */
function pieces({ deck }: Road, isBreak: (i: number) => boolean): number[] {
  const stops = [0];
  let from = 0;
  for (let i = 1; i < deck.length; i++) {
    const [a, b] = [deck[from], deck[i]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let bends = i - from > LONGEST;
    for (let k = from + 1; k < i && !bends; k++) {
      const t = (k - from) / (i - from);
      const off =
        Math.abs((b[0] - a[0]) * (a[1] - deck[k][1]) - (a[0] - deck[k][0]) * (b[1] - a[1])) / length;
      bends = off > 0.005 || Math.abs(a[2] + (b[2] - a[2]) * t - deck[k][2]) > 0.006;
    }
    if (bends || isBreak(i - 1) !== isBreak(i)) {
      from = i - 1 > from ? i - 1 : i;
      stops.push(from);
      if (from !== i && isBreak(i - 1) !== isBreak(i)) stops.push((from = i));
    }
  }
  if (stops[stops.length - 1] !== deck.length - 1) stops.push(deck.length - 1);
  return stops;
}

/** What's known about the width of a road at each of its spots. */
export interface Widths {
  roadClass: RoadClass;
  halfWidth?: number;
  widths?: ArrayLike<number>;
  medians?: ArrayLike<number>;
}
/** How many lanes fit on one side of a road, and where the first begins, at one spot. */
export function lanesAt(road: Widths, i: number) {
  const { halfWidth = 0.3, widths, medians } = road;
  const half = widths?.[i] ?? halfWidth;
  const median = medians?.[i] ?? 0;
  // A highway without a strip down the middle is a ramp or one carriageway, and runs one way.
  const isOneWay = road.roadClass === 0 && median === 0;
  const [inner, outer] = isOneWay ? [-half + 0.06, half - 0.06] : [median + (median ? 0.07 : 0), half - (road.roadClass === 0 ? 0.08 : 0.03)]; // prettier-ignore
  return { half, median, isOneWay, inner, outer, lanes: Math.max(1, Math.round((outer - inner) / LANE)) };
}

/** Everything painted along a road, as it is in Florida: yellow down the middle, white to the right of it. */
export function paintRoad(road: Road, { isJunction, isTown, isEdge }: Lie): Stripe[] {
  const { deck, roadClass } = road;
  const stripes: Stripe[] = [];
  const stops = pieces(road, isJunction);
  const line = (paint: Paint, a: number, b: number, start: number, end: number, width = THIN, share = 1) =>
    stripes.push({ paint, from: a, to: b, share, start, end, width });

  for (let s = 0; s + 1 < stops.length; s++) {
    const [a, b] = [stops[s], stops[s + 1]];
    if (isJunction(a) || isJunction(b)) continue;
    const [p, q] = [lanesAt(road, a), lanesAt(road, b)];
    if (p.half < 0.19) continue;
    const hasEdge = (side: number) => isEdge(a, side) && isEdge(b, side);
    if (roadClass === 0) {
      line('yellow', a, b, p.isOneWay ? p.inner - THIN : p.inner - 0.02, q.isOneWay ? q.inner - THIN : q.inner - 0.02); // prettier-ignore
      if (hasEdge(1)) line('white', a, b, p.outer, q.outer);
      if (!p.isOneWay) {
        line('yellow', a, b, -p.inner + 0.02 - THIN, -q.inner + 0.02 - THIN);
        if (hasEdge(-1)) line('white', a, b, -p.outer - THIN, -q.outer - THIN);
      }
      continue;
    }
    if (roadClass === 1) for (const side of [0.01, -0.01 - THIN]) line('yellow', a, b, side, side);
    if (!isTown(a) && p.half > 0.24)
      for (const side of [-1, 1])
        if (hasEdge(side)) line('white', a, b, side * (p.half - 0.04), side * (q.half - 0.04));
  }
  // Dashes: one stretch painted, the next one bare.
  for (let i = 2; i + 2 < deck.length; i += 2) {
    if (isJunction(i) || isJunction(i + 1)) continue;
    const { half, inner, outer, lanes, isOneWay } = lanesAt(road, i);
    if (half < 0.19) continue;
    if (roadClass === 2) line('yellow', i, i + 1, -THIN / 2, -THIN / 2, THIN, 0.5);
    for (let k = 1; k < lanes; k++) {
      const off = inner + ((outer - inner) * k) / lanes;
      for (const side of isOneWay ? [1] : [-1, 1]) line('white', i, i + 1, side * off - THIN / 2, side * off - THIN / 2, THIN, 0.5); // prettier-ignore
    }
  }
  if (roadClass === 0) return stripes;
  // In town, the last stretch before a junction has a stop line and a zebra crossing.
  for (let i = 1; i + 2 < deck.length; i++) {
    if (isJunction(i) || isJunction(i + 1) || !isTown(i)) continue;
    const { half } = lanesAt(road, i);
    if (half < 0.19 || half > 0.85 || !(isJunction(i - 1) || isJunction(i + 2))) continue;
    for (let off = -half + 0.06; off < half - 0.05; off += 0.078)
      line('white', i, i + 1, off, off, 0.036, 0.5);
  }
  return stripes;
}
