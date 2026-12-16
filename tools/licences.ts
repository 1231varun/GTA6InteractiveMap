import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Packages whose work reaches visitors. Their licences ask for these texts to go along with it. */
const SHIPPED = [
  { name: 'three.js', folder: 'three' },
  { name: 'Sofia Sans Extra Condensed', folder: '@fontsource/sofia-sans-extra-condensed' },
];

export const readLicences = () =>
  SHIPPED.map(({ name, folder }) => ({
    name,
    text: readFileSync(new URL(`../node_modules/${folder}/LICENSE`, import.meta.url), 'utf8').trim(),
  }));

/** Puts the licence texts inside the built page, because the packaged code arrives without them. */
export function licenceNotices(): Plugin {
  return {
    name: 'licence-notices',
    apply: 'build',
    transformIndexHtml(html) {
      const notices = readLicences().map(({ name, text }) => `${name}\n\n${text}`);
      // A run of hyphens would end the comment early.
      const comment = `<!--\nThis page includes other people's work, under these licences.\n\n${notices.join('\n\n\n').replace(/-{2,}/g, '')}\n-->\n`;
      return html.replace('</body>', () => `${comment}</body>`);
    },
  };
}
