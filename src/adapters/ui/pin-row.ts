import { CATEGORIES } from '../../data/catalogue';
import { whenOf } from '../../domain/chapters';
import type { Pin } from '../../domain/pins';
import type { Ui } from './context';
import { esc, onClick } from './dom';
import { pinBadge } from './icons';

/** The exact kind of a pin, such as "Barber". */
export const kindOf = (pin: Pin) => pin.label ?? CATEGORIES[pin.cat].one;

export const titleOf = ({ guide }: Ui, pin: Pin) =>
  guide.isMasked(pin) ? `Story spoiler: ${CATEGORIES[pin.cat].one.toLowerCase()}` : pin.name;

export function pinRow(ui: Ui, pin: Pin, showPlace = true) {
  const found = ui.guide.isFound(pin);
  const detail = [
    kindOf(pin),
    showPlace && ui.guide.placeName(pin),
    pin.closes && whenOf(pin),
    showPlace && found && 'found',
  ]
    .filter(Boolean)
    .join(', ');
  return `<button class="item${found ? ' found' : ''}" data-go="${esc(pin.id)}">${pinBadge(pin)}<span>${esc(titleOf(ui, pin))}<small>${esc(detail)}</small></span></button>`;
}

/** Makes every row open its pin. */
export function bindRows(ui: Ui, root: ParentNode) {
  onClick(root, '[data-go]', (element) => {
    const pin = ui.guide.find(element.dataset.go!);
    ui.layout.makeRoom();
    if (pin) ui.actions.openPin(pin);
  });
}
