import { CATEGORIES } from '../../data/catalogue';
import type { Pin } from '../../domain/pins';
import type { Ui } from './context';
import { esc, onClick } from './dom';
import { badge } from './icons';

export const titleOf = ({ guide }: Ui, pin: Pin) =>
  guide.isMasked(pin) ? `Story spoiler: ${CATEGORIES[pin.cat].one.toLowerCase()}` : pin.name;

export function pinRow(ui: Ui, pin: Pin, showPlace = true) {
  const found = ui.guide.isFound(pin);
  const detail = [
    CATEGORIES[pin.cat].one,
    showPlace && ui.guide.placeName(pin),
    showPlace && found && 'found',
  ]
    .filter(Boolean)
    .join(', ');
  return `<button class="item${found ? ' found' : ''}" data-go="${esc(pin.id)}">${badge(pin.cat)}<span>${esc(titleOf(ui, pin))}<small>${esc(detail)}</small></span></button>`;
}

/** Makes every row open its pin. */
export function bindRows(ui: Ui, root: ParentNode) {
  onClick(root, '[data-go]', (element) => {
    const pin = ui.guide.find(element.dataset.go!);
    ui.layout.makeRoom();
    if (pin) ui.actions.openPin(pin);
  });
}
