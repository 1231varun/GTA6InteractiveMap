import { CATEGORIES } from '../../data/catalogue';
import { canWait } from '../../data/chapters';
import { kindGuide, type KindGuide } from '../../data/details';
import { lookUps, sourceLinks } from '../../data/sites';
import { closingNote, whenOf, type Task } from '../../domain/chapters';
import { INTERIORS, type InteriorKind } from '../../domain/interiors';
import { GOOD_NAMES, agreement, holds, inDollars, sighting } from '../../domain/loot';
import { IMPORT_SOURCE, type Pin, type Video } from '../../domain/pins';
import { closeButton } from './card-shell';
import type { Ui } from './context';
import { $, each, esc, onClick } from './dom';
import { guideButton, guideFor } from './guide-links';
import { pinBadge, hourglassIcon, playIcon, tickIcon } from './icons';
import { pips } from './loot-tab';
import { bindRows, kindOf, pinRow, titleOf } from './pin-row';

const MOST_VIDEOS = 3;
/** Somewhere to go, rather than something to take. */
const isPlace = ({ cat }: Pin) =>
  ['places', 'town'].includes(CATEGORIES[cat].g) ||
  ['fun', 'race', 'game', 'event', 'jump', 'flight'].includes(cat);
const box = (title: string, text: string, kind = '') =>
  `<div class="box ${kind}"><strong>${title}</strong>${esc(text)}</div>`;
const steps = (title: string, list: readonly string[]) =>
  list.length ? `<h3>${title}</h3><ol>${list.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : '';
const tips = (list: readonly string[] = []) =>
  list.length ? `<h3>Tips</h3><ul class="tips">${list.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
const outside = (url: string, text: string) =>
  `<a href="${esc(url)}" target="_blank" rel="noreferrer">${text}</a>`;

/** The same as the button below the steps, without scrolling down to it. */
const foundTick = (found: boolean) =>
  `<button class="icon tick" data-a="found" aria-pressed="${found}" aria-label="${found ? 'Found' : 'Mark as found'}" title="${found ? 'Found. Click to undo' : 'Mark as found'}">${tickIcon}</button>`;

/** A pin that closes with a chapter says so before anything else. */
function deadline(ui: Ui, pin: Pin) {
  if (!pin.closes) return '';
  const state = { gone: 'This has closed in your chapter.', closing: 'Do it before your chapter ends.', ahead: '', open: '' }[ui.guide.timing(pin)]; // prettier-ignore
  return `<div class="box when"><strong>${hourglassIcon}${esc(whenOf(pin))}</strong>${esc([closingNote(pin), state].filter(Boolean).join(' '))}</div>`;
}
/** Things to do at this pin before a chapter ends, each with its own tick. */
function tasksHere(ui: Ui, pin: Pin) {
  const { guide } = ui;
  const row = (t: Task) =>
    `<div class="todo"><button class="icon tick" data-done="${esc(t.id)}" aria-pressed="${guide.isDone(t.id)}" aria-label="${esc(t.name)}: ${guide.isDone(t.id) ? 'done' : 'mark as done'}">${tickIcon}</button><div><strong>${esc(t.name)}</strong><small>${esc(whenOf(t))}. ${esc(closingNote(t))}</small><p>${esc(t.what)}</p>${t.steps.length ? `<ol>${t.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}</div></div>`;
  const list = guide
    .tasksAt(pin)
    .filter((t) => (!t.story || guide.settings.story) && guide.timing(t) !== 'gone');
  return list.length ? `<h3>${hourglassIcon}To do here in time</h3>${list.map(row).join('')}` : '';
}

/** What the place pays, line by line, each with the sites that say so. */
function lootBox(pin: Pin) {
  const { loot } = pin;
  if (!holds(loot, 'any')) return '';
  const line = (name: string, figure: string, dots: number, said: string) =>
    `<div class="lootline"><span>${esc(name)}</span><b>${esc(figure)}</b>${pips(dots)}<small>${esc(said)}</small></div>`;
  const named = (sites: readonly string[], say = agreement) =>
    sites.length ? `${say(sites.length)}: ${sites.join(', ')}.` : `${say(0)}.`;
  const whole = loot.worth ? line(loot.typical ? 'Each one' : 'Whole take', inDollars(loot.worth), loot.sites.length, named(loot.sites)) : ''; // prettier-ignore
  // The dots go with the figure where there is one, and otherwise with whether it's there at all.
  const hauls = loot.hauls.map((h) =>
    h.worth
      ? line(GOOD_NAMES[h.good].name, [h.amount, inDollars(h.worth)].filter(Boolean).join(', '), h.priced.length, `${named(h.priced)}${h.sites.length > h.priced.length ? ` ${sighting(h.sites.length)}.` : ''}`) // prettier-ignore
      : line(GOOD_NAMES[h.good].name, h.amount ?? 'no figure', h.sites.length, named(h.sites, sighting)),
  );
  const notes = [
    loot.typical && `Guides say this of every ${kindOf(pin).toLowerCase()}. Nobody checked this one by itself.`,
    loot.odd && `Not counted, because it doesn't fit the others: ${loot.odd}`,
  ].filter(Boolean); // prettier-ignore
  return `<div class="box loot"><strong>Loot</strong>${whole}${hauls.join('')}${notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>`;
}

function photos({ photos: list }: Pin) {
  if (!list?.length) return '';
  const buttons = list
    .map((p, i) => `<button data-photo="${i}" aria-pressed="${i === 0}">${esc(p.label)}</button>`)
    .join('');
  return `<div class="photos"><div class="seg" role="group" aria-label="Photo">${buttons}</div><img src="${esc(list[0].url)}" alt="${esc(list[0].label)}"></div>`;
}

/** The explanation that fits best: for this very event or race, then for its kind. */
const aboutKind = (pin: Pin) =>
  pin.cat === 'mine' || pin.photos ? null : kindGuide(pin.cat === 'event' || pin.cat === 'race' ? pin.name : undefined, pin.label, CATEGORIES[pin.cat].one); // prettier-ignore

/** How this kind of thing works in general. Closed when the pin has directions of its own. */
function kindSection(pin: Pin, about: KindGuide | null) {
  if (!about) return '';
  const isOnlyGuide = !pin.steps.length;
  const inner = [
    about.what && about.what !== pin.description && `<p>${esc(about.what)}</p>`,
    steps('How it works', about.how),
    about.reward && !pin.reward && box('What you get', about.reward, 'reward'),
    about.need && !pin.need && box('What you need', about.need),
    tips(about.tips),
    about.clash && box('Guides disagree', about.clash, 'clash'),
  ].filter(Boolean).join(''); // prettier-ignore
  return isOnlyGuide
    ? inner
    : `<details class="about"><summary>How it works: ${esc(kindOf(pin).toLowerCase())}</summary>${inner}</details>`;
}

function watch(pin: Pin, about: KindGuide | null) {
  const own = (pin.videos ?? []).slice(0, MOST_VIDEOS);
  const general = (about?.videos ?? [])
    .filter((v) => !own.some((o) => o.id === v.id))
    .slice(0, MOST_VIDEOS - own.length);
  if (!own.length && !general.length) return '';
  const row = ({ id, title, channel, start }: Video) =>
    `<a class="video" href="https://www.youtube.com/watch?v=${esc(id)}${start ? `&amp;t=${start}s` : ''}" target="_blank" rel="noreferrer" data-title="${esc(title)}">${playIcon}<span>${esc(title)}<small>${esc(channel)} on YouTube${start ? `, from ${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}` : ''}</small></span></a>`;
  // Someone looking for this very place should know when a video is about any place like it.
  const note = own.length
    ? 'In general:'
    : 'No video of this exact spot yet. These show how it works in general.';
  return `<h3>Watch how it's done</h3>${own.map(row).join('')}${general.length ? `<p class="note">${note}</p>${general.map(row).join('')}` : ''}`;
}

function sources(pin: Pin, about: KindGuide | null) {
  const usesMarkers = pin.game && !pin.approximate && !pin.imported && !pin.photos;
  const links = sourceLinks([...(usesMarkers ? [IMPORT_SOURCE] : []), ...pin.sources]);
  const more = sourceLinks(about?.sources ?? []).filter((s) => !links.some((l) => l.name === s.name));
  const guides = links.filter((l) => !l.name.includes('jeanropke')).length;
  const trust = guides ? `<span class="trust">${pips(guides)}${guides > 1 ? `${guides} guides cover this` : 'Only one guide covers this'}</span>` : ''; // prettier-ignore
  const list = (title: string, all: typeof links) =>
    all.length ? `<h3>${title}</h3><div class="src">${all.map((l) => outside(l.url, esc(l.name))).join('')}</div>` : ''; // prettier-ignore
  return `${list('Sources', links).replace('<div class="src">', `<div class="src">${trust}`)}${list('More on how it works', more)}${list('Look it up', lookUps(pin.name))}`;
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
  const about = aboutKind(pin);
  const isBare = pin.imported && !pin.description && !pin.steps.length;
  return [
    pin.description && `<p>${esc(pin.description)}</p>`,
    deadline(ui, pin),
    guideButton(guideFor(pin)),
    pin.interior &&
      `<p class="in" style="--c:${INTERIORS[pin.interior as InteriorKind].color}">You can go inside</p>`,
    photos(pin),
    isBare &&
      !about &&
      '<p class="note" style="margin-top:8px">Position only. There are no written steps for this one yet.</p>',
    tasksHere(ui, pin),
    steps(isPlace(pin) ? 'What to do here' : 'How to get it', pin.steps),
    pin.reward && box('What you get', pin.reward, 'reward'),
    lootBox(pin),
    pin.need && box('Before you go', pin.need),
    pin.code && '<div class="box code"><strong>Code</strong><button data-a="code">Show code</button></div>',
    tips(pin.tips),
    pin.clash && box('Guides disagree', pin.clash, 'clash'),
    pin.extras?.map((e) => `<h3>${esc(e.title)}</h3><p>${esc(e.description)}</p><ol>${e.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`).join(''), // prettier-ignore
    kindSection(pin, about),
    guide.isRough(pin) &&
      box('Rough position', 'Only the area is known. Once you find it, move the pin to the right spot.'),
    watch(pin, about),
    `<div class="act">
      <button class="main" data-a="found" aria-pressed="${found}">${found ? 'Found. Undo' : 'Mark as found'}</button>
      <button data-a="move">Move pin</button>
      ${guide.isMoved(pin) ? '<button data-a="reset">Reset position</button>' : ''}
      ${isOwn ? '<button data-a="delete">Delete pin</button>' : ''}
    </div>
    <h3>My notes</h3><textarea data-a="note" aria-label="My notes" placeholder="Anything worth remembering">${esc(guide.noteFor(pin))}</textarea>`,
    near.length && `<h3>Close by</h3>${near.map(({ q }) => pinRow(ui, q, false)).join('')}`,
    !isOwn && sources(pin, about),
  ]
    .filter(Boolean)
    .join('');
}

/** For pins with no deadline: the chapter they open in, or that guides say they can wait. */
const timeTag = (pin: Pin) =>
  pin.closes
    ? ''
    : (pin.chapter ?? 0) > 1
      ? `, from Chapter ${pin.chapter}`
      : canWait(pin.cat)
        ? ', any time'
        : '';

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
    `<div class="top">${pinBadge(pin)}<span>${esc(kindOf(pin))}<br>${esc(guide.placeName(pin))}${esc(timeTag(pin))}</span>${masked ? '' : foundTick(guide.isFound(pin))}${closeButton}</div>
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
  onClick(card.element, '[data-done]', ({ dataset }) => {
    guide.toggleDone(dataset.done!);
    again();
  });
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
