import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export interface BuiltFile {
  /** Relative to the site's address, with forward slashes. */
  path: string;
  content: Buffer;
}

/** The overview of the land, and its close-up tiles. Together they're far too large to save for everyone. */
const MAP_OVERVIEW = /^survey\/[^/]+$/;
const MAP_TILE = /^survey\/.+\//;
/** Only useful online: for search engines, link previews, installing and wrong addresses. */
const ONLINE_ONLY =
  /^(sw\.js|404\.html|sitemap\.xml|llms\.txt|\w{32}\.txt|robots\.txt|share\.jpg|screenshots\/.*|google\w+\.html|\..*|.*\.md)$/;
/** Each find's own page. The guide above it says the same, so that's where they lead without internet. */
const ENTRY_PAGE = /^guides\/[^/]+\/[^/]+\//;
const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

/** Writes the service worker for one exact set of files. Any change to them makes a new version. */
export function buildServiceWorker(files: readonly BuiltFile[]): string {
  const fingerprints = (wanted: (path: string) => boolean) =>
    JSON.stringify(
      Object.fromEntries(
        files
          .filter(({ path }) => wanted(path))
          .map(({ path, content }): [string, string] => [
            path.replace(/(^|\/)index\.html$/, '$1') || './',
            hash(content),
          ])
          .sort(([a], [b]) => (a < b ? -1 : 1)),
      ),
      null,
      2,
    );
  const map = fingerprints((path) => MAP_OVERVIEW.test(path));
  const list = fingerprints(
    (path) => ![ONLINE_ONLY, ENTRY_PAGE, MAP_OVERVIEW, MAP_TILE].some((kind) => kind.test(path)),
  );
  const source = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8');
  // The worker's own code counts too, so a fix to it also reaches everyone.
  return source
    .replace('__FILES__', () => list)
    .replace('__MAP__', () => map)
    .replace('__VERSION__', hash(list + map + source).slice(0, 12));
}
