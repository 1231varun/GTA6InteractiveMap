import type { TimeOfDay, ViewMode } from '../../application/ports';
import type { Ui } from './context';
import { $, each, onClick } from './dom';

const press = (selector: string, matches: (element: HTMLElement) => boolean) =>
  each(document, selector, (b) => b.setAttribute('aria-pressed', String(matches(b))));

/** How far the compass is dragged, in pixels, before it turns the map. */
const TURN_START = 8;

/** The buttons around the map, the compass and the keyboard. */
export class Controls {
  private readonly needle = $('#compass').querySelector('svg')!;

  constructor(private readonly ui: Ui) {
    const { renderer, actions, guide } = ui;
    onClick(document, '[data-mode]', ({ dataset }) => actions.setMode(dataset.mode as ViewMode));
    onClick(document, '[data-time]', ({ dataset }) => actions.setTime(dataset.time as TimeOfDay));
    onClick(document, '#only button', () => guide.showEverything());
    onClick(document, '#insidebtn', () => actions.setInside(!guide.settings.inside));
    onClick(document, '#zin', () => renderer.zoomAt(0.6));
    onClick(document, '#zout', () => renderer.zoomAt(1.65));
    onClick(document, '#homeview', () => renderer.home());
    this.bindCompass();
    this.bindKeys();
    this.refresh();
  }

  refresh() {
    const { maps, guide } = this.ui;
    const { settings } = guide;
    press('[data-mode]', (b) => b.dataset.mode === settings.mode);
    press('[data-time]', (b) => b.dataset.time === settings.time);
    press('#insidebtn', () => settings.inside);
    const only = $('#only');
    only.hidden = !guide.showingOnly;
    $('span', only).textContent = `Showing only: ${guide.showingOnly}`;
    // An image of your own has no daylight to change.
    $('#times').hidden = !maps.isDrawn;
  }
  update() {
    this.needle.style.transform = `rotate(${this.ui.renderer.view.yaw}rad)`;
  }

  /** Tap to face north, or drag sideways to turn the map with one finger. */
  private bindCompass() {
    const { renderer } = this.ui;
    const compass = $('#compass');
    let spin: { id: number; x: number; turning: boolean } | null = null;
    let wasTap = true;
    const stop = () => (spin = null);
    compass.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      compass.setPointerCapture(e.pointerId);
      renderer.halt();
      wasTap = true;
      spin = { id: e.pointerId, x: e.clientX, turning: false };
    });
    compass.addEventListener('pointermove', (e) => {
      if (spin?.id !== e.pointerId) return;
      if (!e.buttons && e.pointerType === 'mouse') return stop();
      const moved = e.clientX - spin.x;
      // A resting thumb shakes a little, and that shouldn't turn anything.
      if (!spin.turning && Math.abs(moved) < TURN_START) return;
      if (spin.turning) {
        const centre = { x: innerWidth / 2, y: innerHeight / 2 };
        renderer.grip(centre, centre, 1, moved * 0.012);
      }
      wasTap = false;
      spin = { id: e.pointerId, x: e.clientX, turning: true };
    });
    for (const type of ['pointerup', 'pointercancel', 'blur', 'pagehide']) addEventListener(type, stop);
    // Another finger means the map is being moved, and the one on the compass is only resting there.
    const giveWay = (e: PointerEvent) => {
      if (!spin || e.pointerId === spin.id) return;
      wasTap = false;
      stop();
    };
    addEventListener('pointerdown', giveWay, true);
    // Without a finger or a mouse, a click comes from the keyboard.
    compass.addEventListener('click', (e) => (wasTap || !e.detail) && renderer.fly({ yaw: 0 }));
  }

  private bindKeys() {
    const { renderer, actions, maps } = this.ui;
    const nudge = (dx: number, dz: number) => {
      const { x, z, d, yaw } = renderer.goal;
      const step = d * 0.09;
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      renderer.fly({ x: x + (dx * c + dz * s) * step, z: z + (dz * c - dx * s) * step });
    };
    const keys: Record<string, () => void> = {
      ArrowLeft: () => nudge(-1, 0),
      ArrowRight: () => nudge(1, 0),
      ArrowUp: () => nudge(0, -1),
      ArrowDown: () => nudge(0, 1),
      '+': () => renderer.zoomAt(0.7),
      '=': () => renderer.zoomAt(0.7),
      '-': () => renderer.zoomAt(1.4),
      '/': () => $('#q').focus(),
      '2': () => actions.setMode('2d'),
      '3': () => actions.setMode('3d'),
      '0': () => renderer.home(),
      m: () => void maps.next(),
    };
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') return actions.closeCard();
      const typing = e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
      const act = keys[e.key];
      if (typing || e.metaKey || e.ctrlKey || !act) return;
      e.preventDefault();
      act();
    });
  }
}
