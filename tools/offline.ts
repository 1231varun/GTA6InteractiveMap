import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export interface BuiltFile {
  /** Relative to the site's address, with forward slashes. */
  path: string;
  content: Buffer;
}

/** Only useful online: for search engines, link previews and wrong addresses. */
const ONLINE_ONLY = /^(sw\.js|404\.html|sitemap\.xml|robots\.txt|share\.jpg|google\w+\.html|\..*)$/;
const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

/** Writes the service worker for one exact set of files. Any change to them makes a new version. */
export function buildServiceWorker(files: readonly BuiltFile[]): string {
  const saved = files
    .filter(({ path }) => !ONLINE_ONLY.test(path))
    .map(({ path, content }): [string, string] => [
      path.replace(/(^|\/)index\.html$/, '$1') || './',
      hash(content),
    ])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const list = JSON.stringify(Object.fromEntries(saved), null, 2);
  const source = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8');
  // The worker's own code counts too, so a fix to it also reaches everyone.
  return source.replace('__FILES__', () => list).replace('__VERSION__', hash(list + source).slice(0, 12));
}
