import { BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, ShaderMaterial } from 'three'; // prettier-ignore
import type { Party } from '../../domain/crowds';
import { box, gable, merge, part } from './geometry-kit';
import { FOG, NOISE, TOWN } from './shaders';
import type { SharedUniforms } from './uniforms';

/* What a party needs, in metres. The stage is towards +x, and the dance floor is in the middle. */

const BULBS = ['#ffd27a', '#ff6fb1', '#ffd27a', '#63dcff'];
const pole = (x: number, z: number, height: number, color = '#3a3346') => box(0.1, height, 0.1, x, 0, z, color); // prettier-ignore
/** Bulbs on a wire that sags between two poles. */
function lights([ax, az]: readonly [number, number], [bx, bz]: readonly [number, number], height: number) {
  const count = Math.round(Math.hypot(bx - ax, bz - az) / 0.75);
  return Array.from({ length: count - 1 }, (_, i) => {
    const t = (i + 1) / count;
    const y = height - Math.sin(t * Math.PI) * 0.55;
    return box(0.15, 0.15, 0.15, ax + (bx - ax) * t, y, az + (bz - az) * t, BULBS[i % BULBS.length], 1);
  });
}

export function partyModel(kind: Party['kind']) {
  const isBeach = kind === 'beach';
  const wood = isBeach ? '#b98a5b' : '#241f31';
  const corners = [[-4.6, -4.6], [-4.6, 4.6], [3.4, 4.6], [3.4, -4.6]] as const; // prettier-ignore
  const height = 3.3;
  const stage = [
    box(2.6, 0.5, 7.4, 5.5, 0, 0, wood),
    box(0.06, 0.12, 7.4, 4.18, 0.34, 0, isBeach ? '#ffb14d' : '#ff4fa3', 1),
    // the decks, with a lit front
    box(0.7, 1, 2.3, 4.9, 0.5, 0, '#1b1826'),
    box(0.05, 0.62, 2, 4.53, 0.68, 0, isBeach ? '#39d9d0' : '#8a5bff', 1),
    ...[-0.6, 0.6].map((z) => box(0.45, 0.06, 0.45, 4.9, 1.5, z, '#d9d9e4')),
    // speakers on both sides
    ...[-2.9, 2.9].flatMap((z) => [
      box(0.9, 2.3, 1.15, 5, 0.5, z, '#17151f'),
      ...[0.95, 1.95].map((y) => part(new CylinderGeometry(0.38, 0.3, 0.08, 12).rotateZ(Math.PI / 2).translate(4.52, y + 0.1, z), '#4b465c')), // prettier-ignore
    ]),
    // a frame overhead, hung with lamps
    ...[-3.6, 3.6].map((z) => box(0.18, 4.6, 0.18, 6.4, 0, z, '#8d93a3')),
    box(0.2, 0.2, 7.4, 6.4, 4.5, 0, '#8d93a3'),
    ...[-2.7, -1.6, -0.5, 0.5, 1.6, 2.7].map((z, i) => box(0.24, 0.26, 0.26, 6.3, 4.2, z, ['#ff4fa3', '#37d7ff', '#ffe27a'][i % 3], 1)), // prettier-ignore
  ];
  const around = corners.flatMap((corner, i) => [
    pole(corner[0], corner[1], height, isBeach ? '#9a7149' : undefined),
    ...lights(corner, corners[(i + 1) % 4], height),
  ]);
  const extras = isBeach
    ? [
        // a bar under a thatched roof, with a lit counter
        box(1, 1.05, 2.8, -6.6, 0, 1.2, '#8d6238'),
        box(1.2, 0.07, 3, -6.6, 1.05, 1.2, '#ffd9a0', 1),
        ...[-0.2, 2.6].map((z) => pole(-7, z, 2.5, '#9a7149')),
        part(new ConeGeometry(2.5, 1.2, 8).translate(-6.8, 3.05, 1.2), '#c9a05f'),
        // torches
        ...[[-5.6, -5.6], [4.2, 6.2], [4.2, -6.2], [-5.6, 6.2]].flatMap(([x, z]) => [pole(x, z, 1.7, '#7a5636'), part(new ConeGeometry(0.15, 0.5, 6).translate(x, 2, z), '#ffa03a', 1)]), // prettier-ignore
      ]
    : [
        // a rope line at the way in
        ...[-2, -1, 0, 1, 2].flatMap((i) => [pole(-6.6, i * 1.3, 0.95, '#d8b45c'), ...(i < 2 ? [box(0.04, 0.05, 1.3, -6.6, 0.78, i * 1.3 + 0.65, '#b3204d')] : [])]), // prettier-ignore
        part(new IcosahedronGeometry(0.34, 1).translate(0, 3.7, 0), '#e9e6ff', 1),
      ];
  return merge([...stage, ...around, ...extras]);
}

/** A hut like the ones on Miami Beach: up on legs, with a ramp to the sand. White parts take the paint. */
export function hutModel() {
  return merge([
    ...[-1.1, 1.1].flatMap((x) => [-1.2, 1.2].map((z) => box(0.2, 1.4, 0.2, x, 0, z, '#f4ead8'))),
    box(3.6, 0.16, 3.6, 0, 1.4, 0, '#e9dcc3'),
    box(2, 2, 2.4, -0.4, 1.56, 0),
    box(0.06, 0.9, 1.5, 0.62, 2.2, 0, '#24374f'),
    box(2.06, 0.3, 2.46, -0.4, 2.1, 0, '#fff3c9'),
    gable(3.2, 0.8, 3.4, 3.5, '#ef6f8f').translate(-0.2, 0, 0),
    ...[-1.7, 1.7].map((z) => box(3.6, 0.08, 0.08, 0, 2.2, z, '#f4ead8')),
    part(new BufferGeometry().copy(box(2.6, 0.1, 1, 0, 0, 0)).rotateZ(-0.55).translate(2.9, 0.75, 0), '#e9dcc3'), // prettier-ignore
    box(0.06, 1.6, 0.06, -1.2, 4, 0, '#f4ead8'),
    box(0.7, 0.4, 0.03, -0.82, 5.15, 0, '#ffcc4d'),
  ]);
}

/** A square of light underfoot. */
export function floorModel(width: number) {
  const r = width / 2;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-r, 0, -r, -r, 0, r, r, 0, -r, r, 0, -r, -r, 0, r, r, 0, r], 3)); // prettier-ignore
  return g;
}
/** Tiles that change colour with the beat. */
export const floorMaterial = (uniforms: SharedUniforms, header: string) =>
  new ShaderMaterial({
    uniforms,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    vertexShader: /* glsl */ `varying vec2 vK; varying vec3 vP; varying float vSeed; void main(){ vK=position.xz; vSeed=fract(instanceMatrix[3][0]*.37); vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec2 vK; varying vec3 vP; varying float vSeed; ${NOISE} ${FOG} ${TOWN}
      void main(){ vec2 id=floor(vK/.95), k=fract(vK/.95); float beat=uT*2.2+vSeed*9., step0=floor(beat), h=h21(id+step0*1.7+vSeed*31.); vec3 c=h<.3?vec3(1.,.2,.58):h<.56?vec3(.12,.8,1.):h<.76?vec3(.6,.28,1.):h<.9?vec3(1.,.78,.25):vec3(.95);
        float edge=step(.05,k.x)*step(.05,k.y)*step(k.x,.95)*step(k.y,.95), pulse=.45+.55*pow(1.-fract(beat),1.6); vec3 dull=vec3(.36,.33,.4)*(c_amb+c_sun*.7);
        c=mix(dull,c*(.25+.6*pulse),.35+.65*uNight)*mix(.35,1.,edge); gl_FragColor=vec4(haze(mix(c,c_city,uPlain),vP),1.); }`,
  });
