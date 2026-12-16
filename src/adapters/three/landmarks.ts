import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector3, type BufferGeometry, type Material } from 'three'; // prettier-ignore
import { FENCE, FLOODLIGHTS, GATES, PARKED } from '../../data/airbase';
import { CLUB_SITES, LANDMARK_SITES, type LandmarkSite } from '../../data/landmark-sites';
import { STATIONS } from '../../data/stations';
import type { Vec2 } from '../../domain/geometry';
import { contains } from '../../domain/survey-heights';
import type { RaisedBuilding } from '../../domain/survey-sites';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { box, merge } from './geometry-kit';
import { BLIMP_HEIGHT, antennaModel, blimpModel, landmarkModel, wheelModel } from './landmark-models';
import type { Materials } from './materials';
import { equipmentModel, fenceModel, gateModel } from './military';
import { displayColor } from './palette';
import { signModel, type SignKind } from './station-signs';
import { glowMaterial, glowModel } from './street-props';
import type { SharedUniforms } from './uniforms';

const UP = new Vector3(0, 1, 0);
const WHITE = displayColor('#ffffff');
/** Compass degrees, clockwise from north, as a turn about the upright axis for a model facing +z (south). */
const bearing = (degrees: number) => Math.PI - (degrees * Math.PI) / 180;
const LAMPPOST = () =>
  merge([
    box(0.7, 24, 0.7, 0, 0, 0, '#8f979d'),
    box(5, 0.6, 0.8, 0, 24, 0, '#8f979d'),
    box(4.6, 1, 0.5, 0, 24.4, 0.4, '#fff3d0', 1),
  ]);

/** A shaft of light: bright where it leaves the lamp, gone at the far end. It points along +z, in metres. */
const beamModel = (length: number, spread: number) =>
  new CylinderGeometry(spread, 0.4, length, 18, 1, true).translate(0, length / 2, 0).rotateX(Math.PI / 2); // prettier-ignore
const beamMaterial = (uniforms: SharedUniforms, header: string) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: /* glsl */ `varying vec3 vC,vP,vNn; varying float vT;
      void main(){ vT=uv.y; vC=instanceColor; vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vNn=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec3 vC,vP,vNn; varying float vT;
      void main(){ float shown=uNight*(1.-smoothstep(.1,.3,uPx)); if(shown<.02) discard; float side=abs(dot(normalize(vNn),normalize(cameraPosition-vP)));
        gl_FragColor=vec4(vC*pow(clamp(1.-vT,0.,1.),1.6)*side*side*shown*.42*(1.-uPlain),1.); }`,
  });

/** Landmarks, the air base, and the signs and lights that make special places stand out. */
export function createLandmarks(
  land: SurveyedLand,
  buildings: readonly RaisedBuilding[],
  materials: Materials,
  uniforms: SharedUniforms,
  header: string,
) {
  // prettier-ignore
  const { scale, frame } = land;
  const group = new Group();
  const shadows: InstancedMesh[] = [];
  const at = (game: Vec2, lift = 0) => {
    const [x, y] = frame.toMap(game);
    return new Vector3(x, Math.max(0, land.heightAt(x, y)) + lift * scale, y);
  };
  const size = new Vector3(scale, scale, scale);
  const turned = (spot: Vector3, turn: number, by = size) =>
    new Matrix4().compose(spot, new Quaternion().setFromAxisAngle(UP, turn), by);
  const add = (
    geometry: BufferGeometry,
    places: readonly Matrix4[],
    material: Material = materials.painted,
    colors?: readonly Color[],
    hasShadow = true,
  ) => {
    const mesh = new InstancedMesh(geometry, material, places.length);
    places.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, colors?.[i % colors.length] ?? WHITE);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    if (hasShadow && material === materials.painted) {
      const shadow = new InstancedMesh(geometry, materials.treeShadow, places.length);
      shadow.instanceMatrix = mesh.instanceMatrix;
      shadow.renderOrder = 1;
      shadow.frustumCulled = false;
      shadows.push(shadow);
      group.add(shadow);
    }
    return mesh;
  };

  /* ── Towers, domes and other one-off shapes ── */

  const alike = new Map<string, LandmarkSite[]>();
  for (const site of LANDMARK_SITES) {
    const key = `${site.model} ${site.height ?? ''} ${site.color ?? ''}`;
    alike.set(key, [...(alike.get(key) ?? []), site]);
  }
  for (const [first, ...rest] of alike.values())
    add(landmarkModel(first.model, first.height, first.color), [first, ...rest].map((s) => turned(at(s.game), bearing(s.turn ?? 180)))); // prettier-ignore
  const sitesOf = (model: LandmarkSite['model']) => LANDMARK_SITES.filter((s) => s.model === model);

  const radars = sitesOf('radar-tower').map((s) => at(s.game, (s.height ?? 26) + 2.4));
  const antennas = add(antennaModel(), radars.map((p) => turned(p, 0)), materials.painted, undefined, false); // prettier-ignore
  const balloons = sitesOf('blimp').map((s) => ({ spot: at(s.game, BLIMP_HEIGHT), turn: bearing(s.turn ?? 0) })); // prettier-ignore
  const blimps = add(blimpModel(), balloons.map(({ spot, turn }) => turned(spot, turn))); // prettier-ignore
  const wheelSites = sitesOf('big-wheel').map((s) => ({ spot: at(s.game, (s.height ?? 32) * 0.54), turn: bearing(s.turn ?? 0), r: (s.height ?? 32) * 0.46 })); // prettier-ignore
  const wheels = wheelSites.map(({ spot, turn, r }) => add(wheelModel(r), [turned(spot, turn)], materials.painted, undefined, false)); // prettier-ignore

  /* ── Mile Zero ── */

  const isClear = ([x, y]: Vec2, room: number) => land.buildingAt(x, y) > room * scale;
  for (const { kind, facing, spots } of PARKED) {
    const clear = spots.filter((p) => isClear(frame.toMap(p), kind === 'jet' || kind === 'transport' ? 5 : 1)); // prettier-ignore
    if (clear.length) add(equipmentModel(kind), clear.map((p) => turned(at(p), bearing(facing)))); // prettier-ignore
  }
  const panels: Matrix4[] = [];
  FENCE.forEach((a, i) => {
    const b = FENCE[(i + 1) % FENCE.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let far = 3; far < length; far += 6) {
      const spot: Vec2 = [a[0] + ((b[0] - a[0]) * far) / length, a[1] + ((b[1] - a[1]) * far) / length];
      const [x, y] = frame.toMap(spot);
      // Roads pass through, and the fence stops at the water.
      if (land.roadAt(x, y) > 0.1 && land.shoreAt(x, y) > 0 && isClear([x, y], 1)) panels.push(turned(at(spot), turn)); // prettier-ignore
    }
  });
  add(fenceModel(), panels, materials.painted, undefined, false);
  add(gateModel(), GATES.map((g) => turned(at(g.at), bearing(g.facing)))); // prettier-ignore
  add(LAMPPOST(), FLOODLIGHTS.map((p) => turned(at(p), 0))); // prettier-ignore

  /* ── Signs on stations, dealers and clubs ── */

  const roofAt = ([x, y]: Vec2) =>
    buildings.reduce((top, b) => (Math.hypot(b.x - x, b.y - y) < b.reach && contains(b.outline, x, y) ? Math.max(top, b.height) : top), 0); // prettier-ignore
  const signed: { kind: SignKind; game: Vec2 }[] = [
    ...STATIONS,
    ...CLUB_SITES.map((c) => ({ kind: 'club' as const, game: c.game })),
  ];
  const signs = (['police', 'hospital', 'fire', 'dealer', 'club'] as const).map((kind) => {
    const spots = signed.filter((s) => s.kind === kind).map((s) => at(s.game, roofAt(frame.toMap(s.game))));
    return { mesh: add(signModel(kind), spots.map((p) => turned(p, 0)), materials.painted, undefined, false), spots }; // prettier-ignore
  });

  /* ── Lights ── */

  const glow = glowMaterial(uniforms, header);
  const pool = (spots: { spot: Vector3; wide: number; color: string }[]) =>
    add(glowModel(), spots.map(({ spot, wide }) => turned(spot.clone().setY(spot.y + 0.05), 0, new Vector3(wide, 1, wide))), glow, spots.map((s) => displayColor(s.color))); // prettier-ignore
  pool(FLOODLIGHTS.map((p) => ({ spot: at(p), wide: 3.6, color: '#a8977a' })));
  const runwayLights = land.runways.flatMap(({ deck, halfWidth = 1.6 }) =>
    deck.flatMap(([x, y, h], i) => {
      if (i % 5) return [];
      const [a, b] = [deck[Math.max(0, i - 1)], deck[Math.min(deck.length - 1, i + 1)]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
      const color = i < 6 ? '#59ff9c' : i > deck.length - 6 ? '#ff5a4d' : '#fff6df';
      return [-1, 1].map((side) => ({ spot: new Vector3(x + nx * halfWidth * side, h, y + ny * halfWidth * side), wide: 0.34, color })); // prettier-ignore
    }),
  );
  if (runwayLights.length) pool(runwayLights);
  const flashing = STATIONS.filter((s) => s.kind === 'police').flatMap(({ game }) =>
    [-9, 9].map((dx) => ({ spot: at([game[0] + dx, game[1] + 4]), wide: 2.6, color: '#3f7dff' })),
  );
  const flashes = pool(flashing);
  pool(CLUB_SITES.flatMap(({ game: [x, y] }) => [[-14, 0, '#ff3f9f'], [14, 4, '#36d7ff'], [0, -14, '#a052ff']].map(([dx, dy, color]) => ({ spot: at([x + (dx as number), y + (dy as number)]), wide: 3.2, color: color as string })))); // prettier-ignore

  const beam = beamMaterial(uniforms, header);
  const lamps = sitesOf('lighthouse').map((s) => at(s.game, (s.height ?? 32) * 0.87));
  const sweeps = add(beamModel(420, 26), lamps.flatMap((p) => [turned(p, 0), turned(p, Math.PI)]), beam, [displayColor('#ffeec2')]); // prettier-ignore
  const spotlights = CLUB_SITES.map((c) => at(c.game, roofAt(frame.toMap(c.game))));
  const searchlights = add(beamModel(230, 15), spotlights.flatMap((p) => [turned(p, 0), turned(p, 0)]), beam, [displayColor('#ff7fc4'), displayColor('#7fdcff')]); // prettier-ignore
  sweeps.frustumCulled = searchlights.frustumCulled = false;

  let clock = 0;
  const [blue, red, off] = [displayColor('#3f7dff'), displayColor('#ff4038'), new Color(0, 0, 0)];
  const tilt = new Quaternion();
  const side = new Vector3(1, 0, 0);
  return {
    group,
    update(seconds: number, hasShadows: boolean) {
      clock += seconds;
      for (const shadow of shadows) shadow.visible = hasShadows;
      radars.forEach((p, i) => antennas.setMatrixAt(i, turned(p, clock * 0.9 + i)));
      antennas.instanceMatrix.needsUpdate = true;
      balloons.forEach(({ spot, turn }, i) => blimps.setMatrixAt(i, turned(spot.clone().setY(spot.y + Math.sin(clock * 0.5) * 0.09), turn + Math.sin(clock * 0.21) * 0.06))); // prettier-ignore
      blimps.instanceMatrix.needsUpdate = true;
      wheelSites.forEach(({ spot, turn }, i) => {
        const roll = new Matrix4().makeRotationZ(clock * 0.16);
        wheels[i].setMatrixAt(0, turned(spot, turn).multiply(roll));
        wheels[i].instanceMatrix.needsUpdate = true;
      });
      for (const { mesh, spots } of signs) {
        spots.forEach((p, i) => mesh.setMatrixAt(i, turned(p, clock * 0.55 + i * 0.7)));
        mesh.instanceMatrix.needsUpdate = true;
      }
      flashing.forEach((_, i) => flashes.setColorAt(i, Math.sin(clock * 9 + (i >> 1)) > 0 === i % 2 > 0 ? (i % 2 ? blue : red) : off)); // prettier-ignore
      flashes.instanceColor!.needsUpdate = true;
      lamps.forEach((p, i) => [0, Math.PI].forEach((half, k) => sweeps.setMatrixAt(i * 2 + k, turned(p, clock * 0.5 + i + half)))); // prettier-ignore
      sweeps.instanceMatrix.needsUpdate = true;
      spotlights.forEach((p, i) => {
        for (const k of [0, 1]) {
          const swing = clock * (k ? 0.31 : -0.27) + i * 1.7 + k * 2;
          const m = turned(p, swing);
          tilt.setFromAxisAngle(side, -1.15 - 0.16 * Math.sin(clock * 0.6 + k * 2 + i));
          searchlights.setMatrixAt(i * 2 + k, m.multiply(new Matrix4().makeRotationFromQuaternion(tilt)));
        }
      });
      searchlights.instanceMatrix.needsUpdate = true;
    },
  };
}
