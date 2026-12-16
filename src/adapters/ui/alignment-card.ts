import { GOOD_POINTS, MIN_POINTS, type Landmark } from '../../domain/alignment';
import type { Vec2 } from '../../domain/geometry';
import { closeButton } from './card-shell';
import type { Ui } from './context';
import { $, esc, onClick } from './dom';
import type { Overlay } from './overlay';

const POOR_FIT = 0.012;

/** Walks the user through clicking landmarks on their own map image. */
export class AlignmentCard {
  private target: Landmark | null = null;
  private skipped = new Set<string>();
  private open = false;

  constructor(
    private readonly ui: Ui,
    private readonly overlay: Overlay,
  ) {}

  get isOpen() {
    return this.open;
  }
  start() {
    this.open = true;
    this.skipped.clear();
    this.ui.selected = null;
    $('#gl').classList.add('place');
    this.next();
    this.overlay.regroup();
  }
  stop(quietly = false) {
    if (!this.open) return;
    this.open = false;
    this.overlay.setMarks([]);
    $('#gl').classList.remove('place');
    this.ui.card.hide();
    if (quietly) return;
    if (this.ui.maps.image?.alignment) this.ui.renderer.home();
    else this.ui.toast.notify('Not lined up yet. Open Map and choose Line up to carry on');
    this.overlay.regroup();
  }
  tap(at: Vec2) {
    const { toast, maps, renderer } = this.ui;
    if (!this.target) toast.notify('Pick a landmark from the list first');
    else if (!maps.setPoint(this.target, at)) toast.notify('Tap on the image itself');
    else {
      if (!maps.image!.alignment) renderer.home();
      this.next();
    }
  }

  private get points() {
    return this.ui.maps.image!.image.pts;
  }
  private next() {
    const { maps, renderer } = this.ui;
    const done = new Set(this.points.map((p) => p.n));
    this.target = maps.landmarks.find((l) => !done.has(l.name) && !this.skipped.has(l.name)) ?? null;
    // Once there's a rough fit, jump to where the next landmark should be.
    const expected = this.target && maps.expect(this.target);
    if (expected) renderer.fly({ x: expected[0], z: expected[1], d: 190 });
    this.draw();
  }
  private quality() {
    const fit = this.ui.maps.image!.alignment;
    const n = this.points.length;
    if (!fit)
      return `<p class="note">${MIN_POINTS - n} more ${MIN_POINTS - n === 1 ? 'point' : 'points'} before pins can appear.</p>`;
    const percent = (fit.error * 100).toFixed(1);
    if (fit.error > POOR_FIT)
      return `<div class="box clash"><strong>Something is off</strong>Points miss by about ${percent}% of the map. Check ${esc(fit.worst)} first.</div>`;
    const advice = n < GOOD_POINTS ? ` ${GOOD_POINTS} or more points, spread out, work better.` : '';
    return `<div class="box"><strong>${advice ? 'Working' : 'Good'} line-up</strong>Points match to within ${percent}% of the map.${advice}</div>`;
  }
  private draw() {
    const { maps, card, renderer, actions } = this.ui;
    const { image, alignment } = maps.image!;
    const { target, points } = this;
    const done = new Set(points.map((p) => p.n));
    const options = maps.landmarks.map(
      ({ name }) =>
        `<option ${name === target?.name ? 'selected' : ''} value="${esc(name)}">${esc(name)}${done.has(name) ? ' (set)' : ''}</option>`,
    );
    const list = points.map(
      (p) =>
        `<div class="pt"><button class="item" data-see="${esc(p.n)}">${esc(p.n)}</button><button class="icon" data-drop="${esc(p.n)}" aria-label="Remove ${esc(p.n)}">×</button></div>`,
    );
    card.show(
      `<div class="top"><span>Line up your map<br>${points.length} ${points.length === 1 ? 'point' : 'points'} set</span>${closeButton}</div>
      ${target ? `<h2>Tap ${esc(target.name)}</h2><p>${esc(target.hint)} Zoom in and tap its exact middle on your image.</p>` : '<h2>No landmarks left</h2><p>Finish here, or pick one below to set it again.</p>'}
      <div class="act">${target ? '<button data-a="skip">I can\'t find it</button>' : ''}${alignment ? `<button class="${points.length >= GOOD_POINTS ? 'main' : ''}" data-a="done">Show my pins</button>` : ''}</div>
      <h3>Pick a landmark</h3><select data-a="pick" aria-label="Pick a landmark">${target ? '' : '<option value="">Choose one</option>'}${options.join('')}</select>
      ${this.quality()}
      ${list.length ? `<h3>Points so far</h3>${list.join('')}` : ''}
      <h3>This image</h3><input type="text" data-a="name" value="${esc(image.name)}" maxlength="40" aria-label="Map name"><div class="act"><button data-a="remove">Remove this image</button></div>`,
      {
        close: () => actions.closeCard(),
        done: () => actions.closeCard(),
        skip: () => {
          this.skipped.add(target!.name);
          this.next();
        },
        remove: () => {
          this.stop(true);
          void maps.removeImage();
        },
      },
    );
    card.field<HTMLSelectElement>('pick').addEventListener('change', (e) => {
      this.target = maps.landmarks.find((l) => l.name === (e.target as HTMLSelectElement).value) ?? null;
      this.draw();
    });
    card
      .field<HTMLInputElement>('name')
      .addEventListener('change', (e) => maps.rename((e.target as HTMLInputElement).value));
    onClick(card.element, '[data-see]', ({ dataset }) => {
      const [x, z] = maps.sceneOf(points.find((p) => p.n === dataset.see)!);
      renderer.fly({ x, z, d: 120 });
    });
    onClick(card.element, '[data-drop]', ({ dataset }) => {
      maps.removePoint(dataset.drop!);
      this.next();
    });
    this.overlay.setMarks(points.map((p) => ({ name: p.n, at: maps.sceneOf(p) })));
  }
}
