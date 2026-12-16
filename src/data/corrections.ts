import type { Vec2 } from '../domain/geometry';
import { ENTRIES } from './entries';

/* Fixes to the written entries and the imported markers, found while checking them against newer guides. */

/** The same thing listed twice: a written entry, and the imported marker that shows exactly where it is. */
export const SAME_AS: Record<string, string> = {
  'p-hallow': 'i1aefe32',
  'm-carcass': 'ie3c15d6',
  'm-belville': 'i47cf2cd',
};

/** Where several newer guides agree on a better position. */
export const MOVED: Record<string, { game: Vec2; place: string }> = {
  'g-lowpoint': { game: [-1311, 442], place: 'littlecuba' },
  // Outside the ice cream shop it belongs to, not in Crosstown.
  i9f82e4f: { game: [-4068, -2506], place: 'grassrivers' },
  'v-rsx': { game: [-546, 1467], place: 'bayside' },
  'v-banshee': { game: [-1632, -1751], place: 'southside' },
  'v-hellfire': { game: [-6962, 150], place: 'capri' },
};

/** Listed by one older guide only, while four newer ones place the same card where there's already a pin. */
const DROPPED: ReadonlySet<string> = new Set(['k-daisy', 'k-pierce']);

/** Animals to study with binoculars, which an older guide took for WAiNK scans. */
const ANIMALS: ReadonlySet<string> = new Set(['w-poodle', 'w-labrador']);

/** The written entries with those two fixes made. */
export const WRITTEN = ENTRIES.filter((e) => !DROPPED.has(e.id)).map((e) =>
  ANIMALS.has(e.id) ? { ...e, cat: 'egg' as const, label: 'Animal to study' } : e,
);
