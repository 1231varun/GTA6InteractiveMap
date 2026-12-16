import { CATEGORIES, SOURCES } from '../../data/catalogue';
import { INTERIORS, type InteriorKind } from '../../domain/interiors';
import { IMPORT_SOURCE, type Pin } from '../../domain/pins';
import { closeButton } from './card-shell';
import type { Ui } from './context';
import { $, each, esc, onClick } from './dom';
import { guideButton, guideFor } from './guide-links';
import { badge } from './icons';
import { bindRows, pinRow, titleOf } from './pin-row';

const box = (title: string, text: string, kind = '') =>
  `<div class="box ${kind}"><strong>${title}</strong>${esc(text)}</div>`;

function photos({ photos: list }: Pin) {
  if (!list?.length) return '';
  const buttons = list
    .map((p, i) => `<button data-photo="${i}" aria-pressed="${i === 0}">${esc(p.label)}</button>`)
    .join('');
  return `<div class="photos"><div class="seg" role="group" aria-label="Photo">${buttons}</div><img src="${esc(list[0].url)}" alt="${esc(list[0].label)}"></div>`;
}

function sources(pin: Pin) {
  const keys = [
    ...pin.sources,
    ...(pin.game && !pin.approximate && !pin.imported && pin.cat !== 'mine' && !pin.photos
      ? [IMPORT_SOURCE]
      : []),
  ];
  if (!keys.length) return '';
  const count = pin.sources.length;
  const trust = pin.imported
    ? ''
    : `<span>${count > 1 ? `${count} guides list this` : 'Only one guide lists this'}</span>`;
  const links = keys.map(
    (k) => `<a href="${SOURCES[k][1]}" target="_blank" rel="noreferrer">${esc(SOURCES[k][0])}</a>`,
  );
  return `<h3>Sources</h3><div class="src">${trust}${links.join('')}</div>`;
}

function body(ui: Ui, pin: Pin) {
  const { guide } = ui;
  const [x, y] = guide.positionOf(pin);
  const near = guide.pins
    .filter((q) => q !== pin && guide.isShown(q) && !guide.isMasked(q))
    .map((q) => ({ q, far: Math.hypot(guide.positionOf(q)[0] - x, guide.positionOf(q)[1] - y) }))
    .sort((a, b) => a.far - b.far)
    .slice(0, 3);
  const found = guide.isFound(pin);
  const isOwn = pin.cat === 'mine';
  return [
    pin.description && `<p>${esc(pin.description)}</p>`,
    guideButton(guideFor(pin)),
    pin.interior &&
      `<p class="in" style="--c:${INTERIORS[pin.interior as InteriorKind].color}">You can go inside</p>`,
    photos(pin),
    pin.imported &&
      !pin.steps.length &&
      '<p class="note" style="margin-top:8px">Position only. There are no written steps for this one yet.</p>',
    pin.steps.length &&
      `<h3>How to get it</h3><ol>${pin.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`,
    pin.need && box('Before you go', pin.need),
    pin.code && '<div class="box code"><strong>Code</strong><button data-a="code">Show code</button></div>',
    pin.clash && box('Guides disagree', pin.clash, 'clash'),
    guide.isRough(pin) &&
      box('Rough position', 'Only the area is known. Once you find it, move the pin to the right spot.'),
    `<div class="act">
      <button class="main" data-a="found" aria-pressed="${found}">${found ? 'Found. Undo' : 'Mark as found'}</button>
      <button data-a="move">Move pin</button>
      ${guide.isMoved(pin) ? '<button data-a="reset">Reset position</button>' : ''}
      ${isOwn ? '<button data-a="delete">Delete pin</button>' : ''}
    </div>
    <h3>My notes</h3><textarea data-a="note" aria-label="My notes" placeholder="Anything worth remembering">${esc(guide.noteFor(pin))}</textarea>`,
    near.length && `<h3>Close by</h3>${near.map(({ q }) => pinRow(ui, q, false)).join('')}`,
    !isOwn && sources(pin),
  ]
    .filter(Boolean)
    .join('');
}

export function showPinCard(ui: Ui, pin: Pin, keepScroll = false) {
  const { guide, card, actions } = ui;
  const masked = guide.isMasked(pin);
  const again = () => showPinCard(ui, pin, true);
  const heading =
    pin.cat === 'mine'
      ? `<h3>Name</h3><input type="text" data-a="name" value="${esc(pin.name)}" maxlength="80">`
      : `<h2>${esc(titleOf(ui, pin))}</h2>`;
  const reveal =
    '<p>This entry gives away part of the story.</p><div class="act"><button class="main" data-a="reveal">Show story spoilers</button></div>';
  card.show(
    `<div class="top">${badge(pin.cat)}<span>${CATEGORIES[pin.cat].one}<br>${esc(guide.placeName(pin))}${pin.chapter ? `, from Chapter ${pin.chapter}` : ''}</span>${closeButton}</div>
     ${heading}${masked ? reveal : body(ui, pin)}`,
    {
      close: () => actions.closeCard(),
      reveal: () => {
        guide.set({ story: true });
        again();
      },
      code: (element) => (element.outerHTML = `<output>${esc(pin.code)}</output>`),
      found: () => {
        guide.toggleFound(pin);
        again();
      },
      move: () =>
        actions.askForSpot('Tap the correct spot on the map', (at) => {
          guide.move(pin, at);
          actions.openPin(pin, false);
          ui.toast.notify('Pin moved');
        }),
      reset: () => {
        guide.resetPosition(pin);
        actions.openPin(pin);
      },
      delete: () => {
        guide.deletePin(pin);
        actions.closeCard();
      },
    },
    keepScroll,
  );
  if (masked) return;
  card
    .field<HTMLTextAreaElement>('note')
    .addEventListener('input', (e) => guide.setNote(pin, (e.target as HTMLTextAreaElement).value));
  if (pin.cat === 'mine')
    card
      .field<HTMLInputElement>('name')
      .addEventListener('input', (e) => guide.renamePin(pin, (e.target as HTMLInputElement).value));
  onClick(card.element, '[data-photo]', (button) => {
    const photo = pin.photos![Number(button.dataset.photo)];
    Object.assign($<HTMLImageElement>('.photos img', card.element), { src: photo.url, alt: photo.label });
    each(card.element, '[data-photo]', (b) => b.setAttribute('aria-pressed', String(b === button)));
  });
  bindRows(ui, card.element);
}
