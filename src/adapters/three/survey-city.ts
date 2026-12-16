import { DoubleSide, ShaderMaterial } from 'three';
import type { ShapeTile } from '../../domain/tiles';
import { BUILDING_FRAGMENT, BUILDING_VERTEX } from './facades';
import type { Casters } from './sun-shadows';
import { TileLayer, drawShape, pixelAt } from './tile-layer';
import type { SharedUniforms } from './uniforms';

/** Every building of the measured land, on its real outline and with the roof the map shows. */
export function createSurveyCity(
  tiles: readonly ShapeTile[],
  uniforms: SharedUniforms,
  header: string,
  casters: Casters,
) {
  const solid = new ShaderMaterial({ uniforms, vertexShader: BUILDING_VERTEX, fragmentShader: header + BUILDING_FRAGMENT, side: DoubleSide }); // prettier-ignore
  return new TileLayer(
    tiles,
    (tile) =>
      drawShape(
        tile,
        solid,
        (distance, sight) => {
          const pixel = pixelAt(sight, Math.max(distance, sight.distance * 0.5));
          // Parapets first, then small houses, then everything: from high up the ground shows the city by itself.
          return pixel > 0.9 ? -1 : pixel > 0.32 ? 0 : pixel > 0.05 ? 1 : 2;
        },
        casters.building,
      ),
    (sight) => (sight.pixel > 0.9 ? 0 : sight.far),
  );
}
