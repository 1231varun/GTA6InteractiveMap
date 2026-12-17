import { Trail, type Stop } from '../../domain/trail';
import { isFramed } from './dom';

const SAVED = 'afterglow.trail';
/** If the browser hasn't gone back by now, it isn't going to. */
const PATIENCE = 700;
interface Mark {
  trail: string;
  step: number;
}
type Facts = Parameters<Trail['note']>[0];

/**
 * Keeps the trail and the browser's own history in step, so the buttons on screen, a phone's back button and a swipe
 * all do the same thing.
 */
export class Steps {
  private trail = Trail.start();
  private id = Math.random().toString(36).slice(2);
  /** Inside another site the address bar isn't ours, so the trail manages alone. */
  private usesBrowser = !isFramed();
  private isOpening = false;
  private keepsView = false;
  private target: number | null = null;
  private timer = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly parts: {
      /** Shows a stop again. The view stays as it is when a person only closed something. */
      arrive: (stop: Stop, keepsView: boolean) => void;
      /** What to remember about the stop being left. */
      facts: () => Facts;
      onChange: () => void;
    },
  ) {
    addEventListener('popstate', () => {
      const mark = this.mark;
      if (mark) this.land(mark.step);
    });
    // A phone may drop the page while another app is open, and load it again afterwards.
    document.addEventListener('visibilitychange', () => document.hidden && this.keep());
    addEventListener('pagehide', () => this.keep());
  }

  get current() {
    return this.trail.current;
  }
  get before() {
    return this.trail.before;
  }
  get after() {
    return this.trail.after;
  }
  get stepsToMap() {
    return this.trail.stepsToMap;
  }
  /** Whether the browser is at one of these stops, rather than at an address someone typed. */
  get isOurs() {
    return !!this.mark;
  }
  private get mark(): Mark | null {
    const mark = history.state as Mark | null;
    return mark?.trail === this.id ? mark : null;
  }

  /** Takes up the trail from before a reload. Returns false if there is none. */
  resume() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SAVED) ?? 'null') as {
        id: string;
        stops: unknown;
      } | null;
      const mark = history.state as Mark | null;
      const trail = saved && mark?.trail === saved.id ? Trail.resume(saved.stops, mark.step) : null;
      if (!saved || !trail) return false;
      [this.trail, this.id] = [trail, saved.id];
    } catch {
      return false;
    }
    this.parts.onChange();
    return true;
  }
  /** Whatever is opened now is where the trail begins, so going back leaves the site as expected. */
  startWith(open: () => void) {
    this.isOpening = true;
    this.save();
    open();
    this.isOpening = false;
  }
  /** From here on, what's opened comes after the beginning. */
  goOn() {
    this.isOpening = false;
  }
  /** Goes on from an address that was typed or followed, which the browser already counts as a step. */
  adopt() {
    this.trail.add();
    this.save();
  }

  visit(stop: Stop) {
    if (this.isOpening) {
      this.trail.swap(stop);
      return this.save();
    }
    this.trail.note(this.parts.facts());
    if (!this.trail.visit(stop)) return;
    this.save('pushState');
  }
  /** Replaces the current stop with the bare map. */
  clear() {
    this.trail.swap();
    this.save();
  }
  rename(title: string) {
    this.trail.note({ title });
    this.save();
  }
  go(by: number, keepsView = false) {
    const target = this.trail.index + by;
    if (!by || this.target !== null || !this.trail.has(target)) return;
    this.trail.note(this.parts.facts());
    this.keepsView = keepsView;
    this.target = target;
    if (!this.usesBrowser) return this.land(target);
    this.timer = window.setTimeout(() => this.land(target), PATIENCE);
    history.go(by);
  }
  /** Going back takes the browser a moment. Anything opened meanwhile waits its turn. */
  whenSettled(act: () => void) {
    if (this.target === null) act();
    else this.waiting.push(act);
  }

  private keep() {
    this.trail.note(this.parts.facts());
    this.save(null);
  }
  private land(step: number) {
    clearTimeout(this.timer);
    const { keepsView } = this;
    this.target = null;
    this.keepsView = false;
    this.trail.note(this.parts.facts());
    this.trail.moveTo(step);
    this.save(null);
    this.parts.arrive(this.trail.current, keepsView);
    for (const act of this.waiting.splice(0)) act();
  }
  private save(how: 'pushState' | 'replaceState' | null = 'replaceState') {
    if (this.usesBrowser)
      try {
        const mark: Mark = { trail: this.id, step: this.trail.index };
        if (how) history[how](mark, '');
        sessionStorage.setItem(SAVED, JSON.stringify({ id: this.id, stops: this.trail.all }));
      } catch {
        /* not allowed here, so the trail lasts until the page is reloaded */
      }
    this.parts.onChange();
  }
}
