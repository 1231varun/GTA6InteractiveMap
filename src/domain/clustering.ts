import type { Vec2 } from './geometry';

export interface Stack<T> {
  x: number;
  y: number;
  items: T[];
}

/**
 * Gathers items that would cover each other. A stack sits exactly on its first
 * item and never on an average, so nothing is drawn where nothing is. Put the
 * most important items first. A grid keeps this fast with thousands of pins.
 */
export function stack<T>(items: readonly T[], position: (item: T) => Vec2, radius: number): Stack<T>[] {
  const stacks: Stack<T>[] = [];
  const cells = new Map<string, Stack<T>[]>();
  for (const item of items) {
    const [x, y] = position(item);
    const cx = Math.floor(x / radius);
    const cy = Math.floor(y / radius);
    let home: Stack<T> | undefined;
    let nearest = radius;
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const s of cells.get(`${cx + i},${cy + j}`) ?? []) {
          const distance = Math.hypot(s.x - x, s.y - y);
          if (distance < nearest) [nearest, home] = [distance, s];
        }
    if (home) {
      home.items.push(item);
      continue;
    }
    const created = { x, y, items: [item] };
    stacks.push(created);
    const key = `${cx},${cy}`;
    const cell = cells.get(key);
    if (cell) cell.push(created);
    else cells.set(key, [created]);
  }
  return stacks;
}

/** Sorts items into kinds, the largest first. Of two the same size, the one that came first stays first. */
export function byKind<T, K>(items: readonly T[], kindOf: (item: T) => K): [kind: K, items: T[]][] {
  const kinds = new Map<K, T[]>();
  for (const item of items) {
    const kind = kindOf(item);
    const same = kinds.get(kind);
    if (same) same.push(item);
    else kinds.set(kind, [item]);
  }
  return [...kinds].sort((a, b) => b[1].length - a[1].length);
}
