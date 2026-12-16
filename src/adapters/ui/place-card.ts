import { PLACES } from '../../data/places';
import type { Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import { closeButton } from './card-shell';
import type { Ui } from './context';
import { esc } from './dom';
import { guideButton, guideForPlace } from './guide-links';
import { bindRows, pinRow } from './pin-row';

const MOST_ROWS = 80;
const KINDS = ['', 'Region', 'Town or landmark', 'District or island'];

const rows = (ui: Ui, pins: Pin[]) =>
  pins.slice(0, MOST_ROWS).map((p) => pinRow(ui, p)).join('') +
  (pins.length > MOST_ROWS ? `<p class="note">Showing the first ${MOST_ROWS}. Use filters to narrow this down.</p>` : ''); // prettier-ignore

export function showPlaceCard(ui: Ui, key: string) {
  const place = (PLACES as Places)[key];
  const pins = ui.guide.pins.filter((p) => p.place === key && ui.guide.isShown(p));
  const rough = place.loose
    ? '<div class="box"><strong>Rough position</strong>Guides don\'t agree on, or don\'t give, an exact location for this place.</div>'
    : '';
  const list = pins.length
    ? `<h3>${pins.length} ${pins.length === 1 ? 'pin' : 'pins'} here</h3>${rows(ui, pins)}`
    : '';
  ui.card.show(
    `<div class="top"><span>${place.water ? 'Water' : KINDS[place.tier]}</span>${closeButton}</div><h2>${esc(place.name)}</h2><p>${esc(place.info)}</p>${guideButton(guideForPlace(key))}${rough}${list}`,
    { close: () => ui.actions.closeCard() },
  );
  bindRows(ui, ui.card.element);
}

/** Several pins on the same spot. */
export function showGroupCard(ui: Ui, pins: Pin[]) {
  ui.card.show(
    `<div class="top"><span>Same spot</span>${closeButton}</div><h2>${pins.length} pins here</h2>${rows(ui, pins)}`,
    {
      close: () => ui.actions.closeCard(),
    },
  );
  bindRows(ui, ui.card.element);
}
