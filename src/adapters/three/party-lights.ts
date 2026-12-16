import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'; // prettier-ignore
import type { Party } from '../../domain/crowds';
import { beamMaterial, beamModel, glowMaterial, glowModel } from './lights';
import { displayColor } from './palette';
import type { SharedUniforms } from './uniforms';

const METRE = 0.0725;
const REACH = 110;
const PARTY_LIGHTS = ['#ff2f8f', '#22c8ff', '#8c45ff', '#ffb02e'].map(displayColor);
const UP = new Vector3(0, 1, 0);

/** Three pools of light on the ground that change with the beat, and four beams sweeping over the crowd. */
export function createPartyLights(parties: readonly Party[], uniforms: SharedUniforms, header: string) {
  const group = new Group();
  const white = displayColor('#ffffff');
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
    update(camera: Vector3, seconds: number) {
      clock += seconds;
      const isNear = parties.map(({ x, y }) => Math.hypot(camera.x - x, camera.z - y) < REACH);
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
