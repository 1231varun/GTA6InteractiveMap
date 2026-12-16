import { Group, type Object3D } from 'three';
import { INTERIORS, type InteriorKind } from '../../domain/interiors';
import type { OpenSite } from '../../domain/survey-sites';
import { packThings, type Tile } from '../../domain/tiles';
import type { WorldPart } from '../world/prepare';
import type { Track } from '../world/plan-things';
import type { WorldStream } from '../world/world-loader';
import { createGround } from './ground';
import { interiorModel } from './interior-models';
import { createLandmarks } from './landmarks';
import { glowMaterial } from './lights';
import type { MapScene, SceneFrame } from './map-scene';
import type { Materials } from './materials';
import { createMovers } from './movers';
import { createPartyLights } from './party-lights';
import type { Quality } from './quality';
import { createPaint, createStructures, roadMaterial } from './roadworks';
import { SunShadows, createCasters } from './sun-shadows';
import { createSurveyCity } from './survey-city';
import { createSurveyGround } from './survey-ground';
import { createThings } from './things';
import { TileLayer, distanceFor, drawThings, type Sight } from './tile-layer';
import type { SharedUniforms } from './uniforms';

/** The real shape of the state, drawn in Afterglow's own style. Its parts join as the worker finishes them. */
export interface MeasuredWorld {
  stream: WorldStream;
  heightAt: (x: number, y: number) => number;
  /** Told where the open buildings stand, once that's known. */
  onSites: (sites: OpenSite[]) => void;
}

interface Part {
  object: Object3D;
  /** Only belongs to the scenic style. */
  isScenic: boolean;
  /** Returns whether what casts a shadow has changed. */
  update(frame: SceneFrame): boolean | void;
}

export function createMeasuredScene(
  { stream, heightAt, onSites }: MeasuredWorld,
  quality: Quality,
  materials: Materials,
  uniforms: SharedUniforms,
  header: string,
  onChange: () => void,
): MapScene {
  const surface = createSurveyGround(stream, uniforms, header, quality, onChange);
  const ground = createGround(stream.ground.grid, surface.scenic);
  const [things, trees, casting] = [new Group(), new Group(), new Group()];
  const casters = createCasters(uniforms);
  const shadows = new SunShadows(uniforms, quality.shadows, [casting]);
  const parts: Part[] = [];

  const add = (part: Part, home = things) => {
    parts.push(part);
    home.add(part.object);
  };
  const addTiles = <T extends Tile>(layer: TileLayer<T> | null, isScenic: boolean, home = things) => {
    if (!layer) return;
    casting.add(layer.casters);
    const hasCasters = () => layer.casters.children.length > 0;
    add({ object: layer.group, isScenic, update: ({ sight }) => layer.update(sight) && hasCasters() }, home);
  };
  const kit = { materials, uniforms, header, casters, quality };
  const paint = roadMaterial(uniforms, header);
  let runways: Track[] = [];
  let pending: Extract<WorldPart, { part: 'landmarks' }> | null = null;

  const join = (part: WorldPart) => {
    if (part.part === 'shapes') {
      if (part.name === 'city') addTiles(createSurveyCity(part.tiles, uniforms, header, casters), false);
      if (part.name === 'structures') addTiles(createStructures(part.tiles, paint, casters), false);
      if (part.name === 'paint') addTiles(createPaint(part.tiles, paint), false);
    } else if (part.part === 'sites') {
      onSites(part.sites);
      for (const kind of Object.keys(INTERIORS) as InteriorKind[])
        addTiles(openBuildings(part.sites.filter((s) => s.kind === kind), kind, heightAt, kit), false); // prettier-ignore
    } else if (part.part === 'landmarks') pending = part;
    else if (part.part === 'tracks') {
      runways = part.tracks.runways;
      const movers = createMovers(part.tracks, heightAt, Math.round(quality.cars * 2.6), materials, glowMaterial(uniforms, header)); // prettier-ignore
      add({ object: movers.group, isScenic: true, update: ({ seconds, at, pixel }) => movers.move(seconds, at, pixel) }); // prettier-ignore
    } else if (part.part === 'things')
      for (const layer of part.layers)
        addTiles(createThings(layer, kit), true, layer.name.startsWith('tree') ? trees : things);
    else if (part.part === 'parties') {
      const lights = createPartyLights(part.parties, uniforms, header);
      add({ object: lights.group, isScenic: true, update: ({ camera, seconds }) => lights.update(camera.position, seconds) }); // prettier-ignore
    }
    if (pending && runways.length) {
      const landmarks = createLandmarks(heightAt, pending.facts, runways, materials, uniforms, header, casters.thing); // prettier-ignore
      casting.add(landmarks.casters);
      pending = null;
      add({
        object: landmarks.group,
        isScenic: false,
        update: ({ seconds, sight }) => {
          landmarks.group.visible = sight.pixel < 0.9;
          if (landmarks.group.visible) landmarks.update(seconds);
        },
      });
    }
    onChange();
  };
  stream.onPart(join);

  return {
    parts: [ground.group, things],
    trees,
    setStyle: (isScenic) => ground.use(isScenic ? surface.scenic : surface.streets),
    update(frame) {
      const { renderer, at, pixel, isScenic } = frame;
      surface.update(renderer, at, pixel);
      ground.adapt(pixel);
      let hasNewShadows = false;
      for (const part of parts) {
        part.object.visible = isScenic || !part.isScenic;
        if (part.object.visible && part.update(frame)) hasNewShadows = true;
      }
      shadows.update(renderer, at, hasNewShadows, isScenic);
    },
  };
}

/** The cutaway buildings of one kind that you can look inside. */
function openBuildings(
  sites: readonly OpenSite[],
  kind: InteriorKind,
  heightAt: MeasuredWorld['heightAt'],
  { materials, casters }: { materials: Materials; casters: ReturnType<typeof createCasters> },
) {
  if (!sites.length) return null;
  const { color } = INTERIORS[kind];
  const tiles = packThings(
    sites.map(({ x, y, rotation, scale }) => ({ x, h: heightAt(x, y) - 0.04, y, turn: rotation, size: [scale, scale, scale], color })), // prettier-ignore
    60,
  );
  const near = interiorModel(kind);
  return new TileLayer(
    tiles,
    (tile) => drawThings(tile, { near, material: materials.interior, caster: casters.thing }),
    (sight: Sight) => Math.min(sight.far, distanceFor(sight, 0.45)),
  );
}
