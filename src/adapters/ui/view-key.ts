import type { MapRenderer } from '../../application/ports';

/**
 * Changes whenever things on the map land somewhere else on the screen. The panel and card slide
 * the picture without moving the camera, so this also follows a point on the ground.
 */
export function viewKey(renderer: Pick<MapRenderer, 'view' | 'size' | 'project'>): string {
  const { x, z, d, p, yaw, rise } = renderer.view;
  const [left, top] = renderer.project(x, z, 0);
  return [x, z, d, p, yaw, rise, left, top, ...renderer.size].map((v) => v.toFixed(3)).join();
}
