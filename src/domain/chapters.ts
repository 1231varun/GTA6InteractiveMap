/** The story's chapters. Before them comes a prologue, which counts as chapter 0. */
export const CHAPTERS = [1, 2, 3, 4, 5] as const;
/** Chosen by someone who has finished the story. */
export const AFTER_STORY = 6;

/** When something stops being possible, where guides say it does. */
export interface Closing {
  /** The last chapter it can be done in. */
  chapter: number;
  /** The mission that closes it. */
  mission?: string;
  /** It can only be had during that mission, not in free roam. */
  inside?: boolean;
  /** Where the same thing can still be had afterwards, if anywhere. */
  later?: string;
  /** Guides disagree, or only one mentions it. */
  unsure?: boolean;
}
/** What the chapter view needs to know about a pin or a task. */
export interface Timed {
  /** The chapter it opens in. */
  chapter?: number;
  closes?: Closing;
}
/** Something to do before a chapter ends that isn't one place on the map. */
export interface Task extends Timed {
  id: string;
  name: string;
  what: string;
  steps: string[];
  closes: Closing;
  /** The pin to go to for it, if there is one. */
  at?: string;
  story?: boolean;
  sources: string[];
}

/**
 * How something stands for a player in a given chapter:
 * not open yet, open with no hurry, to be done before this chapter ends, or gone.
 */
export type Timing = 'ahead' | 'open' | 'closing' | 'gone';
/** Chapter 0 stands for "not said", and then nothing is hidden or urgent. */
export function timingOf({ chapter = 0, closes }: Timed, now: number): Timing {
  if (!now) return 'open';
  if (chapter > now) return 'ahead';
  if (!closes) return 'open';
  return closes.chapter < now ? 'gone' : closes.chapter === now ? 'closing' : 'open';
}
/** Whether it first becomes possible in this chapter. */
export const opensIn = ({ chapter = 0 }: Timed, now: number) => chapter === now && now > 0;

const nameOf = (chapter: number) => (chapter ? `Chapter ${chapter}` : 'the prologue');
/** "Chapter 1 only", "Until Chapter 3 ends", "From Chapter 2" or "Any time". */
export function whenOf({ chapter = 0, closes }: Timed) {
  if (!closes) return chapter > 1 ? `From ${nameOf(chapter)}` : 'Any time';
  if (closes.inside) return `Only during ${closes.mission}`;
  if (chapter >= closes.chapter) return `${nameOf(closes.chapter).replace(/^t/, 'T')} only`;
  return chapter > 1 ? `Chapters ${chapter} to ${closes.chapter}` : `Until ${nameOf(closes.chapter)} ends`;
}
/** The rest of it: what closes it, whether guides agree, and where to get it afterwards. */
export function closingNote({ closes }: Timed) {
  if (!closes) return '';
  return [
    closes.inside
      ? `A mission in Chapter ${closes.chapter}. It can't be replayed.`
      : closes.mission && `Closes with ${closes.mission}.`,
    closes.unsure && 'Guides disagree about this.',
    closes.later && `If you miss it: ${closes.later}`,
  ]
    .filter(Boolean)
    .join(' ');
}
