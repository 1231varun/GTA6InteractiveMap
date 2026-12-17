/** Somewhere a person has been: the bare map, a card on it, a guide page, or the map showing one page's locations. */
export type Spot =
  | { kind: 'map' }
  | { kind: 'pin'; id: string }
  | { kind: 'place'; id: string }
  | { kind: 'group'; id: string }
  | { kind: 'show'; id: string }
  | { kind: 'guide'; id: string };
export type Stop = Spot & {
  title: string;
  /** Where the map was: across, down and distance. */
  view?: [x: number, z: number, d: number];
  /** How far down a guide page they had read. */
  scroll?: number;
};

const MAP: Stop = { kind: 'map', title: 'Map' };
const isSame = (a: Stop, b: Stop) => a.kind === b.kind && ('id' in a && a.id) === ('id' in b && b.id);

/** The steps someone took between the map and the guides, so they can go back and forward through them. */
export class Trail {
  private constructor(
    private readonly stops: Stop[],
    private at: number,
  ) {}
  static start() {
    return new Trail([MAP], 0);
  }
  /** Picks up a saved trail, for when the page was reloaded. */
  static resume(stops: unknown, at: number) {
    const isUsable = Array.isArray(stops) && stops.every((s: Partial<Stop> | null) => s?.kind && s.title);
    return isUsable && stops[at] ? new Trail(stops as Stop[], at) : null;
  }

  get all(): readonly Stop[] {
    return this.stops;
  }
  get index() {
    return this.at;
  }
  get current() {
    return this.stops[this.at];
  }
  get before(): Stop | undefined {
    return this.stops[this.at - 1];
  }
  get after(): Stop | undefined {
    return this.stops[this.at + 1];
  }
  has(index: number) {
    return index in this.stops;
  }

  /** Goes somewhere new, which drops whatever was ahead. Returns false if that's where they already are. */
  visit(stop: Stop) {
    if (isSame(stop, this.current)) return false;
    this.add(stop);
    return true;
  }
  add(stop: Stop = MAP) {
    this.stops.splice(++this.at, Infinity, stop);
  }
  /** Puts another stop in place of this one. */
  swap(stop: Stop = MAP) {
    this.stops[this.at] = stop;
  }
  /** Adds what's worth remembering about this stop. */
  note(facts: Pick<Stop, 'view' | 'scroll'> & { title?: string }) {
    this.stops[this.at] = { ...this.current, ...facts };
  }
  moveTo(index: number) {
    if (this.has(index)) this.at = index;
  }
  /** How many steps back the map was last seen without a guide over it, or 0 if it never was. */
  get stepsToMap() {
    for (let i = this.at - 1; i >= 0; i--) if (this.stops[i].kind !== 'guide') return this.at - i;
    return 0;
  }
}
