import { Earcut } from 'three/src/extras/Earcut.js';
import { hullOutline, type Hull } from '../../domain/at-sea';
import { PIECE, STYLE } from '../../domain/building-kinds';
import { createRandom, type Vec2 } from '../../domain/geometry';
import { inset, signedArea, type Point3 } from '../../domain/roof-forms';
import { REACH, type ShapeSheet } from '../../domain/tiles';
import { DETAIL } from './building-forms';

const share = (value: number) => Math.max(0, Math.min(65535, Math.round(value * 65535)));
type Look = { piece: number; style: number; seed: number; level: number };

/** An upright shape with a flat top. */
function block(
  sheet: ShapeSheet,
  outline: readonly Vec2[],
  low: number,
  top: number,
  ground: number,
  look: Look,
) {
  const ring = signedArea(outline) < 0 ? [...outline].reverse() : outline;
  const add = (p: Vec2, h: number, n: Point3, along: number, piece = look.piece) =>
    sheet.corner(p[0], h, p[1], n[0], n[1], n[2], piece * 8 + look.style, [share(along / REACH), share(look.seed), share(top / REACH), share((ground + 1) / REACH)]); // prettier-ignore
  let along = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length < 1e-5) return;
    if (along + length > REACH) along = 0;
    const n: Point3 = [(q[1] - p[1]) / length, 0, (p[0] - q[0]) / length];
    const a = add(p, low, n, along);
    add(p, top, n, along);
    add(q, low, n, along + length);
    add(q, top, n, along + length);
    along += length;
    sheet.triangles(look.level, a, a + 1, a + 2, a + 2, a + 1, a + 3);
  });
  const lid = look.piece === PIECE.wall ? PIECE.roof : look.piece;
  const first = ring.map((p) => add(p, top, [0, 1, 0], 0, lid));
  sheet.triangles(look.level, ...Earcut.triangulate(ring.flat()).map((i) => first[i]));
}

/** A timber deck on posts that sticks out this many metres beyond an outline. */
export function buildDeck(
  sheet: ShapeSheet,
  outline: readonly Vec2[],
  lift: number,
  margin: number,
  ground: number,
  scale: number,
) {
  const wood: Look = { piece: PIECE.hull, style: STYLE.house, seed: 0.5, level: DETAIL.small };
  const deck = (margin && inset(outline, -margin * scale)) || outline;
  block(sheet, deck, (lift - 0.4) * scale, lift * scale, ground, wood);
  // The posts stand just inside the edge.
  const post = inset(outline, (0.7 - margin) * scale) ?? outline;
  const half = 0.28 * scale;
  let since = Infinity;
  post.forEach((p, i) => {
    const q = post[(i + 1) % post.length];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let at = 0; at < length; at += 4.5 * scale) {
      since += 4.5 * scale;
      if (since < 3 * scale) continue;
      since = 0;
      const [x, y] = [p[0] + ((q[0] - p[0]) * at) / length, p[1] + ((q[1] - p[1]) * at) / length];
      block(sheet, [[x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]], -0.35, (lift - 0.3) * scale, ground, wood); // prettier-ignore
    }
  });
}

/** Metres from the water to the deck. */
const FREEBOARD = 8;

/** A ship where the survey found one: containers and a bridge on a freighter, rows of cabins on a liner. */
export function launchShip(sheet: ShapeSheet, hull: Hull, ground: number, scale: number) {
  const random = createRandom(Math.round(hull.x * 31 + hull.y * 17));
  const seed = random();
  const [dx, dy] = [Math.cos(hull.turn), Math.sin(hull.turn)];
  /** A box on deck. Lengths are shares of the ship, from its middle: forwards and to the right. */
  const box = (from: number, to: number, left: number, right: number, low: number, high: number, look: Partial<Look>) => {
    const corner = (u: number, v: number): Vec2 => [
      hull.x + dx * u * hull.length - dy * v * hull.width,
      hull.y + dy * u * hull.length + dx * v * hull.width,
    ];
    const ring = [corner(from, left), corner(to, left), corner(to, right), corner(from, right)];
    block(sheet, ring, low * scale, high * scale, ground, { piece: PIECE.wall, style: STYLE.flats, seed, level: DETAIL.small, ...look }); // prettier-ignore
  }; // prettier-ignore
  if (hull.length < 100 * scale) {
    // A yacht: white all over, with dark windows between its decks.
    const paint: Look = { piece: PIECE.trim, style: STYLE.shed, seed, level: DETAIL.large };
    const glass = { piece: PIECE.wall, style: STYLE.glass };
    block(sheet, hullOutline(hull), -0.35, 3.6 * scale, ground, paint);
    box(-0.36, 0.18, -0.38, 0.38, 3.6, 5.9, glass);
    box(-0.42, 0.2, -0.42, 0.42, 5.9, 6.5, paint);
    box(-0.28, 0.08, -0.3, 0.3, 6.5, 8.7, glass);
    box(-0.34, 0.1, -0.34, 0.34, 8.7, 9.2, paint);
    box(-0.14, -0.06, -0.12, 0.12, 9.2, 11.6, paint);
    return;
  }
  block(sheet, hullOutline(hull), -0.35, FREEBOARD * scale, ground, { piece: PIECE.hull, style: STYLE.shed, seed, level: DETAIL.large }); // prettier-ignore

  const white = { piece: PIECE.trim, style: STYLE.shed };
  // Liners are the longest and the slimmest.
  if (hull.length > 200 * scale && hull.length > hull.width * 7) {
    box(-0.45, 0.3, -0.43, 0.43, FREEBOARD, 17, { level: DETAIL.large });
    box(-0.42, 0.24, -0.37, 0.37, 17, 24, {});
    box(-0.36, 0.12, -0.28, 0.28, 24, 28, {});
    box(-0.3, -0.24, -0.12, 0.12, 28, 36, { piece: PIECE.hull, style: STYLE.shed });
    return;
  }
  // The bridge stands at the stern, as tall as it must be to see over the cargo.
  box(-0.46, -0.37, -0.4, 0.4, FREEBOARD, 25, {});
  box(-0.44, -0.38, -0.5, 0.5, 25, 27.5, white);
  box(-0.475, -0.455, -0.14, 0.14, FREEBOARD, 29, { piece: PIECE.hull, style: STYLE.shed });
  const bay = (13.5 * scale) / hull.length;
  for (let u = -0.34; u + bay < 0.34; u += bay)
    for (const v of [-0.44, -0.15, 0.14]) {
      const tiers = Math.floor(random() * 5);
      for (let t = 0; t < tiers; t++)
        box(u, u + bay * 0.92, v, v + 0.28, FREEBOARD + t * 2.6, FREEBOARD + (t + 1) * 2.6 - 0.1, { piece: PIECE.tiles, style: STYLE.flats, seed: random(), level: DETAIL.fine }); // prettier-ignore
    }
}
