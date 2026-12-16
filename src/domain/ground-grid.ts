/** Heights at evenly spaced spots. The ground is drawn from it, and whatever stands on the ground reads it. */
export interface GroundGrid {
  /** Where the first spot is, in map units. */
  x0: number;
  y0: number;
  step: number;
  columns: number;
  rows: number;
  heights: Float32Array;
}

export function sampleGround(
  bounds: { x0: number; y0: number; x1: number; y1: number },
  step: number,
  heightAt: (x: number, y: number) => number,
): GroundGrid {
  const columns = Math.round((bounds.x1 - bounds.x0) / step) + 1;
  const rows = Math.round((bounds.y1 - bounds.y0) / step) + 1;
  const heights = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++)
      heights[j * columns + i] = heightAt(bounds.x0 + i * step, bounds.y0 + j * step);
  return { x0: bounds.x0, y0: bounds.y0, step, columns, rows, heights };
}

/**
 * The height of the drawn surface, which is made of two triangles to a square. Reading the same triangles
 * keeps roads, cars and buildings exactly on the ground, however steep it is.
 */
export function heightOn({ x0, y0, step, columns, rows, heights }: GroundGrid, x: number, y: number): number {
  const fx = Math.max(0, Math.min(columns - 1.001, (x - x0) / step));
  const fy = Math.max(0, Math.min(rows - 1.001, (y - y0) / step));
  const i = fx | 0;
  const j = fy | 0;
  const u = fx - i;
  const v = fy - j;
  const at = j * columns + i;
  const b = heights[at + 1];
  const c = heights[at + columns];
  if (u + v <= 1) return heights[at] + (b - heights[at]) * u + (c - heights[at]) * v;
  const d = heights[at + columns + 1];
  return d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
