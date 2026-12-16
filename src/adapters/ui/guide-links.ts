import { GUIDE_TOPICS, REGION_PAGES } from '../../data/guide-topics';
import { REGIONS } from '../../data/regions';
import { hasDirections, type Pin } from '../../domain/pins';
import { esc, isFramed } from './dom';

export interface GuideLink {
  /** Relative to the map's own address. */
  href: string;
  text: string;
}

/** The guide page for a pin: its own entry when it has one, otherwise the page about its kind. */
export function guideFor(pin: Pin): GuideLink | null {
  const topic = GUIDE_TOPICS.find((t) => t.categories.includes(pin.cat));
  // Guide pages leave story spoilers out, so there would be nothing to find.
  if (!topic || pin.story) return null;
  const hasEntry = hasDirections(pin) || pin.partOf;
  return hasEntry
    ? { href: `guides/${topic.slug}/#${pin.id}`, text: 'Read this in the guide' }
    : { href: `guides/${topic.slug}/`, text: `Open the guide: ${topic.name}` };
}
export function guideForPlace(key: string): GuideLink | null {
  const i = REGIONS.findIndex((r) => r.places.has(key));
  return i < 0
    ? null
    : { href: `guides/${REGION_PAGES[i].slug}/`, text: `Open the guide: ${REGIONS[i].name}` };
}

const BOOK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
/** Inside another site the guide pages aren't there to link to. */
export const guideButton = (link: GuideLink | null) =>
  link && !isFramed() ? `<a class="guide-link" href="${esc(link.href)}">${BOOK}${esc(link.text)}</a>` : '';
