import { ANYTIME, CHAPTER_ENDS } from '../../data/chapters';
import { sourceLinks } from '../../data/sites';
import { AFTER_STORY, CHAPTERS, closingNote, opensIn, whenOf, type Task } from '../../domain/chapters';
import type { Pin } from '../../domain/pins';
import type { Ui } from './context';
import { $, esc, isFramed, onClick } from './dom';
import { tickIcon } from './icons';
import { bindRows, pinRow, titleOf } from './pin-row';

/** The address of the guide page that lists the same, chapter by chapter. */
export const CHAPTER_GUIDE = 'guides/before-each-chapter-ends/';
/** The name the map shows while only one chapter's things are on it. */
export const beforeEnd = (chapter: number) => `Before Chapter ${chapter} ends`;
/** Rows shown before the rest folds away. */
const MOST = 60;

const tick = (id: string, done: boolean, name: string) =>
  `<button class="tick" data-done="${esc(id)}" aria-pressed="${done}" aria-label="${esc(name)}: ${done ? 'done' : 'mark as done'}" title="${done ? 'Done. Tap to undo' : 'Mark as done'}">${tickIcon}</button>`;
/** What to do before the chapter you're in ends, what it opens, and what can wait. */
export function renderChapterTab(ui: Ui, pins: readonly Pin[]) {
  const { guide, layout, actions } = ui;
  const now = guide.settings.chapterNow;
  const tab = $('#tab-chapters');
  const scroll = tab.scrollTop;

  const pick = [...CHAPTERS, AFTER_STORY].map(
    (n) =>
      `<button data-ch="${n}" aria-pressed="${now === n}" ${n === AFTER_STORY ? 'title="I have finished the story"' : `aria-label="Chapter ${n}"`}>${n === AFTER_STORY ? 'Done' : n}</button>`,
  );
  const head = `<div class="seg chapters" role="group" aria-label="The chapter I'm in">${pick.join('')}</div>`;
  const guideLink = isFramed()
    ? ''
    : `<a class="guide-link" href="${CHAPTER_GUIDE}${now && now <= 5 ? `#chapter-${now}` : ''}">Every chapter, in the guide</a>`;

  const row = (pin: Pin) =>
    `<div class="chrow">${guide.isMasked(pin) ? '' : tick(pin.id, guide.isFound(pin), pin.name)}${pinRow(ui, pin)}</div>`;
  const taskRow = (task: Task) => {
    const place = task.at && guide.find(task.at);
    const links = sourceLinks(task.sources).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noreferrer">${esc(l.name)}</a>`); // prettier-ignore
    return `<div class="chrow">${tick(task.id, guide.isDone(task.id), task.name)}<details class="task${guide.isDone(task.id) ? ' found' : ''}"><summary>${esc(task.name)}<small>${esc(whenOf(task))}${task.closes.unsure ? '. Guides disagree' : ''}</small></summary>
      <p>${esc(task.what)}</p>${task.steps.length ? `<ol>${task.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      <p class="note">${esc(closingNote(task))}</p>
      ${place ? `<button data-go="${esc(place.id)}">Show ${esc(titleOf(ui, place))} on the map</button>` : ''}
      <p class="src">${links.join('')}</p></details></div>`;
  };
  const section = (title: string, list: string[], show?: string) =>
    list.length
      ? `<h3 class="region">${title}${show ? `<button data-show="${show}">Show on map</button>` : ''}</h3>${list.slice(0, MOST).join('')}${list.length > MOST ? `<p class="note">And ${list.length - MOST} more. Use Show on map to see them all.</p>` : ''}`
      : '';

  if (!now || now === AFTER_STORY) {
    const limited = pins.filter((p) => p.closes);
    const tasks = guide.tasks.filter((t) => !t.story || guide.settings.story);
    tab.innerHTML = `${head}
      <p>${now ? 'With the story finished, everything that is still open stays open.' : 'Pick the chapter you are in. The map then hides what is not open yet, and this list shows what to do before the chapter ends.'}</p>
      <p class="note">${limited.length} places on the map and ${tasks.length} other things can only be done in certain chapters. ${now ? 'Whatever you left behind is gone for this playthrough.' : 'Everything else can be done at any time.'}</p>
      ${now ? '' : section('Only in certain chapters', limited.map(row), 'limited')}${guideLink}`;
  } else {
    const end = CHAPTER_ENDS.get(now);
    const closing = pins.filter((p) => guide.timing(p) === 'closing');
    const tasks = guide.tasks.filter((t) => guide.timing(t) === 'closing');
    const shownTasks = tasks.filter((t) => !t.story || guide.settings.story);
    const opening = pins.filter((p) => opensIn(p, now) && !p.closes);
    const gone = pins.filter((p) => guide.timing(p) === 'gone');
    const ahead = pins.filter((p) => guide.timing(p) === 'ahead').length;
    const inMission = [...closing.filter((p) => p.closes?.inside).map(row), ...shownTasks.filter((t) => t.closes.inside).map(taskRow)]; // prettier-ignore
    const done =
      closing.filter((p) => guide.isFound(p)).length + shownTasks.filter((t) => guide.isDone(t.id)).length;
    const all = closing.length + shownTasks.length;
    // Sure things first. What guides disagree on goes last.
    const sure = <T extends { closes?: { unsure?: boolean } }>(list: T[]) =>
      [...list].sort((a, b) => Number(!!a.closes?.unsure) - Number(!!b.closes?.unsure));
    tab.innerHTML = `${head}
      ${end ? `<p>Chapter ${now} closes with <strong>${esc(end.mission)}</strong>. ${esc(end.how)}</p>` : ''}
      ${all ? `<div class="bar"><i style="width:${(done / all) * 100}%"></i></div><p class="note">${done} of ${all} done. Save by hand before the last mission, because missions can't be replayed.</p>` : '<p class="note">Guides name nothing that closes with this chapter.</p>'}
      ${section('In free roam', [...sure(closing.filter((p) => !p.closes?.inside)).map(row), ...sure(shownTasks.filter((t) => !t.closes.inside)).map(taskRow)], 'closing')}
      ${inMission.length ? `<details class="gone"><summary>Inside missions (${inMission.length})</summary><p class="note">Things you can only pick up during one mission. Missions can't be replayed.</p>${inMission.join('')}</details>` : ''}
      ${tasks.length > shownTasks.length ? `<p class="note">${tasks.length - shownTasks.length} more would give away the story. Switch on story spoilers under Filters to see them.</p>` : ''}
      ${opening.length || end?.opens.length ? `<h3 class="region">Opens in this chapter${opening.length ? '<button data-show="opening">Show on map</button>' : ''}</h3>${end?.opens.length ? `<ul class="tips">${end.opens.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}${opening.length ? `<p class="note">${opening.length} places on the map open now and stay open.</p>` : ''}` : ''}
      <h3 class="region">Can wait</h3><p class="note">Nothing needed for 100% can be missed. That includes ${esc(ANYTIME.map((a) => a.what).join(', '))}. Random events usually come back: driving past only starts a cooldown, and finishing one is what removes it.</p>
      <p class="note">Jobs marked with an hourglass on the game's map expire. Do those when they show up.</p>
      ${ahead ? `<p class="note">${ahead} places are hidden until later chapters.</p>` : ''}
      ${gone.length ? `<details class="gone"><summary>Closed in earlier chapters (${gone.length})</summary>${gone.map((p) => pinRow(ui, p)).join('')}</details>` : ''}
      ${guideLink}`;
  }
  tab.scrollTop = scroll;

  onClick(tab, '[data-ch]', ({ dataset }) => {
    const n = Number(dataset.ch);
    guide.showEverything();
    guide.set({ chapterNow: n === now ? 0 : n });
  });
  onClick(tab, '[data-done]', ({ dataset }) => guide.toggleDone(dataset.done!));
  onClick(tab, '[data-show]', ({ dataset }) => {
    const [name, test]: [string, (p: Pin) => boolean] =
      dataset.show === 'opening'
        ? [`New in Chapter ${now}`, (p) => opensIn(p, now) && !p.closes]
        : dataset.show === 'limited'
          ? ['Only in certain chapters', (p) => !!p.closes || guide.tasksAt(p).length > 0]
          : [beforeEnd(now), (p) => guide.closesIn(p, now)];
    guide.showWhere(name, test, dataset.show === 'limited');
    layout.makeRoom();
    actions.fitShown();
  });
  bindRows(ui, tab);
}
