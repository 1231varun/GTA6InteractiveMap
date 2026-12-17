import type { ScreenPoint } from '../../application/ports';
import { ghostsAmong } from '../../domain/fingers';
import { angleBetween } from '../../domain/geometry';
import type { Ui } from './context';
import { $ } from './dom';

interface Pointer extends ScreenPoint {
  isTouch: boolean;
  onMap: boolean;
}
interface Pair {
  a: ScreenPoint;
  b: ScreenPoint;
  middle: ScreenPoint;
  apart: number;
  angle: number;
}
type Kind = 'drag' | 'turn' | 'tap-zoom' | 'two-fingers';
interface Gesture {
  kind: Kind;
  startedAt: number;
  moved: boolean;
  from: ScreenPoint[];
  last: ScreenPoint;
  lastPair: Pair | null;
  /** Decided once it's clear what two fingers are doing. */
  mode: 'tilt' | 'free' | null;
  turning: boolean;
  twist: number;
  velocity: ScreenPoint;
  endedByOther: boolean;
}

const DOUBLE_TAP = { within: 320, near: 34 };
const QUICK = 260;
const SLACK = { touch: 7, mouse: 4 };
/** A small twist is ignored, so a plain pinch stays straight. */
const TWIST_START = 0.11;
const FLING = { from: 260, most: 2600, until: 18, drag: 4.6 };
const SETTLE = 90;
/** Buttons that float over the map. */
const FLOATING = '#nav, #view, #layers, #only';

const pairOf = (a: ScreenPoint, b: ScreenPoint): Pair => ({
  a: { x: a.x, y: a.y },
  b: { x: b.x, y: b.y },
  middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
  apart: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)),
  angle: Math.atan2(b.y - a.y, b.x - a.x),
});

/** Touch and mouse. Pointers are only recorded as they arrive; step() moves the map once per frame. */
export class Gestures {
  private readonly stage = $('#stage');
  private readonly canvas = $('#gl');
  /** Everything that's down. Only the first two move the map. */
  private readonly pointers = new Map<number, Pointer>();
  private gesture: Gesture | null = null;
  private fling: (ScreenPoint & { velocity: ScreenPoint }) | null = null;
  private muteClick = false;
  private lastTap = { at: 0, x: 0, y: 0 };
  private liftedAt = 0;

  constructor(
    private readonly ui: Ui,
    private readonly onTap: (at: ScreenPoint, isTouch: boolean) => void,
  ) {
    const { stage } = this;
    // Listening on the whole stage means a finger that lands on a place name still moves the map.
    stage.addEventListener('pointerdown', (e) => this.down(e));
    stage.addEventListener('pointermove', (e) => this.move(e));
    // Wherever a finger lifts, the map has to know.
    addEventListener('pointerup', (e) => this.up(e.pointerId, true));
    addEventListener('pointercancel', (e) => this.up(e.pointerId, false));
    addEventListener('pointerdown', (e) => this.pressAnywhere(e), true);
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const)
      addEventListener(type, (e) => this.dropGhosts(e), { capture: true, passive: true });
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    this.canvas.addEventListener('dblclick', (e) => ui.renderer.zoomAt(0.5, e.clientX, e.clientY));
    addEventListener('blur', () => this.letGo());
    addEventListener('pagehide', () => this.letGo());
    document.addEventListener('visibilitychange', () => document.hidden && this.letGo());
    const muffle = (e: Event) => {
      if (!this.muteClick) return;
      e.stopPropagation();
      e.preventDefault();
    };
    stage.addEventListener('click', muffle, true);
    // Keep the browser's own pinch and scroll out of the way.
    stage.addEventListener('touchstart', (e) => e.touches.length > 1 && e.preventDefault(), {
      passive: false,
    });
    stage.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    for (const buttons of document.querySelectorAll(FLOATING))
      buttons.addEventListener(
        'touchstart',
        (e) => (e as TouchEvent).touches.length > 1 && e.preventDefault(),
        {
          passive: false,
        },
      );
    for (const type of ['gesturestart', 'gesturechange'])
      document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }

  get isActive() {
    return this.pointers.size > 0 || !!this.fling;
  }

  private letGo() {
    this.pointers.clear();
    this.gesture = this.fling = null;
    this.canvas.classList.remove('drag');
  }
  /**
   * A finger we wrongly think is still down would turn every later drag into a pinch, so the map would spin and zoom
   * until it's restarted. Each touch is a chance to check who's really there.
   */
  private dropGhosts({ type, touches }: TouchEvent) {
    const fingers = new Map([...this.pointers].filter(([, p]) => p.isTouch));
    const ghosts = ghostsAmong(
      fingers,
      Array.from(touches, (t) => ({ x: t.clientX, y: t.clientY })),
    );
    if (!ghosts.length) return;
    // Browsers may report a lift here first, and then it's a real one.
    for (const id of ghosts) this.up(id, type === 'touchend');
    // This touch was mistaken for a second finger, so it starts again as a first one.
    if (type !== 'touchstart' || this.pointers.size !== 1) return;
    this.muteClick = false;
    this.liftedAt = 0;
    this.begin('drag');
  }
  /** A press on a button stops a glide. The second finger of a pinch often lands on one, and then it means the map. */
  private pressAnywhere(event: PointerEvent) {
    this.fling = null;
    const [first] = this.pointers.values();
    const { target } = event;
    if (!first?.isTouch || event.pointerType === 'mouse' || !(target instanceof Element)) return;
    if (!target.closest(FLOATING)) return;
    event.stopPropagation();
    this.down(event);
  }

  private begin(kind: Kind, moved = false) {
    const points = [...this.pointers.values()].map(({ x, y }) => ({ x, y }));
    this.gesture = {
      kind, moved, startedAt: performance.now(), from: points, last: points[0], mode: null, turning: false, twist: 0,
      lastPair: points.length > 1 ? pairOf(points[0], points[1]) : null, velocity: { x: 0, y: 0 }, endedByOther: false,
    }; // prettier-ignore
  }
  private capture(id: number) {
    try {
      this.stage.setPointerCapture(id);
    } catch {
      /* already lifted */
    }
  }

  private down(event: PointerEvent) {
    // A mouse has only one pointer, so anything else still down is left over.
    if (event.pointerType === 'mouse') this.letGo();
    this.fling = null;
    if (!this.pointers.size) {
      this.muteClick = false;
      this.ui.renderer.halt();
    }
    const isTouch = event.pointerType !== 'mouse';
    this.pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      isTouch,
      onMap: event.target === this.canvas,
    });
    if (this.pointers.size > 2) return;
    if (this.pointers.size === 2) {
      for (const id of this.pointers.keys()) this.capture(id);
      this.muteClick = true;
      this.begin('two-fingers');
      return;
    }
    const { at, x, y } = this.lastTap;
    const isSecondTap =
      performance.now() - at < DOUBLE_TAP.within &&
      Math.hypot(event.clientX - x, event.clientY - y) < DOUBLE_TAP.near;
    const wantsTurn = event.button === 2 || event.ctrlKey || event.shiftKey;
    this.begin(wantsTurn ? 'turn' : isSecondTap && isTouch ? 'tap-zoom' : 'drag');
  }

  private move(event: PointerEvent) {
    const pointer = this.pointers.get(event.pointerId);
    const { gesture } = this;
    if (!pointer || !gesture) return;
    // The button was let go where we couldn't see it.
    if (!pointer.isTouch && !event.buttons) return this.up(event.pointerId, false);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const place = [...this.pointers.keys()].indexOf(event.pointerId);
    if (place > 1) return;
    if (!gesture.moved) {
      const start = gesture.from[place] ?? gesture.from[0];
      if (
        Math.hypot(pointer.x - start.x, pointer.y - start.y) < (pointer.isTouch ? SLACK.touch : SLACK.mouse)
      )
        return;
      // One finger of a quick two-finger tap stayed down and is now dragging.
      if (gesture.endedByOther) return this.begin('drag', true);
      gesture.moved = this.muteClick = true;
      if (gesture.kind !== 'two-fingers') {
        this.capture(event.pointerId);
        gesture.last = { x: pointer.x, y: pointer.y };
      }
      this.canvas.classList.add('drag');
    }
    this.ui.renderer.wake();
  }

  private up(id: number, lifted: boolean) {
    const pointer = this.pointers.get(id);
    const { gesture } = this;
    this.pointers.delete(id);
    if (!pointer || !gesture) return;
    if (this.pointers.size) {
      const isQuickTap = lifted && !gesture.moved && performance.now() - gesture.startedAt < QUICK;
      if (isQuickTap) {
        gesture.endedByOther = true;
        gesture.from = [...this.pointers.values()].map(({ x, y }) => ({ x, y }));
      } else {
        // Carry on with what's still down, from where it is, without a jump.
        this.liftedAt = performance.now();
        this.begin(this.pointers.size > 1 ? 'two-fingers' : 'drag', true);
      }
      return;
    }
    this.canvas.classList.remove('drag');
    this.gesture = null;
    if (lifted) this.finish(gesture, pointer);
  }

  private finish(gesture: Gesture, { x, y, isTouch, onMap }: Pointer) {
    const { renderer } = this.ui;
    const now = performance.now();
    if (gesture.endedByOther) renderer.zoomAt(2, x, y);
    else if (gesture.kind === 'tap-zoom' && !gesture.moved) {
      this.lastTap.at = 0;
      renderer.zoomAt(0.45, x, y);
    } else if (gesture.moved) {
      const speed = Math.hypot(gesture.velocity.x, gesture.velocity.y);
      if (gesture.kind !== 'drag' || !isTouch || speed < FLING.from || now - this.liftedAt < 160) return;
      const k = Math.min(1, FLING.most / speed);
      this.fling = { x, y, velocity: { x: gesture.velocity.x * k, y: gesture.velocity.y * k } };
      renderer.wake();
    } else {
      this.lastTap = { at: now, x, y };
      // Place names have their own click.
      if (gesture.kind === 'drag' && onMap) this.onTap({ x, y }, isTouch);
    }
  }

  private wheel(event: WheelEvent) {
    event.preventDefault();
    const lines = event.deltaMode === 1 ? 18 : 1;
    const amount = Math.max(-120, Math.min(120, event.deltaY * lines)) * (event.ctrlKey ? 0.011 : 0.0024);
    this.ui.renderer.zoomAt(Math.exp(amount), event.clientX, event.clientY);
  }

  /** Runs before each frame. Returns true while a hand is on the map. */
  step(seconds: number): boolean {
    if (this.fling) return this.glide(seconds);
    const { gesture } = this;
    if (!gesture || !this.pointers.size) return false;
    if (gesture.kind === 'two-fingers') this.stepTwoFingers(gesture, seconds);
    else if (gesture.moved) this.stepOneFinger(gesture, seconds);
    return true;
  }

  private glide(seconds: number) {
    const { x, y, velocity } = this.fling!;
    this.ui.renderer.grip({ x, y }, { x: x + velocity.x * seconds, y: y + velocity.y * seconds });
    const slowed = Math.exp(-seconds * FLING.drag);
    velocity.x *= slowed;
    velocity.y *= slowed;
    if (Math.hypot(velocity.x, velocity.y) < FLING.until) this.fling = null;
    return true;
  }

  private stepOneFinger(gesture: Gesture, seconds: number) {
    const { renderer, guide, actions, maps } = this.ui;
    const [pointer] = this.pointers.values();
    const at = { x: pointer.x, y: pointer.y };
    const dx = at.x - gesture.last.x;
    const dy = at.y - gesture.last.y;
    if (gesture.kind === 'turn') {
      const centre = { x: innerWidth / 2, y: innerHeight / 2 };
      if (dy && guide.settings.mode === '2d' && maps.isDrawn) actions.setMode('3d', true);
      renderer.grip(centre, centre, 1, -dx * 0.005);
      if (maps.isDrawn) renderer.tilt(-dy * 0.004);
    } else if (gesture.kind === 'tap-zoom')
      renderer.grip(gesture.from[0], gesture.from[0], Math.exp(-dy * 0.009));
    else if (performance.now() - this.liftedAt > SETTLE) {
      renderer.grip(gesture.last, at);
      const k = 1 - Math.exp(-seconds * 18);
      const time = Math.max(seconds, 0.004);
      gesture.velocity.x += (dx / time - gesture.velocity.x) * k;
      gesture.velocity.y += (dy / time - gesture.velocity.y) * k;
    }
    gesture.last = at;
  }

  private stepTwoFingers(gesture: Gesture, seconds: number) {
    if (this.pointers.size < 2) return;
    const { renderer, guide, maps } = this.ui;
    const [first, second] = this.pointers.values();
    const raw = pairOf(first, second);
    const last = gesture.lastPair!;
    if (!gesture.mode) {
      gesture.mode = this.recognise(gesture, raw);
      if (!gesture.mode) return;
      gesture.moved = true;
      gesture.lastPair = raw;
      return;
    }
    // Take the shake out of two-finger readings.
    const k = 1 - Math.exp(-seconds * 42);
    const ease = (from: ScreenPoint, to: ScreenPoint) => ({
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k,
    });
    const pair = pairOf(ease(last.a, raw.a), ease(last.b, raw.b));
    if (gesture.mode === 'tilt') renderer.tilt(-(pair.middle.y - last.middle.y) * 0.0058);
    else {
      let turn = angleBetween(pair.angle, last.angle);
      let zoom = last.apart / pair.apart;
      gesture.twist += turn;
      if (Math.abs(gesture.twist) > TWIST_START) gesture.turning = true;
      // On tilted ground, angles on the glass mislead, so measure on the ground instead.
      const ground =
        guide.settings.mode === '3d' && maps.isDrawn ? renderer.spread(last.a, last.b, pair.a, pair.b) : null;
      if (ground) {
        turn += (ground.turn - turn) * ground.weight;
        zoom *= Math.pow(ground.zoom / zoom, ground.weight);
      }
      renderer.grip(last.middle, pair.middle, zoom, gesture.turning ? turn : 0);
    }
    gesture.lastPair = pair;
  }

  private recognise(gesture: Gesture, raw: Pair): Gesture['mode'] {
    const { guide, maps } = this.ui;
    const [from0, from1] = gesture.from;
    const a = { x: raw.a.x - from0.x, y: raw.a.y - from0.y };
    const b = { x: raw.b.x - from1.x, y: raw.b.y - from1.y };
    const far = Math.max(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y));
    if (far < 6) return null;
    const opened = Math.abs(Math.hypot(from0.x - from1.x, from0.y - from1.y) - raw.apart);
    const canTilt = guide.settings.mode === '3d' && maps.isDrawn;
    const sideBySide = Math.abs(from0.y - from1.y) < Math.abs(from0.x - from1.x) * 1.2;
    const together =
      a.y * b.y > 0 &&
      Math.min(Math.abs(a.y), Math.abs(b.y)) > 4 &&
      Math.abs(a.x) + Math.abs(b.x) < (Math.abs(a.y) + Math.abs(b.y)) * 0.6 &&
      opened < 7;
    if (canTilt && sideBySide && together) return 'tilt';
    return far > 11 || opened > 6 || !canTilt ? 'free' : null;
  }
}
