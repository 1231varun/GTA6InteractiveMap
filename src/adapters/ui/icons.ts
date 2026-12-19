import { CATEGORIES, GROUPS } from '../../data/catalogue';
import { KIND_ICONS, iconOf, type Icon } from '../../data/kinds';
import type { Category, Pin } from '../../domain/pins';

const GROUP_COLORS = Object.fromEntries(GROUPS.map((g) => [g.id, g.color]));
const STROKE =
  'fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"';

export const colorOf = (category: Category) => GROUP_COLORS[CATEGORIES[category].g];
const glyph = ({ icon, line }: Icon) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}" ${line ? STROKE : 'fill="currentColor"'}/></svg>`;
const dot = (category: Category, icon: Icon) =>
  `<span class="dot" style="--c:${colorOf(category)}">${glyph(icon)}</span>`;
export const badge = (category: Category) => dot(category, CATEGORIES[category]);
/** The same for one exact kind, such as a barber among the shops. */
export const kindBadge = (category: Category, kind: string) =>
  dot(category, KIND_ICONS[kind] ?? CATEGORIES[category]);
export const pinBadge = (pin: Pin) => dot(pin.cat, iconOf(pin));
export const playIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.500A2.500 2.500 0 0 1 5.500 5h13A2.500 2.500 0 0 1 21 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16.500zM10 8.800v6.400l5.500-3.200z" fill="currentColor" fill-rule="evenodd"/></svg>';
export const tickIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.700 4.700L19 7.800" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const hourglassIcon =
  '<svg class="hourglass" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12M6 21h12M7 3c0 5 5 5.500 5 9s-5 4-5 9M17 3c0 5-5 5.500-5 9s5 4 5 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const houseBadge = `<span class="dot"><svg viewBox="0 0 24 24"><path d="M4 20V9l8-5 8 5v11zM10 20v-6h4v6" ${STROKE}/></svg></span>`;
/** For a kind of loot among the search results. */
export const lootBadge = `<span class="dot" style="--c:${GROUP_COLORS.loot}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1.600 3.500c3.400 1.500 5.600 4.800 5.600 8.300 0 3.400-2.600 5.700-7 5.700s-7-2.300-7-5.700c0-3.500 2.200-6.800 5.600-8.300zM10.400 6.500h3.200M14 11.300c-.900-.900-3.900-1-3.900.700 0 1.800 4 .900 4 2.700 0 1.700-3.200 1.600-4.200.500M12 9.800v7" ${STROKE}/></svg></span>`;
export const placeBadge =
  '<span class="dot" style="--c:#f7f2ff"><svg viewBox="0 0 24 24"><path d="M4 12h16M12 4v16" stroke="currentColor" stroke-width="2.4"/></svg></span>';
