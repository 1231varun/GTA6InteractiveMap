import { CATEGORIES, GROUPS } from '../../data/catalogue';
import type { Category } from '../../domain/pins';

const GROUP_COLORS = Object.fromEntries(GROUPS.map((g) => [g.id, g.color]));
const STROKE =
  'fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"';

export const colorOf = (category: Category) => GROUP_COLORS[CATEGORIES[category].g];
export const glyph = (category: Category) => {
  const { icon, line } = CATEGORIES[category];
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}" ${line ? STROKE : 'fill="currentColor"'}/></svg>`;
};
export const badge = (category: Category) =>
  `<span class="dot" style="--c:${colorOf(category)}">${glyph(category)}</span>`;
export const houseBadge = `<span class="dot"><svg viewBox="0 0 24 24"><path d="M4 20V9l8-5 8 5v11zM10 20v-6h4v6" ${STROKE}/></svg></span>`;
export const placeBadge =
  '<span class="dot" style="--c:#fff5e6"><svg viewBox="0 0 24 24"><path d="M4 12h16M12 4v16" stroke="currentColor" stroke-width="2.4"/></svg></span>';
