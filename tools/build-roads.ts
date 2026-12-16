// Plans the road network over this project's own terrain and writes src/data/roads.json.
// Every road is routed by cost: flat ground is cheap, slopes and swamp are dear,
// water needs a bridge, and following an existing road is cheapest of all.
import { writeFileSync } from 'node:fs';
import { createRandom, noise } from '../src/domain/geometry';
import { PLACES } from '../src/data/places';
import { buildWorld } from '../src/guide-data';

type Point = [number, number];
interface Stretch {
  c: number;
  cells?: number[];
  pts?: Point[];
}

const { land: geo, pins } = buildWorld(2048, []);
const S = 2.5,
  X0 = 40,
  Y0 = -95,
  NX = Math.ceil(810 / S),
  NY = Math.ceil(1290 / S),
  N = NX * NY;
const px = (i: number) => X0 + i * S;
const py = (j: number) => Y0 + j * S;
const base = new Float32Array(N),
  road = new Uint8Array(N),
  H = new Float32Array(N),
  D = new Float32Array(N);
for (let j = 0; j < NY; j++)
  for (let i = 0; i < NX; i++) {
    const o = j * NX + i;
    H[o] = geo.heightAt(px(i), py(j));
    D[o] = geo.shoreAt(px(i), py(j));
  }
for (let j = 0; j < NY; j++)
  for (let i = 0; i < NX; i++) {
    const o = j * NX + i,
      x = px(i),
      y = py(j);
    if (D[o] < 0.6) {
      base[o] = 9;
      continue;
    }
    const { wetland: wet } = geo.coverAt(x, y);
    base[o] =
      1 +
      Math.max(0, 5 - D[o]) * 0.35 +
      (wet > 0.5 ? 0.5 : 0) +
      Math.max(0, H[o] - 12) * 0.06 +
      noise(x / 17, y / 17) * 1.5;
  }
const cell = ([x, y]: Point) =>
  Math.min(NY - 1, Math.max(0, Math.round((y - Y0) / S))) * NX +
  Math.min(NX - 1, Math.max(0, Math.round((x - X0) / S)));
const DIR = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
  [2, 1],
  [2, -1],
  [-2, 1],
  [-2, -1],
  [1, 2],
  [1, -2],
  [-1, 2],
  [-1, -2],
];

function route(a: Point, b: Point, cls: number) {
  const s = cell(a),
    t = cell(b),
    g = new Float32Array(N).fill(Infinity),
    from = new Int32Array(N).fill(-1),
    heap: Point[] = [[0, s]];
  const tx = t % NX,
    ty = (t / NX) | 0;
  g[s] = 0;
  const push = (v: Point) => {
    heap.push(v);
    let i = heap.length - 1;
    while (i) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const r = heap[0],
      l = heap.pop()!;
    if (heap.length) {
      heap[0] = l;
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[i][0] <= heap[c][0]) break;
        [heap[c], heap[i]] = [heap[i], heap[c]];
        i = c;
      }
    }
    return r;
  };
  while (heap.length) {
    const [, o] = pop();
    if (o === t) break;
    const i = o % NX,
      j = (o / NX) | 0;
    for (const [dx, dy] of DIR) {
      const u = i + dx,
        v = j + dy;
      if (u < 0 || v < 0 || u >= NX || v >= NY) continue;
      const q = v * NX + u,
        len = Math.hypot(dx, dy),
        climb = Math.abs(H[q] - H[o]) / (len * S);
      // Highways keep to themselves; smaller roads are glad to share.
      const share = road[q] ? (cls === 0 ? (road[q] === 1 ? 0.3 : 0.8) : 0.35) : 1;
      const c = g[o] + len * (base[q] * share + climb * climb * (cls ? 14 : 26));
      if (c < g[q]) {
        g[q] = c;
        from[q] = o;
        push([c + Math.hypot(u - tx, v - ty) * 0.3, q]);
      }
    }
  }
  const path: number[] = [];
  for (let o = t; o !== -1; o = from[o]) path.push(o);
  path.reverse();
  return path;
}
const out: Stretch[] = [];
function lay(cls: number, a: Point, b: Point) {
  const path = route(a, b, cls);
  // Only keep the parts that are new; shared stretches already exist.
  let run: number[] = [];
  const flush = () => {
    if (run.length > 2) out.push({ c: cls, cells: run });
    run = [];
  };
  path.forEach((o, k) => {
    const old = road[o] && road[o] <= cls + 1;
    if (!old) {
      if (!run.length && k) run.push(path[k - 1]);
      run.push(o);
    } else if (run.length) {
      run.push(o);
      flush();
    }
  });
  flush();
  for (const o of path) if (!road[o] || road[o] > cls + 1) road[o] = cls + 1;
}
const P = (k: keyof typeof PLACES, dx = 0, dy = 0): Point => [PLACES[k].x + dx, PLACES[k].y + dy];
const HIGH: Point[][] = [
  [P('gellhorn', 8, 4), P('raceway', 12, 0)],
  [P('raceway', 12, 0), P('capri', 8, 2)],
  [P('capri', 8, 2), P('watson', 4, -8)],
  [P('watson', 4, -8), P('hamlet', 10, 4)],
  [P('gellhorn', 8, 4), P('frogswater')],
  [P('frogswater'), P('ambrosia', 4, 10)],
  [P('ambrosia', 4, 10), P('belville')],
  [P('belville'), P('crosstown', 4, 0)],
  [P('capri', 8, 2), P('balsero', -10, 10)],
  [P('balsero', -10, 10), P('downtown', -10, 4)],
  [P('downtown', 4, 0), P('crosstown', 4, 0)],
  [P('downtown', -10, 4), P('downtown', 4, 0)],
  [P('gellhorn', 8, 4), P('grayson')],
  [P('grayson'), P('moreau', 0, 6)],
  [P('moreau', 0, 6), P('millport')],
  [P('millport'), P('waning', -4, 0)],
  [P('waning', -4, 0), P('decor')],
  [P('decor'), P('downtown', 4, 0)],
  [P('balsero', -10, 10), P('southside', -12, 0)],
  [P('southside', -12, 0), P('hamlet', 10, 4)],
  [P('hamlet', 10, 4), [634, 930]],
];
const KEYS: Point[] = [
  [634, 930],
  [664, 986],
  [693, 1032],
  [662, 1056],
  [630, 1072],
  P('keylento'),
  [548, 1102],
  P('abismo'),
  P('maroon'),
  [452, 1132],
  P('southwind'),
  P('milezero', 2, -4),
];
const MAIN: Point[][] = [
  [P('ambrosia'), P('emerald', 6, -4)],
  [P('emerald', 6, -4), P('buckskin', -6, -8)],
  [P('buckskin', -6, -8), [396, 650]],
  [[396, 650], P('bigpine')],
  [[420, 675], P('cottonmouth', -20, 2)],
  [P('cottonmouth', -20, 2), P('watson')],
  [P('hamlet'), P('pelican', 6, -8)],
  [P('pelican', 6, -8), P('wetman', 4, -22)],
  [P('grayson'), P('bonanza')],
  [P('bonanza'), P('moreau')],
  [P('tallaloko'), P('millport')],
  [P('manifest'), P('prison')],
  [P('prison'), P('gellhorn')],
  [P('manifest'), P('grayson')],
  [P('ambrosia'), [462, 350]],
  [
    [462, 350],
    [640, 345],
  ],
  [[640, 345], P('millport')],
  [[640, 345], P('belville')],
  [
    [438, 380],
    [400, 250],
  ],
  [[400, 250], P('moreau')],
  [P('kalaga', -20, 14), P('moreau')],
  [P('raceway', 12, 0), P('emerald')],
  [P('downtown'), P('littlecuba')],
  [P('littlecuba'), P('salton')],
  [P('salton'), P('vcia', 14, -6)],
  [P('southside'), P('peacock')],
  [P('peacock'), P('peacockest')],
  [P('peacockest'), P('hamlet')],
  [P('crosstown'), P('rockridge')],
  [P('rockridge'), P('balsero')],
  [P('laperle'), P('stockyard')],
  [P('bayside'), P('downtown')],
  [P('tequesta'), P('downtown')],
  [P('tequesta'), P('peacock')],
];
const CAUSEWAYS: Point[][] = [
  [P('bayside', 4, 0), P('vespucci'), P('casanova', -1, 0), [799, 652]],
  [P('decor', 4, -2), P('leaflinks'), P('washington', -2, 2)],
  [P('downtown', 8, -2), P('waxman'), P('starfish'), [801, 686]],
  [P('downtown', 8, 8), P('port'), [801, 722]],
  [P('peacock', 8, -2), P('catalan'), P('gloriana', 0, 8), P('gloriana', 1, 18)],
  [
    [796, 586],
    [795, 622],
    [799, 660],
    [800, 694],
    [802, 740],
  ],
  [P('watson', -10, -8), [282, 748], P('bobcat')],
  [P('capri', -6, 0), P('belpoint')],
];
for (const [a, b] of HIGH) lay(0, a, b);
out.push({ c: 0, pts: KEYS });
for (const c of CAUSEWAYS) out.push({ c: 1, pts: c });
for (const [a, b] of MAIN) lay(1, a, b);
// Country lanes out to wherever pins gather away from town.
const hubs = new Map<string, { n: number; x: number; y: number }>();
for (const p of pins) {
  if (p.underwater || p.x > 752 || p.y > 985 || geo.urbanAt(p.x, p.y) > 0.1 || geo.shoreAt(p.x, p.y) < 2.5)
    continue;
  const k = `${Math.round(p.x / 24)},${Math.round(p.y / 24)}`,
    h = hubs.get(k) || { n: 0, x: 0, y: 0 };
  h.n++;
  h.x += p.x;
  h.y += p.y;
  hubs.set(k, h);
}
const list = [...hubs.values()]
  .filter((h) => h.n >= 3)
  .map((h) => ({ n: h.n, at: [h.x / h.n, h.y / h.n] as Point }))
  .sort((a, b) => b.n - a.n);
const net = () => {
  const r: number[] = [];
  for (let o = 0; o < N; o++) if (road[o]) r.push(o);
  return r;
};
for (const h of list) {
  let best = 0,
    bd = Infinity;
  for (const o of net()) {
    const d = Math.hypot(px(o % NX) - h.at[0], py((o / NX) | 0) - h.at[1]);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  if (bd > 5 && bd < 90) lay(2, h.at, [px(best % NX), py((best / NX) | 0)]);
}
// Back roads: a loose web between all of those, so no stretch of country is left empty.
const random = createRandom(31);
const spots: Point[] = [];
for (let i = 0; i < 6000; i++) {
  const [x, y] = [X0 + random() * NX * S, Y0 + random() * NY * S];
  const isRural = geo.shoreAt(x, y) > 7 && geo.urbanAt(x, y) < 0.03 && x < 748 && y < 960;
  if (!isRural || geo.heightAt(x, y) > 30 || (geo.coverAt(x, y).wetland > 0.6 && random() < 0.75)) continue;
  if (spots.every(([a, b]) => Math.hypot(a - x, b - y) > 30)) spots.push([x, y]);
}
for (const spot of spots) {
  // One way in and another way out, so most lanes go somewhere.
  const ways: Point[] = [];
  const reachable = net()
    .map((o): Point => [px(o % NX), py((o / NX) | 0)])
    .map((p) => ({ p, d: Math.hypot(p[0] - spot[0], p[1] - spot[1]) }))
    .filter(({ d }) => d > 6 && d < 70)
    .sort((a, b) => a.d - b.d);
  for (const { p, d } of reachable) {
    const isApart = ways.every((w) => {
      const cosine =
        ((w[0] - spot[0]) * (p[0] - spot[0]) + (w[1] - spot[1]) * (p[1] - spot[1])) /
        (d * Math.hypot(w[0] - spot[0], w[1] - spot[1]));
      return cosine < -0.2;
    });
    if (isApart) ways.push(p);
    if (ways.length === 2) break;
  }
  for (const way of ways) lay(2, spot, way);
}
// Straighten the grid steps into smooth lines.
const rdp = (p: Point[], e: number): Point[] => {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let m = 0,
    k = 0;
  p.forEach((q, i) => {
    const d = Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / l;
    if (d > m) {
      m = d;
      k = i;
    }
  });
  return m > e ? [...rdp(p.slice(0, k + 1), e).slice(0, -1), ...rdp(p.slice(k), e)] : [a, b];
};
const tidy = ({ c, cells, pts }: Stretch) =>
  pts ??
  rdp(
    cells!.map((o): Point => [px(o % NX), py((o / NX) | 0)]),
    c === 0 ? 2.6 : 1.9,
  );
const roads = out
  .map((s) => ({ c: s.c, p: tidy(s).map(([x, y]): Point => [+x.toFixed(1), +y.toFixed(1)]) }))
  .filter(({ p }) => p.length > 1);
writeFileSync(
  new URL('../src/data/roads.json', import.meta.url),
  JSON.stringify(roads.map(({ c, p }) => [c, p])),
);
const len = [0, 0, 0];
for (const { c, p } of roads)
  for (let i = 0; i + 1 < p.length; i++) len[c] += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
console.log(
  `${roads.length} roads. Length: highways ${len[0] | 0}, main ${len[1] | 0}, lanes ${len[2] | 0}. ${list.length} rural hubs, ${spots.length} back-road junctions.`,
);
