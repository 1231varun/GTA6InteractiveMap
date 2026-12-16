import { ConeGeometry, type BufferGeometry, type Material } from 'three';
import type { VehicleKind } from '../../data/fleet';
import type { Act, Party } from '../../domain/crowds';
import type { Species } from '../../domain/survey-trees';
import type { RoofThing } from '../world/plan-city';
import type { Layer } from '../world/plan-things';
import { boatModel, distantBoat, type BoatKind } from './boats';
import { box, merge, part } from './geometry-kit';
import { glowMaterial, glowModel } from './lights';
import type { Materials } from './materials';
import { floorMaterial, floorModel, hutModel, partyModel } from './party-models';
import { distantPerson, personMaterial, personModel, personShadow } from './people';
import { planeModel } from './planes';
import type { Quality } from './quality';
import { roofModel } from './rooftops';
import type { Casters } from './sun-shadows';
import { TileLayer, distanceFor, drawThings } from './tile-layer';
import type { SharedUniforms } from './uniforms';
import { treeModels } from './vegetation';
import { distantVehicle, vehicleModel } from './vehicles';

/** A lamp post leaning over the road, with a head that glows at night. */
const lampModel = () =>
  merge([
    box(0.016, 0.6, 0.016, 0, 0, 0, '#8e959c'),
    box(0.17, 0.01, 0.012, 0.075, 0.595, 0, '#8e959c'),
    box(0.06, 0.014, 0.03, 0.14, 0.585, 0, '#ffe9b8', 1),
  ]);
const umbrellaModel = () =>
  merge([
    box(0.006, 0.16, 0.006, 0, 0, 0, '#f2ede2'),
    part(new ConeGeometry(0.125, 0.05, 12, 1, true).translate(0, 0.17, 0), '#ffffff'),
    ...[-1, 1].flatMap((s) => [
      box(0.14, 0.014, 0.045, 0.03, 0.012, s * 0.07, '#fbf6ea'),
      box(0.045, 0.04, 0.045, -0.045, 0.018, s * 0.07, '#fbf6ea'),
    ]),
  ]);

interface Looks {
  near: BufferGeometry;
  far?: BufferGeometry;
  material: Material;
  caster?: Material;
  shade?: Material;
  /** Map units per pixel at which it's too small to be worth drawing, and at which the simpler model will do. */
  smallest: number;
  simpler?: number;
}
export interface ThingKit {
  materials: Materials;
  uniforms: SharedUniforms;
  header: string;
  casters: Casters;
  quality: Quality;
}

/** What each kind of thing looks like, from its name: a family, and sometimes a kind within it. */
function looksOf(name: string, { materials, uniforms, header, casters, quality }: ThingKit): Looks | null {
  const [family, kind] = name.split(':');
  const { painted, still, car, tree } = materials;
  const caster = casters.thing;
  switch (family) {
    case 'lamp':
      return { near: lampModel(), material: painted, smallest: 0.055 };
    case 'lamplight':
      return { near: glowModel(), material: glowMaterial(uniforms, header), smallest: 0.3 };
    case 'parked':
      return { near: vehicleModel(kind as VehicleKind), far: distantVehicle(kind as VehicleKind), material: still, caster, smallest: 0.07, simpler: 0.018 }; // prettier-ignore
    case 'moored':
      return { near: boatModel(kind as BoatKind), far: distantBoat(kind as BoatKind), material: painted, smallest: 0.14, simpler: 0.03 }; // prettier-ignore
    case 'umbrella':
      return { near: umbrellaModel(), material: painted, caster, smallest: 0.06 };
    case 'plane':
      return { near: planeModel(), material: painted, caster, smallest: 0.5 };
    case 'person': {
      const isLying = kind === 'sunbathe';
      const shade =
        isLying || kind === 'swim' || !quality.high ? undefined : personShadow(kind as Act, uniforms, header);
      return { near: personModel(isLying), far: distantPerson(isLying), material: personMaterial(kind as Act, uniforms, header), shade, smallest: 0.04, simpler: quality.high ? 0.011 : 0.0065 }; // prettier-ignore
    }
    case 'party':
      return { near: partyModel(kind as Party['kind']), material: painted, caster, smallest: 0.08 };
    case 'dancefloor':
      return { near: floorModel(5.7), material: floorMaterial(uniforms, header), smallest: 0.08 };
    case 'hut':
      return { near: hutModel(), material: painted, caster, smallest: 0.1 };
    case 'roof':
      return { near: roofModel(kind as RoofThing), material: car, smallest: 0.045 };
    case 'tree': {
      const [near, far] = treeModels(quality)[kind as Species];
      return { near, far, material: tree, caster, smallest: quality.high ? 0.2 : 0.13, simpler: quality.high ? 0.03 : 0.014 }; // prettier-ignore
    }
    default:
      return null;
  }
}

/** One kind of thing, wherever it stands around the camera. */
export function createThings({ name, tiles }: Layer, kit: ThingKit) {
  const looks = looksOf(name, kit);
  if (!looks) return null;
  const { near, far, material, caster, shade, smallest, simpler } = looks;
  return new TileLayer(
    tiles,
    (tile) => drawThings(tile, { near, far, material, caster, shade, simpler }),
    (sight) => Math.min(sight.far, distanceFor(sight, smallest)),
  );
}
