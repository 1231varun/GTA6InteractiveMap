// Writes the guide pages and the sitemap next to the built app.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildGuidePages } from '../src/adapters/pages/guide-pages';
import { buildGuideWorld } from './guide-world';
import { readLicences } from './licences';

const out = new URL('../dist/', import.meta.url).pathname;
const { pins, places } = buildGuideWorld();
const files = buildGuidePages(pins, places, readLicences());
for (const { path, content } of files) {
  const file = join(decodeURIComponent(out), path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
const FONT = '@fontsource/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-800-normal.woff2';
copyFileSync(
  new URL(`../node_modules/${FONT}`, import.meta.url),
  new URL('../dist/guides/display.woff2', import.meta.url),
);
const kilobytes = files.reduce((sum, f) => sum + f.content.length, 0) / 1024;
console.log(`${files.length} pages and files, ${kilobytes.toFixed(0)} kB`);
