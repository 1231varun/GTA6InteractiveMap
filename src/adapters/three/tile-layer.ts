import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedMesh, Mesh, Sphere, Vector3, type Material, type Object3D } from 'three'; // prettier-ignore
import type { Vec2 } from '../../domain/geometry';
import { REACH, type ShapeTile, type ThingTile, type Tile } from '../../domain/tiles';

/** What the camera can see of the ground, for deciding which tiles matter. */
export interface Sight {
  camera: Vector3;
  /** Corners of the visible ground, in order. They stop at the drawing distance. */
  corners: readonly Vec2[];
  /** How far beyond the screen tiles are kept ready, so moving the map never shows a gap. */
  margin: number;
  /** Map units per screen pixel, at this distance from the camera. */
  pixel: number;
  distance: number;
  /** Where the haze has swallowed everything. */
  far: number;
}
/** Map units per screen pixel further away or closer by. */
export const pixelAt = ({ pixel, distance }: Sight, far: number) => (pixel * far) / distance;
/** The distance at which a pixel covers this much. */
export const distanceFor = ({ pixel, distance }: Sight, size: number) => (size * distance) / pixel;
/** How far outside the visible ground a spot is. Zero or less is on screen. */
export function outside({ corners }: Pick<Sight, 'corners'>, x: number, y: number): number {
  let [most, isClockwise] = [-Infinity, 0];
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length];
    isClockwise += ax * by - bx * ay;
  });
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length];
    const length = Math.hypot(bx - ax, by - ay);
    if (length < 1e-6) return;
    const side = ((by - ay) * (x - ax) - (bx - ax) * (y - ay)) / length;
    most = Math.max(most, isClockwise > 0 ? side : -side);
  });
  return most;
}

/** A tile that's on the graphics card. */
export interface Drawn {
  objects: Object3D[];
  /** The same for the shadow picture. */
  casters?: Object3D[];
  /** Picks a level of detail, by the distance to the camera. */
  adapt?(distance: number, sight: Sight): void;
  dispose(): void;
}
/** Tiles uploaded in one frame, and how many when there's nothing to look at yet. */
const A_FEW = 3;
const MANY = 24;

/**
 * Keeps the tiles around the camera on the graphics card and lets go of the rest. Their numbers stay in memory, in a
 * small form, so a tile can come back at once.
 */
export class TileLayer<T extends Tile> {
  readonly group = new Group();
  readonly casters = new Group();
  private readonly drawn = new Map<T, Drawn>();

  constructor(
    private readonly tiles: readonly T[],
    private readonly draw: (tile: T) => Drawn,
    /** Beyond this distance from the camera a tile isn't drawn. It may depend on the view. */
    private readonly reach: (sight: Sight) => number,
  ) {}

  get count() {
    return this.drawn.size;
  }
  /** Returns whether anything came or went. */
  update(sight: Sight): boolean {
    const { camera, margin } = sight;
    const reach = this.reach(sight);
    const wanted: { tile: T; far: number }[] = [];
    let hasChanged = false;
    for (const tile of this.tiles) {
      const far = Math.max(0, Math.hypot(tile.x - camera.x, tile.y - camera.z, camera.y - Math.min(tile.top, camera.y)) - tile.half * 1.42); // prettier-ignore
      const off = far < reach + margin * 2 ? outside(sight, tile.x, tile.y) - tile.half * 1.42 : Infinity;
      const own = this.drawn.get(tile);
      if (own) {
        // It stays a while longer than it takes to appear, so going back and forth costs nothing.
        if (far > reach * 1.25 + margin || off > margin * 2.2) {
          this.drop(tile, own);
          hasChanged = true;
          continue;
        }
        const isShown = far < reach && off < margin;
        for (const object of own.objects) object.visible = isShown;
        if (isShown) own.adapt?.(far, sight);
      } else if (far < reach && off < margin) wanted.push({ tile, far: Math.max(0, off) * 3 + far });
    }
    if (!wanted.length) return hasChanged;
    wanted.sort((a, b) => a.far - b.far);
    for (const { tile } of wanted.slice(0, this.drawn.size ? A_FEW : MANY)) {
      const own = this.draw(tile);
      this.drawn.set(tile, own);
      this.group.add(...own.objects);
      if (own.casters?.length) this.casters.add(...own.casters);
      const { camera: at } = sight;
      own.adapt?.(Math.hypot(tile.x - at.x, tile.y - at.z), sight);
    }
    return true;
  }
  private drop(tile: T, own: Drawn) {
    this.group.remove(...own.objects);
    if (own.casters?.length) this.casters.remove(...own.casters);
    own.dispose();
    this.drawn.delete(tile);
  }
}

/** Sends a mesh to the graphics card with the next frame, even while it's still off screen. */
function upload(mesh: Mesh) {
  mesh.frustumCulled = false;
  mesh.onAfterRender = () => {
    mesh.frustumCulled = true;
    mesh.onAfterRender = () => {};
  };
  return mesh;
}
const sphereOf = ({ half, top }: Tile, at: Vector3) =>
  new Sphere(at.setY(top / 2), Math.hypot(half, half, top / 2) + 0.5);

/** One shape with several levels of detail. The level says how much of it to draw. */
export function drawShape(
  tile: ShapeTile,
  material: Material,
  levelAt: (distance: number, sight: Sight) => number,
  caster?: Material,
): Drawn {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(tile.position, 4));
  geometry.setAttribute('facing', new BufferAttribute(tile.facing, 4));
  if (tile.look) geometry.setAttribute('look', new BufferAttribute(tile.look, 4, true));
  geometry.setIndex(new BufferAttribute(tile.index, 1));
  const size = REACH / 32767;
  // The sphere is in the tile's own small numbers, like its corners.
  const sphere = sphereOf(tile, new Vector3());
  geometry.boundingSphere = new Sphere(sphere.center.divideScalar(size), sphere.radius / size);
  const objects = [material, ...(caster ? [caster] : [])].map((surface) => {
    const mesh = new Mesh(geometry, surface);
    mesh.position.set(tile.x, 0, tile.y);
    mesh.scale.setScalar(size);
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    return mesh;
  });
  upload(objects[0]);
  return {
    objects: [objects[0]],
    casters: objects.slice(1),
    adapt: (distance, sight) => {
      const level = levelAt(distance, sight);
      geometry.setDrawRange(0, level < 0 ? 0 : tile.levels[Math.min(level, tile.levels.length - 1)]);
    },
    dispose: () => geometry.dispose(),
  };
}

/** Many copies of one model, in full close by and simpler further away. */
export function drawThings(
  tile: ThingTile,
  { near, far = near, material, caster, shade, simpler = Infinity }: { near: BufferGeometry; far?: BufferGeometry; material: Material; caster?: Material; /** Shade on the ground for things that move, which the sun's picture leaves out. */ shade?: Material; simpler?: number },
): Drawn {
  const count = tile.matrices.length / 16;
  const matrices = new InstancedBufferAttribute(tile.matrices, 16);
  const colors = new InstancedBufferAttribute(tile.colors, 3, true);
  const sphere = sphereOf(tile, new Vector3(tile.x, 0, tile.y));
  const copy = (geometry: BufferGeometry, surface: Material) => {
    const mesh = new InstancedMesh(geometry, surface, 0);
    mesh.count = count;
    mesh.instanceMatrix = matrices;
    mesh.instanceColor = colors;
    mesh.boundingSphere = sphere;
    mesh.matrixAutoUpdate = false;
    return mesh;
  };
  const [close, distant] = [copy(near, material), copy(far, material)];
  const shadow = caster && copy(far, caster);
  const under = shade && copy(far, shade);
  if (under) under.renderOrder = 1;
  upload(distant);
  return {
    objects: [close, distant, ...(under ? [under] : [])],
    casters: shadow && [shadow],
    adapt: (distance, sight) => {
      close.visible = pixelAt(sight, distance) < simpler;
      distant.visible = !close.visible;
      if (under) under.visible = close.visible;
    },
    dispose: () => [close, distant, shadow, under].forEach((mesh) => mesh?.dispose()),
  };
} // prettier-ignore
