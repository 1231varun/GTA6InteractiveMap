import type { Stop } from '../../domain/trail';
import { $, each, esc } from './dom';
import type { Steps } from './steps';

const ARROWS = { back: 'M14.500 5.500 8 12l6.500 6.500', on: 'M9.500 5.500 16 12l-6.500 6.500' };
const arrow = (way: keyof typeof ARROWS) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROWS[way]}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** A guide is named as one, because a pin or a page's locations can have the same name. */
const nameOf = ({ kind, title }: Stop) =>
  kind === 'guide' && !/guide/i.test(title)
    ? `Guide: ${title}`
    : kind === 'show'
      ? `${title} on the map`
      : title;

/** The back and forward buttons, on the map and above an open guide. */
export class TrailBar {
  private readonly onMap = $('#trail');

  constructor(private readonly steps: Steps) {
    for (const [way, by] of [
      ['back', -1],
      ['on', 1],
    ] as const)
      // prettier-ignore
      each(document, `[data-step="${way}"]`, (button) => {
        button.innerHTML = `${arrow(way)}<span></span>`;
        button.addEventListener('click', () => steps.go(by));
      });
  }

  refresh() {
    const { before, after } = this.steps;
    // Closing a card already leads to the bare map, so that needs no button of its own.
    const back = before && before.kind !== 'map' ? before : undefined;
    const on = after && (back || after.kind === 'guide') ? after : undefined;
    this.onMap.hidden = !back && !on;
    this.fill(this.onMap, 'back', back);
    this.fill(this.onMap, 'on', on, !back);
    this.fill($('#reader header'), 'back', before);
    this.fill($('#reader header'), 'on', after);
  }
  private fill(root: ParentNode, way: 'back' | 'on', stop: Stop | undefined, isNamed = way === 'back') {
    const button = $(`[data-step="${way}"]`, root);
    button.hidden = !stop;
    if (!stop) return;
    const label = `${way === 'back' ? 'Back' : 'Forward'} to ${nameOf(stop)}`;
    button.title = label;
    button.setAttribute('aria-label', label);
    $('span', button).innerHTML = isNamed ? esc(nameOf(stop)) : '';
  }
}
