import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Sphere, Vector3 } from 'three'; // prettier-ignore
import type { Vec2 } from '../../domain/geometry';
import { contains } from '../../domain/survey-heights';
import type { RaisedBuilding } from '../../domain/survey-sites';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { emptyDraft, raiseBuilding, type Draft, type RoofDeck } from './building-forms';
import { BUILDING_FRAGMENT, BUILDING_VERTEX, PIECE, SHADOW_FRAGMENT, SHADOW_VERTEX } from './facades';
import { keepOnCard } from './geometry-kit';
import { ONCE, type Materials } from './materials';
import { createRooftops } from './rooftops';
import type { SharedUniforms } from './uniforms';

/** Buildings are drawn in blocks this wide, so those off screen cost nothing. */
const BLOCK = 48;
/** A helipad is about 18 m across. */
const PAD = 0.62;

function layPad(draft: Draft, [x, y]: Vec2, ground: number, height: number) {
  const first = draft.position.length / 3;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    draft.position.push(x + a * PAD, height + 0.012, y + b * PAD);
    draft.normal.push(0, 1, 0);
    draft.look.push(a, 0, b);
    draft.foot.push(ground, PIECE.helipad, 0);
  }
  draft.index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
} // prettier-ignore

/** Every building of the measured land, on its real outline and with the roof the map shows. */
export function createSurveyCity(
  land: SurveyedLand,
  buildings: readonly RaisedBuilding[],
  helipads: readonly Vec2[],
  uniforms: SharedUniforms,
  header: string,
  materials: Materials,
  detailRange: number,
) {
  const drafts = new Map<string, Draft & { x: number; y: number }>();
  const decks: RoofDeck[] = [];
  let ground = 0;
  for (const building of buildings) {
    const { x, y } = building;
    const [i, j] = [Math.floor(x / BLOCK), Math.floor(y / BLOCK)];
    const key = `${i},${j}`;
    const draft = drafts.get(key) ?? { ...emptyDraft(), x: (i + 0.5) * BLOCK, y: (j + 0.5) * BLOCK };
    drafts.set(key, draft);
    // Volumes that touch share one ground level, so their floors line up.
    if (!building.isJoined) ground = Math.max(0.1, land.heightAt(x, y));
    const deck = raiseBuilding(draft, building, ground, land.scale);
    if (!deck) continue;
    const pad = building.hasHelipad && helipads.find((h) => contains(building.outline, h[0], h[1]));
    if (pad) layPad(draft, pad, ground, deck.height - ground);
    decks.push({ ...deck, pad });
  }

  const solid = new ShaderMaterial({ uniforms, vertexShader: BUILDING_VERTEX, fragmentShader: header + BUILDING_FRAGMENT, side: DoubleSide }); // prettier-ignore
  const shade = new ShaderMaterial({
    uniforms,
    vertexShader: SHADOW_VERTEX,
    fragmentShader: header + SHADOW_FRAGMENT,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
    ...ONCE,
  });
  const group = new Group();
  const shadows: Mesh[] = [];
  for (const { position, normal, look, foot, index, x, y } of drafts.values()) {
    const geometry = new BufferGeometry();
    for (const [name, data] of Object.entries({ position, normal, look, foot })) geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), 3)); // prettier-ignore
    geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
    geometry.boundingSphere = new Sphere(new Vector3(x, 6, y), BLOCK * 0.75 + 12);
    keepOnCard(geometry);
    const shadow = new Mesh(geometry, shade);
    shadow.renderOrder = 1;
    shadows.push(shadow);
    group.add(new Mesh(geometry, solid), shadow);
  }
  const rooftops = createRooftops(decks, materials, detailRange * 0.6);
  group.add(rooftops.group);
  return {
    group,
    update(camera: Vector3, hasShadows: boolean) {
      for (const shadow of shadows) shadow.visible = hasShadows;
      rooftops.update(camera);
    },
  };
}
