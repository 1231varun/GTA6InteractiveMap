import { Box3, Frustum, Matrix4, type PerspectiveCamera } from 'three';
import { TILE_SCALE, tileFrame } from '../../application/base-maps';
import type { GroundView, TileBounds } from '../../domain/tiles';

/** Answers what the camera can see of the tile grid, at any tilt. */
export class CameraGroundView implements GroundView {
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly box = new Box3();
  private camera: PerspectiveCamera | null = null;
  private perPixel = 1;

  look(camera: PerspectiveCamera, pixelsHigh: number) {
    this.camera = camera;
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    this.perPixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / pixelsHigh / TILE_SCALE;
  }
  isVisible(bounds: TileBounds) {
    return this.frustum.intersectsBox(this.boxOf(bounds));
  }
  unitsPerPixel(bounds: TileBounds) {
    return this.boxOf(bounds).distanceToPoint(this.camera!.position) * this.perPixel;
  }
  private boxOf({ corner, size }: TileBounds) {
    const [x, y] = tileFrame.toMap(corner);
    const width = size * TILE_SCALE;
    this.box.min.set(x, 0, y);
    this.box.max.set(x + width, 0.01, y + width);
    return this.box;
  }
}
