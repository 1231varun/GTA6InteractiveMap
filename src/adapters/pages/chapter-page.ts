import { ANYTIME, CHAPTER_ENDS, TASKS } from '../../data/chapters';
import { CHAPTERS, closingNote, opensIn, whenOf, type Task } from '../../domain/chapters';
import type { Pin } from '../../domain/pins';
import type { Places } from '../../domain/places';
import { esc } from '../ui/dom';
import { drawMap } from './page-map';
import { UP, count, pageButton, pinButton, shorten, sourceList, stepList } from './page-parts';
import { renderPage, type Crumb } from './page-template';

export const CHAPTER_PAGE = 'guides/before-each-chapter-ends/';

/** One page that says, chapter by chapter, what has to be done before the chapter closes. */
export function chapterPage(
  pins: readonly Pin[],
  places: Places,
  guides: Crumb,
  nameOf: (pin: Pin) => string,
) {
  const byId = new Map(pins.map((p) => [p.id, p]));
  // Nobody should have the story spoiled by a guide page.
  const tasks = TASKS.filter((t) => !t.story);
  const when = (thing: Pin | Task) =>
    `<p class="box"><strong>${esc(whenOf(thing))}.</strong> ${esc(closingNote(thing))}</p>`;
  const pinCard = (pin: Pin) =>
    `<article id="${esc(pin.id)}"><div class="head"><div><h3>${nameOf(pin)}</h3><p class="soft">${esc(places[pin.place]?.name ?? '')}</p></div>${pinButton(pin)}</div>
${pin.description ? `<p>${esc(shorten(pin.description, 220))}</p>` : ''}${when(pin)}</article>`;
  const taskCard = (task: Task) => {
    const at = task.at ? byId.get(task.at) : undefined;
    return `<article id="${esc(task.id)}"><div class="head"><div><h3>${esc(task.name)}</h3>${at ? `<p class="soft">${esc(at.name)}, ${esc(places[at.place]?.name ?? '')}</p>` : ''}</div><span class="acts" data-tick="${esc(task.id)}" data-name="${esc(task.name)}">${at ? pinButton(at).replace('<a ', '<a data-plain ') : ''}</span></div>
<p>${esc(task.what)}</p>${stepList(task.steps)}${when(task)}
<p class="links">Sources: ${sourceList(task.sources)}</p></article>`;
  };
  const sure = <T extends { closes?: { unsure?: boolean } }>(list: T[]) =>
    [...list].sort((a, b) => Number(!!a.closes?.unsure) - Number(!!b.closes?.unsure));

  const sections = CHAPTERS.map((n) => {
    const end = CHAPTER_ENDS.get(n);
    const closing = sure(pins.filter((p) => p.closes?.chapter === n));
    const todo = sure(tasks.filter((t) => t.closes.chapter === n));
    const free = [...closing.filter((p) => !p.closes?.inside).map(pinCard), ...todo.filter((t) => !t.closes.inside).map(taskCard)]; // prettier-ignore
    const inside = [...closing.filter((p) => p.closes?.inside).map(pinCard), ...todo.filter((t) => t.closes.inside).map(taskCard)]; // prettier-ignore
    const opening = pins.filter((p) => opensIn(p, n) && !p.closes).length;
    return {
      n,
      total: free.length + inside.length,
      html: `<details class="chapter" id="chapter-${n}"${n === 1 ? ' open' : ''}><summary><h2>Chapter ${n}${end ? `: before ${esc(end.mission)}` : ''}</h2></summary>
${end ? `<p>Chapter ${n} closes with the mission <strong>${esc(end.mission)}</strong>. ${esc(end.how)}</p>` : ''}
${closing.length ? pageButton(`chapter-${n}`, 'Show these on the map') : ''}
${free.length ? `<h3>In free roam</h3><div class="cards small">${free.join('')}</div>` : '<p class="soft">Guides name nothing in free roam that closes with this chapter.</p>'}
${inside.length ? `<h3 class="sub">Inside missions</h3><p class="soft">Things you can only pick up during one mission. Missions can't be replayed.</p><div class="cards small">${inside.join('')}</div>` : ''}
${end?.opens.length ? `<h3 class="sub">Opens in this chapter</h3><ul>${end.opens.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>${opening ? `<p class="soft">${count(opening, 'place')} on the map open in this chapter and stay open.</p>` : ''}` : ''}</details>`,
    };
  });
  const all = pins.filter((p) => p.closes);
  const path = CHAPTER_PAGE;
  const sources = [...new Set([...CHAPTER_ENDS.values()].flatMap((e) => e.sources))];
  return {
    path: `${path}index.html`,
    content: renderPage({
      path,
      title: 'GTA 6 missables: what to do before each chapter ends',
      description:
        'What closes with each of the five chapters of GTA 6: the mission that ends it, what to finish in free roam first, and what can wait until after the story.',
      heading: 'GTA 6: before each chapter ends',
      crumbs: [guides],
      intro: `<p>The story has a prologue and five chapters. Each chapter closes with one mission, and a few things close with it: a home, a shop that stops buying, a job that expires.</p>
<p class="soft">Nothing needed for 100% can be missed, so this is about extras. ${count(
        sections.reduce((sum, s) => sum + s.total, 0),
        'thing',
      )} below, each with the guides it comes from. Where guides disagree, it says so. Open this page from the map to tick things off.</p>
<p class="soft">Each chapter names the mission that ends it and where you live at the time, and nothing else of the story. Later chapters stay folded until you open them.</p>
<ul class="jump" aria-label="On this page">${sections.map((s) => `<li><a href="#chapter-${s.n}">Chapter ${s.n} (${s.total})</a></li>`).join('')}<li><a href="#can-wait">What can wait</a></li></ul>`,
      aside: drawMap(
        UP,
        all,
        [],
        'Map of Leonida with everything that closes with a chapter marked',
        '#ffc24b',
      ),
      body: `${sections.map((s) => s.html).join('\n')}
<h2 id="can-wait">What can wait</h2>
<p>Careful guides agree that nothing needed for 100% can be missed, and that all of it can still be done in free roam after the story. That includes:</p>
<ul>${ANYTIME.map((a) => `<li>${esc(a.what.replace(/^./, (c) => c.toUpperCase()))} <span class="soft">(${sourceList(a.sources)})</span></li>`).join('')}</ul>
<p><strong>Random events</strong> usually come back. Driving past one only starts a cooldown, and finishing it is what removes it. A few one-off events are the exception, and no guide lists them by chapter.</p>
<p><strong>Timed jobs</strong> are marked with an hourglass on the game's map. They expire, so do those when they show up.</p>
<p><strong>Save by hand</strong> before the last mission of each chapter. Missions can't be replayed, and the automatic save is overwritten after each one.</p>
<p class="links">Chapter endings: ${sourceList(sources)}</p>`,
    }),
  };
}
