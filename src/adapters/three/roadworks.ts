import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, type Vector3 } from 'three'; // prettier-ignore
import type { Road } from '../../domain/landform';
import { paintRoad } from '../../domain/road-markings';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { FOG, NOISE, TARMAC } from './shaders';
import { keepOnCard } from './geometry-kit';
import type { SharedUniforms } from './uniforms';

/** What a surface is made of. The shader tells them apart by number. */
const HIGHWAY = 0;
const STREET = 1;
const WHITE = 2;
const CONCRETE = 3;
const STEEL = 4;
const SLEEPER = 5;
const YELLOW = 6;

/** Paint is kept in blocks this wide, and only the blocks close to the camera are drawn. */
const BLOCK = 60;
const PAINT_RANGE = 150;
/** A strip between carriageways narrower than this has a concrete barrier in it. */
const BARRIER = 0.16;

const VERTEX = /* glsl */ `attribute float made; uniform float uRise; varying vec3 vP,vNn; varying float vM;
  void main(){ vec4 w=vec4(position,1.); vM=made; vNn=normal; w.y=mix(min(w.y,.9),w.y,max(uRise,.0)); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** The same colours as the road on the ground, so a bridge carries on where the land stops. */
const FRAGMENT = /* glsl */ `uniform float uD; varying vec3 vP,vNn; varying float vM; ${NOISE} ${FOG} ${TARMAC}
  void main(){ float px=uPx*distance(cameraPosition,vP)/uD, close=1.-smoothstep(.09,.34,px); vec3 n=normalize(vNn); if(!gl_FrontFacing&&abs(n.y)<.5) n=-n;
    vec3 L=c_amb*(.72+.2*n.y)+c_sun*max(0.,dot(n,uDir))*.74, asph=tarmac(vP.xz,px); vec3 c;
    if(vM<.5) c=mix(c_hw,asph,smoothstep(0.,.85,close))*mix(L*1.12,vec3(dot(L,vec3(.33)))*1.2,.4);
    else if(vM<1.5) c=mix(farRoad(),asph,close)*L*1.1;
    else if(vM<2.5){ if(px>.07) discard; c=c_road*mix(1.,.62,uNight)*L*1.1; }
    else if(vM<3.5) c=mix(c_rock,c_road,.5)*L;
    else if(vM<4.5){ if(px>.09) discard; c=mix(vec3(.62,.65,.7),c_road,.25)*L*1.15; }
    else if(vM<5.5){ if(px>.05) discard; c=mix(c_rock,vec3(.34,.27,.25),.7)*L; }
    else { if(px>.07) discard; c=vec3(.93,.66,.2)*mix(1.,.62,uNight)*L*1.1; }
    c=mix(c,mix(c_road,c_hw,1.-step(.5,vM)),uPlain);
    if(vM<1.5) c=mix(c,vec3(1.,.63,.24)*(vM<.5?.95:.4),uNight*(1.-close)*.8); c+=c_hw*uNight*.02; gl_FragColor=vec4(haze(c,vP),1.); }`;

type Point = readonly [x: number, h: number, z: number];

/** Tells whether another road crosses at a point of a road, so no markings are painted through it. */
function findJunctions(roads: readonly Road[]) {
  const CELL = 1.6;
  const cells = new Map<
    string,
    { road: number; x: number; y: number; dx: number; dy: number; reach: number }[]
  >();
  roads.forEach(({ deck, halfWidth = 0.3 }, road) =>
    deck.forEach(([x, y], i) => {
      const [a, b] = [deck[Math.max(0, i - 1)], deck[Math.min(deck.length - 1, i + 1)]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      const entry = { road, x, y, dx: (b[0] - a[0]) / length, dy: (b[1] - a[1]) / length, reach: halfWidth };
      const cell = cells.get(key);
      if (cell) cell.push(entry);
      else cells.set(key, [entry]);
    }),
  );
  const meets = (road: number, i: number) => {
    const { deck, roadClass } = roads[road];
    const at = deck[i];
    if (!at) return false;
    const next = deck[Math.min(deck.length - 1, i + 1)];
    const before = deck[Math.max(0, i - 1)];
    const length = Math.hypot(next[0] - before[0], next[1] - before[1]) || 1;
    const [dx, dy] = [(next[0] - before[0]) / length, (next[1] - before[1]) / length];
    const [ci, cj] = [Math.floor(at[0] / CELL), Math.floor(at[1] / CELL)];
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (const o of cells.get(`${ci + a},${cj + b}`) ?? []) {
          if (o.road === road || Math.hypot(o.x - at[0], o.y - at[1]) > o.reach + 0.3) continue;
          // Streets pass under highways without stopping them.
          if (roadClass === 0 && roads[o.road].roadClass !== 0) continue;
          if (Math.abs(dx * o.dy - dy * o.dx) > 0.3 || roads[o.road].roadClass === 0) return true;
        }
    return false;
  };
  const known = roads.map(({ deck }) => new Int8Array(deck.length).fill(-1));
  return (road: number, i: number) => {
    const answers = known[road];
    if (i < 0 || i >= answers.length) return false;
    if (answers[i] < 0) answers[i] = meets(road, i) ? 1 : 0;
    return answers[i] === 1;
  };
}

/** Flat pieces collected into one shape. */
class Pieces {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly made: number[] = [];

  quad(a: Point, b: Point, c: Point, d: Point, n: Point, kind: number) {
    for (const p of [a, b, c, c, b, d]) {
      this.position.push(...p);
      this.normal.push(...n);
      this.made.push(kind);
    }
  }
  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('made', new BufferAttribute(new Float32Array(this.made), 1));
    geometry.computeBoundingSphere();
    return keepOnCard(geometry);
  }
}

const UP: Point = [0, 1, 0];

/** Points straight across a road. */
const acrossAt = (deck: Road['deck'], i: number) => {
  const [a, b] = [deck[Math.max(0, i - 1)], deck[Math.min(deck.length - 1, i + 1)]];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length] as const;
};
/** A spot to the side of a road, as far above its deck as asked. */
const beside = (deck: Road['deck'], i: number, off: number, lift: number): Point => {
  const [nx, ny] = acrossAt(deck, i);
  return [deck[i][0] + nx * off, deck[i][2] + lift, deck[i][1] + ny * off];
};

/** Bridges, barriers and railway tracks, as one shape. */
function buildStructures(land: SurveyedLand) {
  const solid = new Pieces();
  for (const { deck, halfWidth = 0.3, widths, roadClass } of land.bridges) {
    const kind = roadClass === 0 ? HIGHWAY : STREET;
    const half = (i: number) => widths?.[i] ?? halfWidth;
    for (let i = 0; i + 1 < deck.length; i++) {
      const j = i + 1;
      const strip = (from: (k: number) => number, to: (k: number) => number, low: number, high: number, n: Point, made: number) =>
        solid.quad(beside(deck, i, from(i), low), beside(deck, j, from(j), low), beside(deck, i, to(i), high), beside(deck, j, to(j), high), n, made);
      strip((k) => -half(k), half, 0.05, 0.05, UP, kind);
      const [nx, ny] = acrossAt(deck, i);
      for (const side of [-1, 1]) {
        const edge = (k: number) => half(k) * side;
        const inner = (k: number) => (half(k) - 0.03) * side;
        strip(edge, edge, -0.1, 0.11, [nx * side, 0, ny * side], CONCRETE);
        strip(inner, inner, 0.05, 0.11, [-nx * side, 0, -ny * side], CONCRETE);
        strip(edge, inner, 0.11, 0.11, UP, CONCRETE);
      }
      // Pillars, wherever there's height enough to see them.
      const [x, y, h] = deck[i];
      if (i % 10 !== 4 || h - land.heightAt(x, y) < 0.35) continue;
      for (const off of half(i) > 0.6 ? [-half(i) * 0.55, half(i) * 0.55] : [0]) {
        const [cx, cz, r] = [x + nx * off, y + ny * off, 0.07];
        const foot = land.heightAt(cx, cz) - 0.2;
        for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const [sx, sz] = [cx + dx * r, cz + dz * r];
          const [ox, oz] = [-dz * r, dx * r];
          solid.quad([sx - ox, foot, sz - oz], [sx - ox, h - 0.05, sz - oz], [sx + ox, foot, sz + oz], [sx + ox, h - 0.05, sz + oz], [dx, 0, dz], CONCRETE);
        }
      }
    }
  }

  // A concrete barrier down the middle of highways whose carriageways nearly touch.
  for (const { deck, medians, roadClass } of land.roads) {
    if (roadClass !== 0 || !medians) continue;
    for (let i = 0; i + 2 < deck.length; i += 2) {
      const j = i + 2;
      if (!medians[i] || !medians[j] || medians[i] > BARRIER || medians[j] > BARRIER) continue;
      const [nx, ny] = acrossAt(deck, i);
      for (const side of [-1, 1]) solid.quad(beside(deck, i, side * 0.024, 0), beside(deck, j, side * 0.024, 0), beside(deck, i, side * 0.01, 0.1), beside(deck, j, side * 0.01, 0.1), [nx * side * 0.95, 0.3, ny * side * 0.95], CONCRETE);
      solid.quad(beside(deck, i, -0.01, 0.1), beside(deck, j, -0.01, 0.1), beside(deck, i, 0.01, 0.1), beside(deck, j, 0.01, 0.1), UP, CONCRETE);
    }
  }

  for (const { deck } of land.rails)
    for (let i = 0; i + 2 < deck.length; i += 2) {
      const j = i + 2;
      for (const side of [-1, 1]) solid.quad(beside(deck, i, side * 0.05, 0.055), beside(deck, j, side * 0.05, 0.055), beside(deck, i, side * 0.06, 0.055), beside(deck, j, side * 0.06, 0.055), UP, STEEL);
      // Five sleepers to a stretch, laid straight across.
      const [p, q] = [deck[i], deck[j]];
      const [nx, ny] = acrossAt(deck, i);
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5;
        const [x, h, y] = [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t + 0.038, p[1] + (q[1] - p[1]) * t];
        const corner = (a: number, b: number): Point => [x + nx * a * 0.092 + ny * b * 0.016, h, y + ny * a * 0.092 - nx * b * 0.016];
        solid.quad(corner(-1, -1), corner(-1, 1), corner(1, -1), corner(1, 1), UP, SLEEPER);
      }
    }
  return solid.build();
} // prettier-ignore

/** Every line on the roads and runways, one shape for each block. */
function buildPaint(land: SurveyedLand) {
  const blocks = new Map<string, Pieces>();
  const isJunction = findJunctions(land.roads);
  land.roads.forEach((road, index) => {
    const { deck, roadClass, halfWidth = 0.3, widths } = road;
    // Paint hugs the ground, which may lean, but stays up on the deck of a bridge.
    const isRaised = deck.map(([x, y, h]) => h > land.heightAt(x, y) + 0.06);
    const spot = (i: number, off: number): Point => {
      const [x, h, y] = beside(deck, i, off, 0.035);
      return [x, isRaised[i] ? h + 0.025 : land.heightAt(x, y) + 0.02, y];
    };
    const stripes = paintRoad(road, {
      isJunction: (i) => isJunction(index, i),
      isTown: (i) => roadClass > 0 && land.urbanAt(deck[i][0], deck[i][1]) > 0.35,
      isEdge: (i, side) => {
        const [x, , y] = beside(deck, i, side * ((widths?.[i] ?? halfWidth) + 0.16), 0);
        return isRaised[i] || land.roadAt(x, y) > 0.02;
      },
    });
    for (const { paint, from, to, share, start, end, width } of stripes) {
      // Where a highway splits, its middle runs over the grass between the two halves.
      const isOff = [[from, start], [to, end]].some(([i, off]) => {
        const [x, , y] = beside(deck, i, off, 0);
        return !isRaised[i] && land.roadAt(x, y) > 0.02;
      });
      if (isOff) continue;
      const key = `${Math.floor(deck[from][0] / BLOCK)},${Math.floor(deck[from][1] / BLOCK)}`;
      const block = blocks.get(key) ?? new Pieces();
      blocks.set(key, block);
      const [a, c] = [spot(from, start), spot(from, start + width)];
      const part = (p: Point, q: Point): Point => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share, p[2] + (q[2] - p[2]) * share];
      block.quad(a, part(a, spot(to, end)), c, part(c, spot(to, end + width)), UP, paint === 'white' ? WHITE : YELLOW);
    }
  });

  for (const { deck, halfWidth = 1.6 } of land.runways) {
    const [p, q] = [deck[0], deck[deck.length - 1]];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [dx, dy] = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
    const block = new Pieces();
    blocks.set(`runway ${p[0]},${p[1]}`, block);
    const spot = (far: number, off: number): Point => {
      const [x, y] = [p[0] + dx * far - dy * off, p[1] + dy * far + dx * off];
      return [x, land.heightAt(x, y) + 0.025, y];
    };
    /** Split along the way, so long lines lie on the ground. */
    const paint = (from: number, to: number, off: number, width: number) => {
      const n = Math.ceil((to - from) / 1.6);
      for (let k = 0; k < n; k++) {
        const [a, b] = [from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n];
        block.quad(spot(a, off), spot(b, off), spot(a, off + width), spot(b, off + width), UP, WHITE);
      }
    };
    for (const side of [-1, 1]) paint(0.6, length - 0.6, side * (halfWidth - 0.1) - 0.03, 0.06);
    for (let far = 8; far < length - 9; far += 3.6) paint(far, far + 2.2, -0.03, 0.06);
    // Bars at each end, and the broad blocks that pilots aim for.
    for (const at of [0.8, length - 3]) for (let k = 0; k < 6; k++) for (const side of [-1, 1]) paint(at, at + 2.2, side * (0.16 + k * 0.2) - 0.05, 0.11);
    for (const at of [length * 0.2, length * 0.8 - 2]) for (const side of [-1, 1]) paint(at, at + 2, side * 0.62 - 0.17, 0.34);
  }
  return [...blocks.values()].map((b) => b.build());
} // prettier-ignore

/** Bridges at their real width, barriers, rails, and everything painted on the roads. */
export function createRoadworks(land: SurveyedLand, uniforms: SharedUniforms, header: string) {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: header + FRAGMENT,
    side: DoubleSide,
    // Paint lies on the road, and the road on the ground. Nudge both towards the eye.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  const group = new Group();
  const structures = new Mesh(buildStructures(land), material);
  structures.frustumCulled = false;
  const painted = buildPaint(land).map((shape) => new Mesh(shape, material));
  group.add(structures, ...painted);
  return {
    group,
    update(camera: Vector3) {
      for (const mesh of painted) {
        const { center, radius } = mesh.geometry.boundingSphere!;
        mesh.visible = center.distanceTo(camera) < radius + PAINT_RANGE;
      }
    },
  };
} // prettier-ignore
