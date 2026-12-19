import { fitsFrame } from './positions';
import { AFTER_STORY, timingOf, type Task, type Timed, type Timing } from '../domain/chapters';
import type { Vec2 } from '../domain/geometry';
import type { MapFrame } from '../domain/frames';
import { GOOD_NAMES, holds, wantedBy, type Wanted } from '../domain/loot';
import { kindKey, type Category, type Pin } from '../domain/pins';
import type { Places, Region } from '../domain/places';
import {
  mergeProgress,
  parseProgress,
  restamp,
  stampKey,
  type OwnPin,
  type Progress,
  type ProgressKind,
} from '../domain/progress';
import type { Projection } from '../domain/projection';
import { search, type Searchable } from '../domain/search';
import { Emitter } from './emitter';
import type { Clock, ProgressSync, Settings, StateRepository } from './ports';

/** Busy everyday categories that start switched off, so the first view isn't buried. */
const QUIET: Category[] = ['event', 'flight', 'store', 'food', 'shop', 'garage', 'cash'];

export const defaultSettings = (): Settings => ({
  off: Object.fromEntries(QUIET.map((c) => [c, true])),
  offIn: {},
  offKinds: {},
  hideFound: false,
  story: false,
  labels: true,
  chapterNow: 0,
  time: 'dusk',
  mode: '2d',
  style: 'scenic',
  inside: false,
  base: '',
  maps: [],
  view: null,
});

export interface GuideDependencies {
  pins: Pin[];
  /** Things to do before a chapter ends that have no place of their own on the map. */
  tasks?: Task[];
  places: Places;
  regions: Region[];
  categoryNames: Record<Category, string>;
  projection: Projection;
  /** Set when our own map is drawn to scale, like the game's. */
  drawnFrame?: MapFrame;
  repository: StateRepository;
  sync: ProgressSync;
  clock: Clock;
}

/** The guide itself: every pin, what the user has done with it, and what should be showing. */
export class Guide {
  readonly events = new Emitter<'progress' | 'filters' | 'frame'>();
  readonly settings: Settings;
  private progress: Progress;
  private readonly byId: Map<string, Pin>;
  private readonly tasksByPin = new Map<string, Task[]>();
  private own: Pin[] = [];
  private frame: MapFrame | null;
  private positions = new Map<string, Vec2>();
  private only: { name: string; test: (pin: Pin) => boolean; whenever?: boolean } | null = null;

  constructor(private readonly deps: GuideDependencies) {
    this.frame = deps.drawnFrame ?? null;
    const { settings, progress } = deps.repository.load();
    this.settings = { ...defaultSettings(), ...settings };
    // Older copies kept the chapter under another name, where 5 meant everything.
    const old = (settings as { chapter?: number }).chapter;
    if (settings.chapterNow === undefined && old && old < 5) this.settings.chapterNow = old;
    delete (this.settings as { chapter?: number }).chapter;
    this.progress = progress;
    this.byId = new Map(deps.pins.map((p) => [p.id, p]));
    for (const task of deps.tasks ?? [])
      if (task.at) this.tasksByPin.set(task.at, [...(this.tasksByPin.get(task.at) ?? []), task]);
    this.refreshOwn();
  }

  async startSync() {
    await this.deps.sync.start((remote) => {
      const { merged, localIsNewer, remoteIsNewer } = mergeProgress(this.progress, remote);
      if (remoteIsNewer) this.replaceProgress(merged);
      return localIsNewer ? this.progress : null;
    });
  }

  /* ── Reading ── */

  get pins(): Pin[] {
    return [...this.deps.pins, ...this.own];
  }
  /** Names the map that's showing, so a saved position is never used on a map with another shape. */
  get mapName(): string {
    return this.settings.base || (this.deps.drawnFrame ? 'leonida' : '');
  }
  get synced() {
    return this.deps.sync.active;
  }
  get foundCount() {
    return this.pins.filter((p) => this.isFound(p)).length;
  }
  find(id: string) {
    return this.byId.get(id) ?? this.own.find((p) => p.id === id);
  }
  get foundIds() {
    return Object.keys(this.progress.found);
  }
  isFound(pin: Pin) {
    return !!this.progress.found[pin.id];
  }
  /** Hidden as a story spoiler. Nothing from a chapter the player says they've reached is one. */
  isMasked(pin: Pin) {
    const { story, chapterNow } = this.settings;
    const reached = chapterNow >= AFTER_STORY || (!!pin.chapter && pin.chapter <= chapterNow);
    return !!pin.story && !story && !reached;
  }
  isMoved(pin: Pin) {
    return pin.id in this.progress.moved;
  }
  noteFor(pin: Pin) {
    return this.progress.notes[pin.id] ?? '';
  }
  placeName(pin: Pin) {
    return this.deps.places[pin.place]?.name ?? 'My pin';
  }
  regionOf(pin: Pin) {
    return this.deps.regions.find((r) => r.places.has(pin.place))?.name ?? 'My pins';
  }
  get tasks(): readonly Task[] {
    return this.deps.tasks ?? [];
  }
  /** Ticked off, for a pin or a task. */
  isDone(id: string) {
    return !!this.progress.found[id];
  }
  /** How a pin or a task stands in the chapter the player is in. */
  timing(thing: Timed): Timing {
    return timingOf(thing, this.settings.chapterNow);
  }
  /** Tasks that are done at this pin. */
  tasksAt(pin: Pin): readonly Task[] {
    return this.tasksByPin.get(pin.id) ?? [];
  }
  /** Has something that closes with a chapter, still open and not yet done. Worth a mark on the map. */
  isTimed(pin: Pin) {
    const open = (thing: Timed, id: string) =>
      !!thing.closes && this.timing(thing) !== 'gone' && !this.isDone(id);
    return open(pin, pin.id) || this.tasksAt(pin).some((t) => open(t, t.id));
  }
  /** Belongs to what has to be done before the given chapter ends. */
  closesIn(pin: Pin, chapter: number) {
    return pin.closes?.chapter === chapter || this.tasksAt(pin).some((t) => t.closes.chapter === chapter);
  }
  /** Not open yet or already gone, so there's nothing to do about it now. */
  isOutOfReach(pin: Pin) {
    const timing = this.timing(pin);
    if (timing !== 'ahead' && timing !== 'gone') return false;
    // A shop that can't be robbed yet may still have something to buy in time.
    return !this.tasksAt(pin).some((t) => ['open', 'closing'].includes(this.timing(t)));
  }
  isShown(pin: Pin) {
    if (this.only) return this.only.test(pin) && (this.only.whenever || !this.isOutOfReach(pin));
    const { inside, off, offIn, offKinds, hideFound } = this.settings;
    const wanted = inside ? !!pin.interior && !offIn[pin.interior] : !off[pin.cat] && !offKinds[kindKey(pin)];
    return wanted && !(hideFound && this.isFound(pin)) && !this.isOutOfReach(pin);
  }
  /** Whether the pin only sits roughly in the right area on the current map. */
  isRough(pin: Pin) {
    return !this.isMoved(pin) && (!!pin.approximate || (!!this.frame && !pin.game && pin.cat !== 'mine'));
  }

  /** Places and pins that match, after the kinds of loot the words ask for. */
  search(query: string, limit = 40): ({ pin: Pin } | { place: string } | { loot: Wanted })[] {
    const { places, categoryNames } = this.deps;
    // What a place is known to hold counts as words about it, so "weed" finds the farms too.
    const held = ({ loot }: Pin) =>
      loot && !loot.typical ? loot.hauls.map((h) => GOOD_NAMES[h.good].name).join(' ') : '';
    const items: Searchable<{ pin: Pin } | { place: string }>[] = [
      ...Object.entries(places).map(([key, p]) => ({ value: { place: key }, name: p.name, boost: 1.1 })),
      ...this.pins
        .filter((p) => !this.isMasked(p))
        // Among equal matches, the place that pays most comes first.
        .sort((a, b) => (b.loot?.worth?.high ?? 0) - (a.loot?.worth?.high ?? 0))
        .map((p) => ({
          value: { pin: p },
          name: p.name,
          text: `${this.placeName(p)} ${categoryNames[p.cat]} ${p.label ?? ''} ${p.description} ${held(p)}`,
        })),
    ];
    const loot = wantedBy(query).filter((wanted) => this.lootCount(wanted));
    return [...loot.map((wanted) => ({ loot: wanted })), ...search(items, query, limit)];
  }
  /** How many places have a kind of loot. */
  lootCount(wanted: Wanted) {
    return this.pins.filter((p) => holds(p.loot, wanted)).length;
  }

  /* ── Where things are on the current base map ── */

  /** Pass null for the drawn map. */
  useFrame(frame: MapFrame | null) {
    this.frame = frame ?? this.deps.drawnFrame ?? null;
    this.positions.clear();
    this.events.emit('frame');
  }
  positionOf(pin: Pin): Vec2 {
    const moved = this.progress.moved[pin.id];
    if (!this.frame) return moved ? [moved[0], moved[1]] : [pin.x, pin.y];
    const known = this.positions.get(pin.id);
    if (known) return known;
    const { projection } = this.deps;
    const game: Vec2 = moved
      ? moved.length > 3
        ? [moved[2], moved[3]]
        : projection.toGame([moved[0], moved[1]])
      : (pin.game ?? projection.toGame([pin.x, pin.y]));
    const at = this.frame.toMap(game);
    this.positions.set(pin.id, at);
    return at;
  }
  positionOfPlace(key: string): Vec2 {
    const p = this.deps.places[key];
    return this.frame
      ? this.frame.toMap(p.g ?? p.label ?? this.deps.projection.toGame([p.x, p.y]))
      : [p.x, p.y];
  }
  /** Game coordinates of a spot on the current map, and back. They survive a change of base map. */
  gameAt(at: Vec2): Vec2 {
    return (this.frame ?? this.deps.projection).toGame(at);
  }
  mapAt(game: Vec2): Vec2 {
    return (this.frame ?? this.deps.projection).toMap(game);
  }
  /** Drawn-map coordinates first, then game coordinates if this map gave them to us. */
  private toSaved(at: Vec2): number[] {
    return fitsFrame(this.frame, this.deps.projection, at);
  }

  /* ── Changing progress ── */

  toggleFound(pin: Pin) {
    this.toggleDone(pin.id);
  }
  toggleDone(id: string) {
    if (this.progress.found[id]) delete this.progress.found[id];
    else this.progress.found[id] = 1;
    this.changed('found', id);
  }
  setNote(pin: Pin, text: string) {
    if (text.trim()) this.progress.notes[pin.id] = text;
    else delete this.progress.notes[pin.id];
    this.changed('note', pin.id, false);
  }
  move(pin: Pin, at: Vec2) {
    this.progress.moved[pin.id] = this.toSaved(at);
    this.positions.delete(pin.id);
    this.changed('move', pin.id);
  }
  resetPosition(pin: Pin) {
    delete this.progress.moved[pin.id];
    this.positions.delete(pin.id);
    this.changed('move', pin.id);
  }
  addPin(at: Vec2): Pin {
    const [x, y, X, Y] = this.toSaved(at);
    const pin: OwnPin = {
      id: `my-${this.deps.clock.now()}`,
      name: 'New pin',
      x,
      y,
      ...(X === undefined ? {} : { g: [X, Y] }),
    };
    this.progress.custom.push(pin);
    delete this.settings.off.mine;
    this.changed('own', pin.id);
    return this.find(pin.id)!;
  }
  renamePin(pin: Pin, name: string) {
    const own = this.progress.custom.find((p) => p.id === pin.id);
    if (!own) return;
    own.name = pin.name = name.trim() || 'My pin';
    this.changed('own', pin.id, false);
  }
  deletePin(pin: Pin) {
    this.progress.custom = this.progress.custom.filter((p) => p.id !== pin.id);
    delete this.progress.found[pin.id];
    delete this.progress.notes[pin.id];
    delete this.progress.moved[pin.id];
    this.changed('own', pin.id);
  }

  /* ── Filters and settings ── */

  set(change: Partial<Settings>) {
    if (change.inside) this.only = null;
    Object.assign(this.settings, change);
    this.save();
    this.events.emit('filters');
  }
  /** The topic on show by itself, or ''. */
  get showingOnly() {
    return this.only?.name ?? '';
  }
  /** Shows one topic by itself for now. The user's own filters are left alone, and come back after. */
  showOnly(name: string, categories: readonly Category[]) {
    this.showWhere(name, (pin) => categories.includes(pin.cat));
  }
  /** The same for any choice of pins. `whenever` also shows what the player's chapter would hide. */
  showWhere(name: string, test: (pin: Pin) => boolean, whenever = false) {
    this.only = { name, test, whenever };
    this.events.emit('filters');
  }
  showEverything() {
    if (!this.only) return;
    this.only = null;
    this.events.emit('filters');
  }
  toggleCategories(categories: readonly Category[], hidden: boolean) {
    this.only = null;
    for (const c of categories) {
      this.settings.off[c] = hidden;
      // Switching a whole category on brings back all of it.
      if (!hidden) for (const kind of Object.keys(this.settings.offKinds)) if (kind.startsWith(`${c}/`)) delete this.settings.offKinds[kind]; // prettier-ignore
    }
    this.set({});
  }
  /** Switches one kind on or off. From a hidden category, only the chosen kind comes back. */
  toggleKind(category: Category, kind: string, all: readonly string[]) {
    this.only = null;
    const { off, offKinds } = this.settings;
    if (off[category]) {
      off[category] = false;
      for (const k of all) offKinds[k] = k !== kind;
    } else offKinds[kind] = !offKinds[kind];
    if (all.every((k) => offKinds[k])) this.toggleCategories([category], true);
    else this.set({});
  }
  toggleInterior(kind: string) {
    this.only = null;
    this.settings.offIn[kind] = !this.settings.offIn[kind];
    this.set({});
  }
  /** Saves without telling the interface to redraw. */
  save() {
    this.deps.repository.save(this.settings, this.progress);
  }

  /* ── Backup ── */

  exportBackup() {
    return JSON.stringify({ app: 'afterglow', ...this.progress });
  }
  /** Returns false if the text isn't an Afterglow backup. */
  importBackup(text: string) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return false;
    }
    const app = (data as { app?: unknown } | null)?.app;
    if (app !== 'afterglow' && app !== 'saltline') return false;
    this.replaceProgress(restamp(parseProgress(data), this.deps.clock.now()));
    this.deps.sync.push(this.progress);
    return true;
  }

  private changed(kind: ProgressKind, id: string, redraw = true) {
    this.progress.stamp[stampKey(kind, id)] = this.deps.clock.now();
    this.refreshOwn();
    this.save();
    this.deps.sync.push(this.progress);
    if (redraw) this.events.emit('progress');
  }
  private replaceProgress(progress: Progress) {
    this.progress = progress;
    this.positions.clear();
    this.refreshOwn();
    this.save();
    this.events.emit('progress');
  }
  private refreshOwn() {
    this.own = this.progress.custom.map((p) => ({
      id: p.id, cat: 'mine', name: p.name, x: p.x, y: p.y, game: p.g, place: '', description: '', steps: [], sources: [],
    })); // prettier-ignore
  }
}
