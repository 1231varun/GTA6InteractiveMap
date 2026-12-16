import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import type { LocalMapManifest } from '../src/adapters/tiles/local-map-library';
import type { TileRange } from '../src/domain/tiles';

const ROOT = '/local-map/';
const TILE = /^(\d+),(\d+),(\d+)\.jpg$/;
/** Photo file endings and what to call them. */
const PHOTO_KINDS: Record<string, string> = { ig: 'In the game', irl: 'Real life' };

const folders = (path: string) =>
  existsSync(path)
    ? readdirSync(path, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
    : [];

function readTiles(path: string) {
  const ranges: Record<number, TileRange> = {};
  const keys: string[] = [];
  for (const level of folders(path))
    for (const file of readdirSync(join(path, level))) {
      const match = TILE.exec(file);
      if (!match) continue;
      const [z, y, x] = match.slice(1).map(Number);
      const r = (ranges[z] ??= { x0: x, x1: x, y0: y, y1: y });
      Object.assign(r, {
        x0: Math.min(r.x0, x),
        x1: Math.max(r.x1, x),
        y0: Math.min(r.y0, y),
        y1: Math.max(r.y1, y),
      });
      keys.push(`${z}/${x}/${y}`);
    }
  return { ranges, keys };
}

/**
 * "yanis,6" is a whole map. "aiwe,1" is someone's addition to it, and where an
 * addition's edges meet the map, the blended tiles are in "yanis,6,aiwe,1".
 */
export function scanLocalMap(root: string): LocalMapManifest {
  const tiles = join(root, 'tiles');
  const names = folders(tiles);
  const bases = names.filter(
    (n) => existsSync(join(tiles, n, '0', '0,0,0.jpg')) && n.split(',').length === 2,
  );
  const tileSets = bases.map((id) => {
    const blended = names.filter((n) => n.startsWith(`${id},`));
    const additions = blended.flatMap((n) =>
      names.filter((a) => a !== id && a.split(',').length === 2 && n.slice(id.length).includes(`,${a}`)),
    );
    const [author, version] = id.split(',');
    return {
      id,
      name: `${author[0].toUpperCase()}${author.slice(1)} v${version}`,
      ranges: readTiles(join(tiles, id)).ranges,
      patches: [...blended, ...new Set(additions)].map((folder) => ({
        folder,
        keys: readTiles(join(tiles, folder)).keys,
      })),
    };
  });
  const photos = new Map<string, { label: string; url: string }[]>();
  const photoFolder = join(root, 'photos');
  for (const file of existsSync(photoFolder) ? readdirSync(photoFolder).sort() : []) {
    const match = /^(\w+),(\w+)\.(jpg|jpeg|png|webp)$/.exec(file);
    if (!match || !PHOTO_KINDS[match[2]]) continue;
    const list = photos.get(match[1]) ?? [];
    list.push({ label: PHOTO_KINDS[match[2]], url: `local-map/photos/${encodeURIComponent(file)}` });
    photos.set(match[1], list);
  }
  return { tileSets, photos: [...photos].map(([id, list]) => ({ id, photos: list })) };
}

/** The packaged copy in dist/ can't reach the tiles, so its address leads to the real app instead. */
export const isPackagedCopy = (path: string) => /^\/dist\/?(index\.html)?$/.test(path);

/**
 * Serves the tiles/ and photos/ folders while the app runs on this computer.
 * They are never copied into a build.
 */
export function localMap(): Plugin {
  let root = process.cwd();
  const serve: Connect.NextHandleFunction = (request, response, next) => {
    const path = decodeURIComponent((request.url ?? '').split('?')[0]);
    if (!path.startsWith(ROOT)) return next();
    const rest = path.slice(ROOT.length);
    if (rest === 'manifest.json') {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(scanLocalMap(root)));
      return;
    }
    const isAllowed = /^(tiles\/[\w,]+\/\d+\/\d+,\d+,\d+\.jpg|photos\/\w+,\w+\.(jpg|jpeg|png|webp))$/.test(
      rest,
    );
    const file = join(root, rest);
    if (!isAllowed || !existsSync(file)) {
      response.statusCode = 404;
      response.end();
      return;
    }
    response.setHeader(
      'Content-Type',
      rest.endsWith('png') ? 'image/png' : rest.endsWith('webp') ? 'image/webp' : 'image/jpeg',
    );
    response.setHeader('Cache-Control', 'max-age=3600');
    createReadStream(file).pipe(response);
  };
  return {
    name: 'local-map',
    configResolved: (config) => void (root = config.root),
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (!isPackagedCopy((request.url ?? '').split('?')[0])) return next();
        response.writeHead(302, { Location: '/' });
        response.end();
      });
      server.middlewares.use(serve);
    },
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  };
}
