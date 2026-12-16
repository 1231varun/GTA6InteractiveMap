import {
  BoxGeometry,
  BufferAttribute,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  Vector2,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { displayColor } from './palette';

/** Paints a shape one colour and tags it with the kind of surface it is. */
export function part(geometry: BufferGeometry, color: string, kind = 0): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.attributes.position.count;
  const c = displayColor(color);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.setAttribute('kind', new BufferAttribute(new Float32Array(n).fill(kind), 1));
  g.deleteAttribute('uv');
  return g;
}

/**
 * Lets go of a shape's numbers once the graphics card has its own copy. For large shapes that never change.
 * Its bounding sphere has to be set first, because it can't be worked out afterwards.
 */
export function keepOnCard<T extends BufferGeometry>(geometry: T): T {
  const drop = function (this: BufferAttribute) {
    this.array = new (this.array.constructor as Float32ArrayConstructor)(0);
  };
  for (const attribute of [...Object.values(geometry.attributes), geometry.index])
    if (attribute instanceof BufferAttribute) attribute.onUpload(drop);
  return geometry;
}

/** A box standing on y. */
export const box = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color = '#ffffff',
  kind = 0,
) => part(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), color, kind);

/** A pitched roof, with its ridge running along z. */
export function gable(w: number, h: number, d: number, y: number, color: string, kind = 0) {
  const outline = new Shape([new Vector2(-w / 2, 0), new Vector2(w / 2, 0), new Vector2(0, h)]);
  return part(
    new ExtrudeGeometry(outline, { depth: d, bevelEnabled: false }).translate(0, y, -d / 2),
    color,
    kind,
  );
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Adds flat triangles with upward normals, for decks and ribbons. */
export function ribbon(vertices: number[], color: string) {
  const up = vertices.map((_, i) => (i % 3 === 1 ? 1 : 0));
  const g = new BoxGeometry().toNonIndexed();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.setAttribute('normal', new Float32BufferAttribute(up, 3));
  return part(g, color);
}
