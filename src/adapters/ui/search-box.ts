import { CATEGORIES } from '../../data/catalogue';
import { PLACES } from '../../data/places';
import type { Places } from '../../domain/places';
import type { Ui } from './context';
import { $, esc } from './dom';
import { badge, placeBadge } from './icons';

/** Finds places and pins as you type. */
export class SearchBox {
  private readonly input = $<HTMLInputElement>('#q');
  private readonly list = $('#results');
  private hits: ReturnType<Ui['guide']['search']> = [];
  private cursor = 0;

  constructor(private readonly ui: Ui) {
    const { input, list } = this;
    input.addEventListener('input', () => this.run());
    input.addEventListener('focus', () => this.run());
    input.addEventListener('blur', () => (list.hidden = true));
    input.addEventListener('keydown', (e) => this.key(e));
    list.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
      if (row) this.pick(Number(row.dataset.i));
    });
  }

  private run() {
    const query = this.input.value;
    this.list.hidden = !query.trim();
    if (this.list.hidden) return;
    this.hits = this.ui.guide.search(query);
    this.cursor = 0;
    const rows = this.hits.map((hit, i) => {
      const isPlace = 'place' in hit;
      const name = isPlace ? (PLACES as Places)[hit.place].name : hit.pin.name;
      const detail = isPlace
        ? 'Place'
        : `${CATEGORIES[hit.pin.cat].one}, ${this.ui.guide.placeName(hit.pin)}`;
      return `<li data-i="${i}" aria-selected="${i === 0}">${isPlace ? placeBadge : badge(hit.pin.cat)}<span>${esc(name)}<small>${esc(detail)}</small></span></li>`;
    });
    this.list.innerHTML =
      rows.join('') || '<li class="none">No match. Try a shorter word or a town name.</li>';
  }
  private key(event: KeyboardEvent) {
    if (event.key === 'Enter') this.pick(this.cursor);
    if (event.key === 'Escape') {
      this.input.value = '';
      this.input.blur();
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !this.hits.length) return;
    event.preventDefault();
    this.cursor = (this.cursor + step + this.hits.length) % this.hits.length;
    [...this.list.children].forEach((row, i) => {
      row.setAttribute('aria-selected', String(i === this.cursor));
      if (i === this.cursor) row.scrollIntoView({ block: 'nearest' });
    });
  }
  private pick(index: number) {
    const hit = this.hits[index];
    if (!hit) return;
    this.input.blur();
    this.ui.layout.makeRoom();
    if ('place' in hit) this.ui.actions.openPlace(hit.place);
    else this.ui.actions.openPin(hit.pin);
  }
}
