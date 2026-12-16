import { Color, Matrix4, Vector3 } from 'three';
import type { SurveySource } from '../../application/ports';
import { AROUND_BASE } from '../../data/airbase';
import { CLUB_SITES } from '../../data/landmark-sites';
import { isInTheWay, planCrowds } from '../../domain/crowds';
import { createRandom, type Vec2 } from '../../domain/geometry';
import type { InteriorSite } from '../../domain/interiors';
import { planStreetLife } from '../../domain/street-life';
import type { RaisedBuilding } from '../../domain/survey-sites';
import { plantTrees } from '../../domain/survey-trees';
import type { SurveyedLand } from '../../domain/surveyed-land';
import type { Instance } from './chunked-instances';
import { createInteriors } from './city';
import { createCrowds } from './crowds';
import { createGround } from './ground';
import { createLandmarks } from './landmarks';
import { glowMaterial } from './lights';
import type { MapScene } from './map-scene';
import type { Materials } from './materials';
import { createMovers } from './movers';
import type { Quality } from './quality';
import { createRoadworks } from './roadworks';
import { createStreetProps } from './street-props';
import { createSurveyCity } from './survey-city';
import { createSurveyGround } from './survey-ground';
import type { SharedUniforms } from './uniforms';
import { growTrees, type Species } from './vegetation';

export interface MeasuredWorld {
  land: SurveyedLand;
  sites: InteriorSite[];
  buildings: RaisedBuilding[];
  helipads: Vec2[];
  source: SurveySource;
}

/** The real shape of the state: its coast, streets and buildings, drawn in Afterglow's own style. */
export function createMeasuredScene(
  { land, sites, buildings, helipads, source }: MeasuredWorld,
  quality: Quality,
  materials: Materials,
  uniforms: SharedUniforms,
  header: string,
  onChange: () => void,
): MapScene {
  const surface = createSurveyGround(land, source, uniforms, header, onChange);
  const ground = createGround(land.ground, surface.scenic);
  const city = createSurveyCity(land, buildings, helipads, uniforms, header, materials, quality.detailRange);
  const interiors = createInteriors(land, sites, materials);
  const movers = createMovers(
    land,
    Math.round(quality.cars * 2.6),
    materials,
    glowMaterial(uniforms, header),
  );
  const roadworks = createRoadworks(land, uniforms, header);
  const life = planStreetLife(land, AROUND_BASE.map((p) => land.frame.toMap(p))); // prettier-ignore
  const plan = planCrowds(land, life.umbrellas, CLUB_SITES.map((c) => land.frame.toMap(c.game))); // prettier-ignore
  for (const kind of ['parked', 'umbrellas'] as const)
    life[kind] = life[kind].filter((f) => !isInTheWay(plan, f));
  const props = createStreetProps(life, materials, uniforms, header, quality.detailRange);
  const crowds = createCrowds(plan, materials, uniforms, header, quality);

  const landmarks = createLandmarks(land, buildings, materials, uniforms, header);

  const random = createRandom(5);
  const planted: Record<Species, Instance[]> = { palm: [], pine: [], broadleaf: [] };
  for (const { species, x, y, size } of plantTrees(land, quality.trees)) {
    const shade = 0.82 + random() * 0.3;
    planted[species].push({
      matrix: new Matrix4().makeRotationY(random() * 6.28).scale(new Vector3(size, size * (0.9 + random() * 0.3), size)).setPosition(x, land.heightAt(x, y) - 0.03, y),
      color: new Color(shade, shade, shade),
    }); // prettier-ignore
  }
  const trees = growTrees(planted, quality, materials, materials.treeShadow);

  return {
    parts: [
      ground.group,
      city.group,
      interiors.group,
      roadworks.group,
      movers.group,
      props.group,
      crowds.group,
      landmarks.group,
    ],
    trees: trees.group,
    setStyle: (isScenic) => ground.use(isScenic ? surface.scenic : surface.streets),
    update({ renderer, camera, at, pixel, isScenic, hasShadows, seconds }) {
      surface.update(renderer, at, pixel);
      city.update(camera.position, hasShadows);
      roadworks.update(camera.position);
      landmarks.update(seconds, hasShadows);
      interiors.update(camera.position, quality.detailRange, hasShadows);
      movers.group.visible = props.group.visible = crowds.group.visible = isScenic;
      if (isScenic) props.update(camera.position);
      if (isScenic) crowds.update(camera.position, seconds, hasShadows);
      if (isScenic) movers.move(seconds, at, pixel);
      if (isScenic) trees.update(camera.position, hasShadows);
    },
  };
}
