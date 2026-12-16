import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'; // prettier-ignore
import type { Act, Crowds, Party, Person } from '../../domain/crowds';
import { createRandom } from '../../domain/geometry';
import type { Fixture } from '../../domain/street-life';
import { ChunkedInstances, type Instance } from './chunked-instances';
import { beamMaterial, beamModel, glowMaterial, glowModel } from './lights';
import type { Materials } from './materials';
import { displayColor } from './palette';
import { floorMaterial, floorModel, hutModel, partyModel } from './party-models';
import { distantPerson, personMaterial, personModel, personShadow } from './people';
import type { Quality } from './quality';
import type { SharedUniforms } from './uniforms';

const METRE = 0.0725;
/** People are drawn a little larger than life, or they'd be lost next to the buildings. */
const PERSON = METRE * 1.2;
const CLOTHES = ['#f4f1ea', '#e9577f', '#2f9fb5', '#f2b84b', '#2d3350', '#7a5ac8', '#e8745a', '#66b88a', '#f7a8c4', '#3a6fd0', '#1f1c28', '#c9d6df']; // prettier-ignore
const GOING_OUT = ['#ff4fa3', '#37d7ff', '#f4f1ea', '#ffd34d', '#8a5bff', '#1f1c28', '#ff7a3c', '#e8e4ff'];
const HUTS = ['#ff9ebb', '#7fd9d0', '#ffd877', '#a9b8ff', '#ffb38a'];
const PARTY_LIGHTS = ['#ff2f8f', '#22c8ff', '#8c45ff', '#ffb02e'].map(displayColor);
const UP = new Vector3(0, 1, 0);

const placed = ({ x, y, h, turn }: Fixture, size: number) =>
  new Matrix4()
    .makeRotationY(turn)
    .scale(new Vector3(size, size, size))
    .setPosition(x, h, y);

/** Everyone on the pavements, the beaches and the dance floors, and the parties they go to. */
export function createCrowds(
  { people, parties, huts }: Crowds,
  materials: Materials,
  uniforms: SharedUniforms,
  header: string,
  quality: Quality,
) {
  const group = new Group();
  const random = createRandom(305);
  const pick = <T>(list: readonly T[]) => list[(random() * list.length) | 0];
  const layers: { layer: ChunkedInstances; detail: number; reach: number }[] = [];
  const add = (items: Instance[], near: BufferGeometry, far: BufferGeometry, material: Material, detail: number, reach: number, shadow?: Material) => {
    if (!items.length) return;
    const layer = new ChunkedInstances(items, { near, far, material, shadow, chunk: 20, margin: 5 });
    layers.push({ layer, detail, reach });
    group.add(layer.group);
  }; // prettier-ignore

  /* ── People ── */

  const byAct = new Map<Act, Person[]>();
  for (const person of people) byAct.set(person.act, [...(byAct.get(person.act) ?? []), person]);
  const [detail, reach] = quality.high ? [13, 62] : [6, 30];
  for (const [act, list] of byAct) {
    const isLying = act === 'sunbathe';
    const clothes = act === 'dance' ? GOING_OUT : CLOTHES;
    const items = list.map((person): Instance => {
      const matrix = placed(person, PERSON);
      // Nothing uses the last row of a matrix that only moves, turns and scales. See people.ts.
      [matrix.elements[3], matrix.elements[7]] = [person.reach ?? 0, person.slope ?? 0];
      return { matrix, color: displayColor(pick(clothes)) };
    });
    const shadow =
      quality.high && act !== 'swim' && act !== 'sunbathe' ? personShadow(act, uniforms, header) : undefined;
    add(items, personModel(isLying), distantPerson(isLying), personMaterial(act, uniforms, header), detail, reach, shadow); // prettier-ignore
  }

  /* ── Parties and lifeguard huts ── */

  const white = displayColor('#ffffff');
  for (const kind of ['club', 'beach'] as const) {
    const model = partyModel(kind);
    add(parties.filter((p) => p.kind === kind).map((p) => ({ matrix: placed(p, METRE), color: white })), model, model, materials.painted, reach, reach * 2); // prettier-ignore
  }
  const floor = floorModel(5.7);
  add(parties.map((p) => ({ matrix: placed({ ...p, h: p.h + 0.012 }, METRE), color: white })), floor, floor, floorMaterial(uniforms, header), reach, reach * 2); // prettier-ignore
  const hut = hutModel();
  add(huts.map((f) => ({ matrix: placed(f, METRE * 1.15), color: displayColor(pick(HUTS)) })), hut, hut, materials.painted, reach, reach * 2, materials.treeShadow); // prettier-ignore

  /* ── Party lights: three pools on the ground that change with the beat, and four beams over the crowd ── */

  const still = new Matrix4();
  const lit = (geometry: BufferGeometry, material: Material, each: number) => {
    const mesh = new InstancedMesh(geometry, material, Math.max(1, parties.length * each));
    for (let i = 0; i < mesh.count; i++) {
      mesh.setMatrixAt(i, still.makeScale(0, 0, 0));
      mesh.setColorAt(i, white);
    }
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const pools = lit(glowModel(), glowMaterial(uniforms, header), 3);
  const beams = lit(beamModel(13, 0.85), beamMaterial(uniforms, header), 4);
  parties.forEach((party, i) => {
    for (let k = 0; k < 3; k++) {
      const angle = (k / 3) * 6.28 + i;
      const spot = new Vector3(
        party.x + Math.cos(angle) * 0.3,
        party.h + 0.04,
        party.y + Math.sin(angle) * 0.3,
      );
      pools.setMatrixAt(i * 3 + k, new Matrix4().compose(spot, new Quaternion(), new Vector3(1.1, 1, 1.1)));
    }
  });
  const size = new Vector3(METRE, METRE, METRE);
  const [turn, tilt, side] = [new Quaternion(), new Quaternion(), new Vector3(1, 0, 0)];
  const color = new Color();
  /** Where the lamps hang, seen from the middle of the dance floor. */
  const lampAt = (party: Party, k: number) => {
    const [ahead, across, up] = [6.2 * METRE, (k - 1.5) * 1.7 * METRE, 4.3 * METRE];
    const [c, s] = [Math.cos(party.turn), -Math.sin(party.turn)];
    return new Vector3(party.x + c * ahead - s * across, party.h + up, party.y + s * ahead + c * across);
  };
  const lamps = parties.map((party) => [0, 1, 2, 3].map((k) => lampAt(party, k)));

  let clock = 0;
  return {
    group,
    update(camera: Vector3, seconds: number, hasShadows: boolean) {
      clock += seconds;
      for (const { layer, detail: near, reach: far } of layers)
        layer.update(camera, near, far, hasShadows, near * 1.6);
      const isNear = parties.map(({ x, y }) => Math.hypot(camera.x - x, camera.z - y) < reach * 2.5);
      pools.visible = beams.visible = uniforms.uNight.value > 0.02 && isNear.some(Boolean);
      if (!beams.visible) return;
      const beat = clock * 2.2;
      parties.forEach((party, i) => {
        if (!isNear[i]) return;
        const pulse = 0.22 + 0.3 * (1 - (beat % 1)) ** 2;
        for (let k = 0; k < 3; k++)
          pools.setColorAt(i * 3 + k, color.copy(PARTY_LIGHTS[(Math.floor(beat / 2) + k + i) % 4]).multiplyScalar(pulse)); // prettier-ignore
        for (let k = 0; k < 4; k++) {
          // Back over the crowd, and down.
          const back = Math.atan2(-Math.cos(party.turn), Math.sin(party.turn));
          turn.setFromAxisAngle(UP, back + Math.sin(clock * 1.3 + k * 1.1 + i) * 0.62);
          tilt.setFromAxisAngle(side, 0.5 + 0.2 * Math.sin(clock * 1.9 + k * 2));
          beams.setMatrixAt(i * 4 + k, still.compose(lamps[i][k], turn.multiply(tilt), size));
          beams.setColorAt(i * 4 + k, color.copy(PARTY_LIGHTS[(k + Math.floor(beat / 4)) % 4]).multiplyScalar(0.55)); // prettier-ignore
        }
      });
      for (const mesh of [pools, beams]) mesh.instanceColor!.needsUpdate = true;
      beams.instanceMatrix.needsUpdate = true;
    },
  };
}
