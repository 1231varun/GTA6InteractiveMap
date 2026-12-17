interface Point {
  x: number;
  y: number;
}

/**
 * Finds fingers we still count as down although they've lifted. Phones sometimes never tell us. The screen's own list
 * of touches is the truth, but it numbers them differently, so fingers are matched by where they are.
 */
export function ghostsAmong<K>(known: ReadonlyMap<K, Point>, touches: readonly Point[]): K[] {
  const left = new Map(known);
  if (left.size <= touches.length) return [];
  for (const touch of touches) {
    let match: K | undefined;
    let nearest = Infinity;
    for (const [id, { x, y }] of left) {
      const distance = Math.hypot(x - touch.x, y - touch.y);
      if (distance < nearest) [nearest, match] = [distance, id];
    }
    left.delete(match!);
  }
  return [...left.keys()];
}
