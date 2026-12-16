import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { Road } from '../../domain/landform';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { MEDIAN } from './movers';
import { FOG, NOISE } from './shaders';
import type { SharedUniforms } from './uniforms';

/** What a surface is made of: 0 highway, 1 street, 2 paint, 3 concrete, 4 steel, 5 sleepers. */
const HIGHWAY = 0;
const STREET = 1;
const PAINT = 2;
const CONCRETE = 3;
const STEEL = 4;
const SLEEPER = 5;
const LANE = 0.25;

const VERTEX = /* glsl */ `attribute float made; uniform float uRise; varying vec3 vP,vNn; varying float vM;
  void main(){ vec4 w=vec4(position,1.); vM=made; vNn=normal; w.y=mix(min(w.y,.9),w.y,max(uRise,.0)); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** The same colours as the road on the ground, so a bridge carries on where the land stops. */
const FRAGMENT = /* glsl */ `uniform float uD; varying vec3 vP,vNn; varying float vM; ${NOISE} ${FOG}
  void main(){ float px=uPx*distance(cameraPosition,vP)/uD, near=1.-smoothstep(.05,.2,px); vec3 n=normalize(vNn); if(!gl_FrontFacing&&abs(n.y)<.5) n=-n;
    vec3 L=c_amb*(.72+.2*n.y)+c_sun*max(0.,dot(n,uDir))*.74, asph=c_asph*(.93+.12*vn(vP.xz*13.)*near), light=mix(c_road*.9,c_asph*1.25,.22); vec3 c;
    if(vM<.5) c=mix(c_hw,mix(asph,c_hw,.06),smoothstep(0.,.8,near))*mix(L*1.12,vec3(dot(L,vec3(.33)))*1.2,.4);
    else if(vM<1.5) c=mix(light,asph,near)*L*1.1;
    else if(vM<2.5){ if(px>.07) discard; c=c_road*mix(1.,.62,uNight)*L*1.1; }
    else if(vM<3.5) c=mix(c_rock,c_road,.5)*L;
    else if(vM<4.5){ if(px>.09) discard; c=mix(vec3(.62,.65,.7),c_road,.25)*L*1.15; }
    else { if(px>.05) discard; c=mix(c_rock,vec3(.34,.27,.25),.7)*L; }
    c=mix(c,mix(c_road,c_hw,1.-step(.5,vM)),uPlain);
    c+=c_hw*uNight*(vM<.5?mix(.14,.02,near):vM<1.5?.04:.02); gl_FragColor=vec4(haze(c,vP),1.); }`;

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
  return (road: number, i: number) => {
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
}

/** Bridges at their real width, and lane markings that follow each road's true centre. */
export function createRoadworks(land: SurveyedLand, uniforms: SharedUniforms, header: string) {
  const position: number[] = [];
  const normal: number[] = [];
  const made: number[] = [];
  const quad = (a: Point, b: Point, c: Point, d: Point, n: Point, kind: number) => {
    for (const p of [a, b, c, c, b, d]) {
      position.push(...p);
      normal.push(...n);
      made.push(kind);
    }
  };
  const acrossAt = (deck: Road['deck'], i: number) => {
    const [a, b] = [deck[Math.max(0, i - 1)], deck[Math.min(deck.length - 1, i + 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length] as const;
  };
  const strip = (deck: Road['deck'], i: number, from: number, to: number, lift: [number, number], n: Point, kind: number, share = 1) => {
    const [p, q] = [deck[i], deck[i + 1]];
    const [ax, ay] = acrossAt(deck, i);
    const [bx, by] = acrossAt(deck, i + 1);
    const end = [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share, p[2] + (q[2] - p[2]) * share];
    const at = (o: readonly number[], x: number, y: number, off: number, up: number): Point => [o[0] + x * off, o[2] + up, o[1] + y * off];
    quad(at(p, ax, ay, from, lift[0]), at(end, bx, by, from, lift[0]), at(p, ax, ay, to, lift[1]), at(end, bx, by, to, lift[1]), n, kind);
  };
  const up: Point = [0, 1, 0];

  for (const { deck, halfWidth = 0.3, roadClass } of land.bridges) {
    const kind = roadClass === 0 ? HIGHWAY : STREET;
    for (let i = 0; i + 1 < deck.length; i++) {
      strip(deck, i, -halfWidth, halfWidth, [0.05, 0.05], up, kind);
      const [nx, ny] = acrossAt(deck, i);
      for (const side of [-1, 1]) {
        const edge = halfWidth * side;
        strip(deck, i, edge, edge, [-0.1, 0.11], [nx * side, 0, ny * side], CONCRETE);
        strip(deck, i, edge, edge - 0.03 * side, [0.11, 0.11], up, CONCRETE);
      }
      // Pillars, wherever there's height enough to see them.
      const [x, y, h] = deck[i];
      if (i % 5 !== 2 || h < 0.35) continue;
      for (const off of halfWidth > 0.6 ? [-halfWidth * 0.55, halfWidth * 0.55] : [0]) {
        const [cx, cz, r] = [x + nx * off, y + ny * off, 0.07];
        for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const [sx, sz] = [cx + dx * r, cz + dz * r];
          const [ox, oz] = [-dz * r, dx * r];
          quad([sx - ox, -0.2, sz - oz], [sx - ox, h - 0.05, sz - oz], [sx + ox, -0.2, sz + oz], [sx + ox, h - 0.05, sz + oz], [dx, 0, dz], CONCRETE);
        }
      }
    }
  }

  const isJunction = findJunctions(land.roads);
  land.roads.forEach(({ deck, halfWidth = 0.3, roadClass }, road) => {
    if (halfWidth < 0.2) return;
    const lanes = Math.min(4, Math.floor((halfWidth - 0.06) / LANE));
    const lift: [number, number] = [0.065, 0.065];
    for (let i = 1; i + 2 < deck.length; i++) {
      if (isJunction(road, i) || isJunction(road, i + 1)) continue;
      const isTown = roadClass > 0 && land.urbanAt(deck[i][0], deck[i][1]) > 0.35;
      // Zebra crossings go on the last stretch before a junction.
      if (isTown && halfWidth < 0.75 && (isJunction(road, i - 1) || isJunction(road, i + 2))) {
        for (let off = -halfWidth + 0.06; off < halfWidth - 0.05; off += 0.078) strip(deck, i, off, off + 0.036, lift, up, PAINT, 0.22);
        continue;
      }
      if (halfWidth < 0.3) continue;
      // A solid pair down the middle, and dashes between lanes.
      const hasMedian = roadClass === 0 && halfWidth > MEDIAN;
      if (!hasMedian)
        for (const side of [-1, 1]) strip(deck, i, side * 0.018, side * 0.03, lift, up, PAINT);
      if (roadClass === 2) continue;
      for (let k = hasMedian ? 2 : 1; k < lanes; k++)
        for (const side of [-1, 1]) strip(deck, i, side * k * LANE, side * (k * LANE + 0.013), lift, up, PAINT, 0.4);
    }
  });

  for (const { deck } of land.rails)
    for (let i = 0; i + 1 < deck.length; i++) {
      for (const side of [-1, 1]) strip(deck, i, side * 0.05, side * 0.06, [0.085, 0.085], up, STEEL);
      // Five sleepers to a stretch, laid straight across.
      const [p, q] = [deck[i], deck[i + 1]];
      const [nx, ny] = acrossAt(deck, i);
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5;
        const [x, h, y] = [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t + 0.068, p[1] + (q[1] - p[1]) * t];
        const corner = (a: number, b: number): Point => [x + nx * a * 0.092 + ny * b * 0.016, h, y + ny * a * 0.092 - nx * b * 0.016];
        quad(corner(-1, -1), corner(-1, 1), corner(1, -1), corner(1, 1), up, SLEEPER);
      }
    }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('made', new BufferAttribute(new Float32Array(made), 1));
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: header + FRAGMENT,
      side: DoubleSide,
      // Paint lies on the road, and the road on the ground. Nudge both towards the eye.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
} // prettier-ignore
