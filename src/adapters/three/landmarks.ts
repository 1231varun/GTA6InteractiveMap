import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { FLOODLIGHTS, GATES, PARKED } from '../../data/airbase';
import { CLUB_SITES, LANDMARK_SITES, type LandmarkSite } from '../../data/landmark-sites';
import { STATIONS } from '../../data/stations';
import type { Vec2 } from '../../domain/geometry';
import { STATE_SCALE as scale, stateFrame as frame } from '../../domain/state-frame';
import type { LandmarkFacts, Track } from '../world/plan-things';
import { box, merge } from './geometry-kit';
import { BLIMP_HEIGHT, antennaModel, blimpModel, landmarkModel, wheelModel } from './landmark-models';
import { beamMaterial, beamModel, glowMaterial, glowModel } from './lights';
import type { Materials } from './materials';
import { equipmentModel, fenceModel, gateModel } from './military';
import { displayColor } from './palette';
import { signModel, type SignKind } from './station-signs';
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

/** Landmarks, the air base, and the signs and lights that make special places stand out. */
export function createLandmarks(
  heightAt: (x: number, y: number) => number,
  { roofs, parked, fence }: LandmarkFacts,
  runways: readonly Track[],
  materials: Materials,
  uniforms: SharedUniforms,
  header: string,
  caster: Material,
) {
  const group = new Group();
  const casters = new Group();
  const at = (game: Vec2, lift = 0) => {
    const [x, y] = frame.toMap(game);
    return new Vector3(x, Math.max(0, heightAt(x, y)) + lift * scale, y);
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
      const shadow = new InstancedMesh(geometry, caster, places.length);
      shadow.instanceMatrix = mesh.instanceMatrix;
      shadow.boundingSphere = mesh.boundingSphere;
      casters.add(shadow);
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

  PARKED.forEach(({ kind, facing }, i) => {
    if (parked[i].length) add(equipmentModel(kind), parked[i].map((p) => turned(at(p), bearing(facing)))); // prettier-ignore
  });
  const panels = fence.map(({ at: spot, turn }) => turned(at(spot), turn));
  add(fenceModel(), panels, materials.painted, undefined, false);
  add(gateModel(), GATES.map((g) => turned(at(g.at), bearing(g.facing)))); // prettier-ignore
  add(LAMPPOST(), FLOODLIGHTS.map((p) => turned(at(p), 0))); // prettier-ignore

  /* ── Signs on stations, dealers and clubs ── */

  const signed = [...STATIONS, ...CLUB_SITES.map((c) => ({ kind: 'club' as SignKind, game: c.game }))].map(
    ({ kind, game }, i) => ({ kind, game, roof: roofs[i] }),
  );
  const signs = (['police', 'hospital', 'fire', 'dealer', 'club'] as const).map((kind) => {
    const spots = signed.filter((s) => s.kind === kind).map((s) => at(s.game, s.roof));
    return { mesh: add(signModel(kind), spots.map((p) => turned(p, 0)), materials.painted, undefined, false), spots }; // prettier-ignore
  });

  /* ── Lights ── */

  const glow = glowMaterial(uniforms, header);
  const pool = (spots: { spot: Vector3; wide: number; color: string }[]) =>
    add(glowModel(), spots.map(({ spot, wide }) => turned(spot.clone().setY(spot.y + 0.05), 0, new Vector3(wide, 1, wide))), glow, spots.map((s) => displayColor(s.color))); // prettier-ignore
  pool(FLOODLIGHTS.map((p) => ({ spot: at(p), wide: 3.6, color: '#a8977a' })));
  const runwayLights = runways.flatMap(({ deck, halfWidth = 1.6 }) => {
    const last = deck.length / 3 - 1;
    return Array.from({ length: Math.floor(last / 5) + 1 }, (_, n) => n * 5).flatMap((i) => {
      const [a, b] = [Math.max(0, i - 1) * 3, Math.min(last, i + 1) * 3];
      const length = Math.hypot(deck[b] - deck[a], deck[b + 1] - deck[a + 1]) || 1;
      const [nx, ny] = [-(deck[b + 1] - deck[a + 1]) / length, (deck[b] - deck[a]) / length];
      const color = i < 6 ? '#59ff9c' : i > last - 5 ? '#ff5a4d' : '#fff6df';
      const [x, y, h] = deck.subarray(i * 3, i * 3 + 3);
      return [-1, 1].map((side) => ({ spot: new Vector3(x + nx * halfWidth * side, h, y + ny * halfWidth * side), wide: 0.34, color })); // prettier-ignore
    });
  });
  if (runwayLights.length) pool(runwayLights);
  const flashing = STATIONS.filter((s) => s.kind === 'police').flatMap(({ game }) =>
    [-9, 9].map((dx) => ({ spot: at([game[0] + dx, game[1] + 4]), wide: 2.6, color: '#3f7dff' })),
  );
  const flashes = pool(flashing);
  pool(CLUB_SITES.flatMap(({ game: [x, y] }) => [[-20, 0, '#7d1c49'], [20, 6, '#15607a'], [0, -20, '#45207a']].map(([dx, dy, color]) => ({ spot: at([x + (dx as number), y + (dy as number)]), wide: 5.2, color: color as string })))); // prettier-ignore

  const beam = beamMaterial(uniforms, header);
  const lamps = sitesOf('lighthouse').map((s) => at(s.game, (s.height ?? 32) * 0.87));
  const sweeps = add(beamModel(420, 26), lamps.flatMap((p) => [turned(p, 0), turned(p, Math.PI)]), beam, [displayColor('#ffeec2')]); // prettier-ignore
  const spotlights = CLUB_SITES.map((c, i) => at(c.game, roofs[STATIONS.length + i]));
  const searchlights = add(beamModel(230, 15), spotlights.flatMap((p) => [turned(p, 0), turned(p, 0)]), beam, [displayColor('#ff7fc4'), displayColor('#7fdcff')]); // prettier-ignore
  sweeps.frustumCulled = searchlights.frustumCulled = false;

  let clock = 0;
  const [blue, red, off] = [displayColor('#3f7dff'), displayColor('#ff4038'), new Color(0, 0, 0)];
  const tilt = new Quaternion();
  const side = new Vector3(1, 0, 0);
  return {
    group,
    casters,
    update(seconds: number) {
      clock += seconds;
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
