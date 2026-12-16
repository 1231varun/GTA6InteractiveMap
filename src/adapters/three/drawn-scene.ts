import { sampleGround } from '../../domain/ground-grid';
import type { InteriorSite } from '../../domain/interiors';
import { BOUNDS, type Landform } from '../../domain/landform';
import type { Places } from '../../domain/places';
import type { Projection } from '../../domain/projection';
import { createCity } from './city';
import { createCountryside } from './countryside';
import { createGround } from './ground';
import type { MapScene } from './map-scene';
import type { Materials } from './materials';
import type { Quality } from './quality';
import { createScenery } from './scenery';
import { createTraffic } from './traffic';
import { createVegetation } from './vegetation';

export interface DrawnWorld {
  land: Landform;
  places: Places;
  projection: Projection;
  sites: InteriorSite[];
  taken: ReadonlySet<string>;
}

/** Afterglow's own invented geography. */
export function createDrawnScene(world: DrawnWorld, quality: Quality, materials: Materials): MapScene {
  const { land, places, projection, sites, taken } = world;
  const ground = createGround(
    sampleGround(BOUNDS, quality.terrainStep, (x, y) => land.heightAt(x, y)),
    materials.scenicGround,
  );
  const city = createCity(land, sites, taken, materials);
  const countryside = createCountryside(land, sites, materials);
  const vegetation = createVegetation(land, quality, materials);
  const traffic = createTraffic(land, quality.cars, materials);
  return {
    parts: [
      ground.group,
      city.group,
      countryside.group,
      createScenery(land, places, projection, materials),
      traffic.mesh,
    ],
    trees: vegetation.group,
    setStyle: (isScenic) => ground.use(isScenic ? materials.scenicGround : materials.streetsGround),
    update({ camera, pixel, isScenic, hasShadows, seconds }) {
      city.update(camera.position, quality.detailRange, hasShadows);
      countryside.update(camera.position, hasShadows);
      traffic.mesh.visible = isScenic && pixel < 0.3;
      if (traffic.mesh.visible) traffic.move(seconds);
      if (isScenic) vegetation.update(camera.position);
    },
  };
}
