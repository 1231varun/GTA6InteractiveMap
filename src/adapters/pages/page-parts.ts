import { CATEGORIES, GROUPS } from '../../data/catalogue';
import { sourceLinks } from '../../data/sites';
import { holds, inWords } from '../../domain/loot';
import type { Category, Pin, Video } from '../../domain/pins';
import { esc } from '../ui/dom';

/* Small pieces that several kinds of page share. */

/** From a guide page back to the site's address. */
export const UP = '../../';

export const groupColor = (category: Category) => GROUPS.find((g) => g.id === CATEGORIES[category].g)!.color;
export const colorOf = (pin: Pin) => groupColor(pin.cat);
/** Drawn once in the page template, then reused, because some pages have hundreds. */
export const MARKER = '<svg aria-hidden="true"><use href="#marker"/></svg>';
export const mapLink = (pin: Pin, up = UP) => `${up}#pin=${encodeURIComponent(pin.id)}`;
/** The way back to the map, always beside the thing it shows. */
export const pinButton = (pin: Pin) =>
  `<a class="to-map" href="${mapLink(pin)}" aria-label="Show ${esc(pin.name)} on the map">${MARKER}Show on map</a>`;
/** Opens the map with only this page's locations in view. */
export const pageButton = (slug: string, text: string) =>
  `<p><a class="to-map main" href="${UP}#show=${slug}">${MARKER}${esc(text)}</a></p>`;
export const sourceList = (sources: readonly string[]) =>
  sourceLinks(sources).map(({ name, url }) => `<a href="${esc(url)}" rel="noreferrer">${esc(name)}</a>`).join(', '); // prettier-ignore
export const videoUrl = (v: Video) =>
  `https://www.youtube.com/watch?v=${v.id}${v.start ? `&t=${v.start}s` : ''}`;
export const videoList = (videos: readonly Video[] = []) =>
  videos.length
    ? `<ul class="videos" aria-label="Videos">${videos.map((v) => `<li>▶ <a href="${esc(videoUrl(v))}" rel="noreferrer">${esc(v.title)}</a> <span>${esc(v.channel)}</span></li>`).join('')}</ul>`
    : '';
export const tipList = (tips: readonly string[] = []) =>
  tips.length ? `<ul class="tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
export const stepList = (steps: readonly string[]) =>
  steps.length ? `<ol>${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : '';
export const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** Cuts at a word, so a description never ends halfway through one. */
export const shorten = (text: string, most: number) =>
  text.length <= most ? text : `${text.slice(0, text.lastIndexOf(' ', most - 1)).replace(/[,;:.]$/, '')}…`;

/** What this very place pays, with how many sources agree. What's only known of its kind is said once, elsewhere. */
export const ownLoot = ({ loot }: Pin) => (holds(loot, 'any') && !loot.typical ? inWords(loot) : '');

/** Everything there is to know about one pin, below its name. */
export const pinDetails = (pin: Pin) =>
  [
    pin.code ? `<p class="box code">Code: <b>${esc(pin.code)}</b></p>` : '',
    pin.reward ? `<p class="box"><strong>What you get:</strong> ${esc(pin.reward)}</p>` : '',
    ownLoot(pin) ? `<p class="box"><strong>Loot:</strong> ${esc(ownLoot(pin))}</p>` : '',
    pin.need ? `<p class="box"><strong>Before you go:</strong> ${esc(pin.need)}</p>` : '',
    tipList(pin.tips),
    pin.clash ? `<p class="box"><strong>Guides disagree:</strong> ${esc(pin.clash)}</p>` : '',
    ...(pin.extras ?? []).map((e) => `<h3>${esc(e.title)}</h3><p>${esc(e.description)}</p>${stepList(e.steps)}`), // prettier-ignore
  ].join('\n');
