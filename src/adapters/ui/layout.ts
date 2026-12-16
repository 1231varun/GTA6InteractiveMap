import type { MapRenderer } from '../../application/ports';
import { $ } from './dom';

const PHONE = 900;

/** Keeps the map centred in the space the panel and card leave free. */
export class Layout {
  private readonly panel = $('#panel');
  private readonly card = $('#card');
  private readonly fold = $<HTMLButtonElement>('#fold');

  /** Width and height of the map that nothing covers. */
  free: [number, number] = [innerWidth, innerHeight];

  constructor(private readonly renderer: MapRenderer) {
    this.fold.addEventListener('click', () => this.toggle());
    addEventListener('resize', () => this.update());
  }

  get isPhone() {
    return innerWidth <= PHONE;
  }
  get isFolded() {
    return this.panel.classList.contains('folded');
  }
  toggle(folded = !this.isFolded) {
    this.panel.classList.toggle('folded', folded);
    this.fold.textContent = folded ? '›' : '‹';
    this.fold.title = folded ? 'Show the panel' : 'Hide the panel';
    this.fold.setAttribute('aria-expanded', String(!folded));
    this.update();
  }
  /** On a phone the panel covers the map, so get it out of the way. */
  makeRoom() {
    if (this.isPhone && !this.isFolded) this.toggle(true);
  }
  update() {
    const folded = this.isFolded;
    const hasCard = !this.card.hidden;
    document.body.classList.toggle('wide', folded);
    const insets = this.isPhone
      ? { l: 0, r: 0, t: 64, b: hasCard ? innerHeight * 0.56 : folded ? 96 : innerHeight * 0.62 }
      : { l: folded ? 0 : 344, r: hasCard ? 370 : 0, t: 10, b: 66 };
    this.free = [innerWidth - insets.l - insets.r, innerHeight - insets.t - insets.b];
    this.renderer.setInsets(insets);
  }
}
