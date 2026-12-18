import type { Closing, Task, Timed } from '../domain/chapters';
import type { Category } from '../domain/pins';
import file from './chapters.json';

/* What guides say about when things can be done: which mission closes each chapter, what goes with it, and what can
   wait. In our own words. Everything names the pages it's based on. */

/** Opens in, closes in, the mission that closes it, where to get it later, 1 if guides aren't sure, 1 if it's inside that mission. */
type PackedWindow = [
  from: number,
  until?: number,
  mission?: string,
  later?: string,
  unsure?: 0 | 1,
  inside?: 1,
];
interface Packed {
  /** Pages that say nothing needed for 100% can be missed. */
  general: string[];
  ends: { chapter: number; mission: string; how: string; opens: string[]; sources: string[] }[];
  tasks: {
    id: string;
    name: string;
    what: string;
    steps?: string[];
    when: PackedWindow;
    at?: string;
    story?: 1;
    sources: string[];
  }[];
  anytime: { what: string; categories: Category[]; sources: string[] }[];
  pins: Record<string, PackedWindow>;
}
const packed = file as unknown as Packed;

const closing = ([, until, mission, later, unsure, inside]: PackedWindow): Closing | undefined =>
  until === undefined
    ? undefined
    : {
        chapter: until,
        mission: mission || undefined,
        later: later || undefined,
        unsure: unsure ? true : undefined,
        inside: inside ? true : undefined,
      };
const timed = (when: PackedWindow): Timed => ({ chapter: when[0] || undefined, closes: closing(when) });

/** The mission that closes each chapter, how it starts, and what the chapter opens. */
export const CHAPTER_ENDS: ReadonlyMap<number, Omit<Packed['ends'][number], 'chapter'>> = new Map(
  packed.ends.map(({ chapter, ...end }) => [chapter, end]),
);
export const TASKS: Task[] = packed.tasks.map(({ when, steps = [], story, ...task }) => ({
  ...task,
  ...timed(when),
  closes: closing(when)!,
  steps,
  story: story ? true : undefined,
}));
/** When each pin opens and closes, for the pins guides say anything about. */
export const PIN_TIMING: ReadonlyMap<string, Timed> = new Map(
  Object.entries(packed.pins).map(([id, when]) => [id, timed(when)]),
);
/** Kinds of things that guides say can always wait. */
export const ANYTIME = packed.anytime;
const CAN_WAIT = new Set(ANYTIME.flatMap((a) => a.categories));
export const canWait = (category: Category) => CAN_WAIT.has(category);
export const CHAPTER_SOURCES: string[] = [
  ...new Set([
    ...packed.general,
    ...[...packed.ends, ...packed.tasks, ...packed.anytime].flatMap((x) => x.sources),
  ]),
];
