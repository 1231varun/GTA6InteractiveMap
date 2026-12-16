import type { TimeOfDay, ViewMode } from '../../application/ports';
import type { Ui } from './context';
import { $, each, onClick } from './dom';

const press = (selector: string, matches: (element: HTMLElement) => boolean) =>
  each(document, selector, (b) => b.setAttribute('aria-pressed', String(matches(b))));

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
    const credit = $('#credit');
    credit.hidden = !maps.credit;
    credit.textContent = maps.credit;
    // Daylight only shows on a flat tile map once there are buildings to light.
    $('#times').hidden = !maps.isDrawn && !(maps.canTilt && settings.mode === '3d');
  }
  update() {
    this.needle.style.transform = `rotate(${this.ui.renderer.view.yaw}rad)`;
  }

  /** Tap to face north, or drag sideways to turn the map with one finger. */
  private bindCompass() {
    const { renderer } = this.ui;
    const compass = $('#compass');
    let spin: { x: number; far: number } | null = null;
    compass.addEventListener('pointerdown', (e) => {
      compass.setPointerCapture(e.pointerId);
      renderer.halt();
      spin = { x: e.clientX, far: 0 };
    });
    compass.addEventListener('pointermove', (e) => {
      if (!spin) return;
      const moved = e.clientX - spin.x;
      spin = { x: e.clientX, far: spin.far + Math.abs(moved) };
      const centre = { x: innerWidth / 2, y: innerHeight / 2 };
      if (spin.far > 5) renderer.grip(centre, centre, 1, moved * 0.012);
    });
    compass.addEventListener('pointercancel', () => (spin = null));
    compass.addEventListener('click', () => {
      if (!spin || spin.far <= 5) renderer.fly({ yaw: 0 });
      spin = null;
    });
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
