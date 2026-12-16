import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  Texture,
  type Scene,
} from 'three';
import type { DecodedImage } from '../../application/ports';
import type { SheetPlacement } from '../../domain/frames';

export interface Extent {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** A picture lying flat on the ground, with its first row to the north. */
function flatPicture(source: TexImageSource, { x0, y0, x1, y1 }: Extent) {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([x0, 0, y0, x0, 0, y1, x1, 0, y0, x1, 0, y1]), 3),
  );
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const map = new Texture(source as HTMLImageElement);
  Object.assign(map, {
    flipY: false,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: 4,
    needsUpdate: true,
  });
  return new Mesh(
    geometry,
    new MeshBasicMaterial({ map, side: DoubleSide, depthTest: false, depthWrite: false }),
  );
}
function discard(mesh: ReturnType<typeof flatPicture>) {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.map?.dispose();
  mesh.material.dispose();
}

/** An image the user loaded, laid out around the middle of the scene. */
export class ImageLayer {
  private readonly group = new Group();
  constructor(scene: Scene) {
    scene.add(this.group);
  }
  clear() {
    for (const child of [...this.group.children]) discard(child as ReturnType<typeof flatPicture>);
  }
  show({ w, h, pieces }: DecodedImage): { placement: SheetPlacement; extent: Extent } {
    this.clear();
    const unitsPerPixel = 1250 / Math.max(w, h);
    const width = w * unitsPerPixel;
    const height = h * unitsPerPixel;
    const x = 500 - width / 2;
    const y = 545 - height / 2;
    for (const piece of pieces) {
      const left = x + piece.x * width;
      const top = y + piece.y * height;
      const mesh = flatPicture(piece.source, {
        x0: left,
        y0: top,
        x1: left + piece.w * width,
        y1: top + piece.h * height,
      });
      // The graphics card keeps its own copy, so free ours once it's uploaded.
      mesh.material.map!.onUpdate = () => {
        piece.source.width = piece.source.height = 1;
        mesh.material.map!.onUpdate = null;
      };
      this.group.add(mesh);
    }
    return { placement: { x, y, unitsPerPixel }, extent: { x0: x, x1: x + width, y0: y, y1: y + height } };
  }
}
