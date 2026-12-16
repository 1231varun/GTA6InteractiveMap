import type { Vec2 } from './geometry';

/** A pin the user added. */
export interface OwnPin {
  id: string;
  name: string;
  x: number;
  y: number;
  g?: Vec2;
}

/** Where the user moved a pin: the drawn map, then game coordinates when known. */
export type MovedTo = number[];

export interface Progress {
  found: Record<string, 1>;
  notes: Record<string, string>;
  moved: Record<string, MovedTo>;
  custom: OwnPin[];
  /** When each item last changed, so two devices can be merged item by item. */
  stamp: Record<string, number>;
}

export type ProgressKind = 'found' | 'note' | 'move' | 'own';
const PREFIX: Record<ProgressKind, string> = { found: 'f', note: 'n', move: 'm', own: 'c' };

export const emptyProgress = (): Progress => ({ found: {}, notes: {}, moved: {}, custom: [], stamp: {} });
export const stampKey = (kind: ProgressKind, id: string) => PREFIX[kind] + id;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const entriesOf = (v: unknown) => (isRecord(v) ? Object.entries(v) : []);

/** Reads progress from storage, a backup or another device. Anything malformed is dropped. */
export function parseProgress(raw: unknown): Progress {
  const data = isRecord(raw) ? raw : {};
  const list = Array.isArray(data.custom) ? data.custom : [];
  return {
    found: Object.fromEntries(entriesOf(data.found).map(([id]) => [id, 1 as const])),
    notes: Object.fromEntries(entriesOf(data.notes).map(([id, text]) => [id, String(text)])),
    moved: Object.fromEntries(
      entriesOf(data.moved).filter(
        (e): e is [string, number[]] => Array.isArray(e[1]) && e[1].length > 1 && e[1].every(isNumber),
      ),
    ),
    custom: list
      .filter((p) => isRecord(p) && isNumber(p.x) && isNumber(p.y))
      .map((p) => ({
        id: String(p.id),
        name: String(p.name),
        x: p.x,
        y: p.y,
        ...(Array.isArray(p.g) && p.g.every(isNumber) ? { g: [p.g[0], p.g[1]] as Vec2 } : {}),
      })),
    stamp: Object.fromEntries(entriesOf(data.stamp).filter((e): e is [string, number] => isNumber(e[1]))),
  };
}

/** Marks everything as changed now, so a restored backup wins over older copies. */
export function restamp(progress: Progress, now: number): Progress {
  const stamp: Progress['stamp'] = {};
  for (const id of Object.keys(progress.found)) stamp[stampKey('found', id)] = now;
  for (const id of Object.keys(progress.notes)) stamp[stampKey('note', id)] = now;
  for (const id of Object.keys(progress.moved)) stamp[stampKey('move', id)] = now;
  for (const pin of progress.custom) stamp[stampKey('own', pin.id)] = now;
  return { ...progress, stamp };
}

/** Merges two copies item by item. The latest change wins, including deletions. */
export function mergeProgress(local: Progress, remote: Progress) {
  const merged: Progress = {
    found: { ...local.found },
    notes: { ...local.notes },
    moved: { ...local.moved },
    custom: [...local.custom],
    stamp: { ...local.stamp },
  };
  let localIsNewer = false;
  let remoteIsNewer = false;
  for (const key of new Set([...Object.keys(local.stamp), ...Object.keys(remote.stamp)])) {
    const mine = local.stamp[key] ?? 0;
    const theirs = remote.stamp[key] ?? 0;
    if (mine === theirs) continue;
    if (mine > theirs) {
      localIsNewer = true;
      continue;
    }
    remoteIsNewer = true;
    merged.stamp[key] = theirs;
    const id = key.slice(1);
    if (key[0] === PREFIX.own) {
      const pin = remote.custom.find((p) => p.id === id);
      merged.custom = merged.custom.filter((p) => p.id !== id);
      if (pin) merged.custom.push(pin);
    } else {
      const field = key[0] === PREFIX.found ? 'found' : key[0] === PREFIX.note ? 'notes' : 'moved';
      const target: Record<string, unknown> = merged[field];
      if (id in remote[field]) target[id] = remote[field][id];
      else delete target[id];
    }
  }
  return { merged, localIsNewer, remoteIsNewer };
}
