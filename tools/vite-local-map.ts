import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import type { LocalMapManifest } from '../src/adapters/tiles/local-map-library';
import type { TileGrid, TileRange } from '../src/domain/tiles';
import { TileArchive, readFrom } from './pmtiles.ts';

const ROOT = '/local-map/';
const SURVEY = /^survey\/(\w+\/\d+,\d+|\w+)\.(bin|json)$/;
const TILE = /^(\d+),(\d+),(\d+)\.jpg$/;
const ARCHIVE = /^(\w+)\.json$/;
const ARCHIVE_TILE = /^tiles\/(\w+)\/(\d+)\/(\d+),(\d+),(\d+)\.jpg$/;
/** Photo file endings and what to call them. */
const PHOTO_KINDS: Record<string, string> = { ig: 'In the game', irl: 'Real life' };

/** tiles/<id>.json: a map kept in one PMTiles file on the web, read piece by piece as it's needed. */
export interface ArchiveNote extends TileGrid {
  name: string;
  /** Address of the .pmtiles file. */
  archive: string;
  /** The tile in the file that shows the whole square: level, column, row. */
  top: [z: number, x: number, y: number];
  levels: number;
  credit: string;
}

export function readArchiveNotes(root: string): Map<string, ArchiveNote> {
  const folder = join(root, 'tiles');
  const notes = new Map<string, ArchiveNote>();
  for (const file of existsSync(folder) ? readdirSync(folder).sort() : []) {
    const id = ARCHIVE.exec(file)?.[1];
    if (!id) continue;
    try {
      const note = JSON.parse(readFileSync(join(folder, file), 'utf8')) as ArchiveNote;
      if (note.archive.startsWith('https://') && note.levels > 0) notes.set(id, note);
    } catch {
      console.warn(`tiles/${file} couldn't be read, so that map is left out`);
    }
  }
  return notes;
}

const fullRanges = (levels: number): Record<number, TileRange> =>
  Object.fromEntries(
    Array.from({ length: levels }, (_, z) => [z, { x0: 0, x1: 2 ** z - 1, y0: 0, y1: 2 ** z - 1 }]),
  );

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
  const archives = [...readArchiveNotes(root)].map(([id, note]) => ({
    id,
    name: note.name,
    ranges: fullRanges(note.levels),
    patches: [],
    grid: { corner: note.corner, size: note.size, pixels: note.pixels },
    isGameMap: true,
    credit: note.credit,
  }));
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
  return {
    tileSets: [...archives, ...tileSets],
    photos: [...photos].map(([id, list]) => ({ id, photos: list })),
    hasSurvey: existsSync(join(root, 'survey', 'survey.json')),
  };
}

/** The packaged copy in dist/ can't reach the tiles, so its address leads to the real app instead. */
export const isPackagedCopy = (path: string) => /^\/dist\/?(index\.html)?$/.test(path);

/**
 * Serves the tiles/ and photos/ folders while the app runs on this computer.
 * They are never copied into a build.
 */
export function localMap(): Plugin {
  let root = process.cwd();
  const archives = new Map<string, TileArchive>();
  /** Null when the path isn't a tile from an archive, so the folders get a look. */
  const readArchived = (path: string): Promise<Uint8Array | null> | null => {
    const [, id, ...numbers] = ARCHIVE_TILE.exec(path) ?? [];
    const note = id && readArchiveNotes(root).get(id);
    if (!note) return null;
    const [level, , row, column] = numbers.map(Number);
    const [z, x, y] = note.top;
    const archive = archives.get(note.archive) ?? new TileArchive(readFrom(note.archive));
    archives.set(note.archive, archive);
    return archive.tile(z + level, x * 2 ** level + column, y * 2 ** level + row);
  };
  const serve: Connect.NextHandleFunction = (request, response, next) => {
    const path = decodeURIComponent((request.url ?? '').split('?')[0]);
    if (!path.startsWith(ROOT)) return next();
    const rest = path.slice(ROOT.length);
    if (rest === 'manifest.json') {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(scanLocalMap(root)));
      return;
    }
    const archived = readArchived(rest);
    if (archived) {
      archived.then(
        (picture) => {
          response.statusCode = picture ? 200 : 404;
          response.setHeader('Content-Type', 'image/jpeg');
          // The browser keeps these, so looking around again doesn't ask the map's server twice.
          if (picture) response.setHeader('Cache-Control', 'max-age=604800');
          response.end(picture ?? undefined);
        },
        () => {
          response.statusCode = 502;
          response.end();
        },
      );
      return;
    }
    const isAllowed = /^(tiles\/[\w,]+\/\d+\/\d+,\d+,\d+\.jpg|photos\/\w+,\w+\.(jpg|jpeg|png|webp))$/.test(
      rest,
    );
    const isSurvey = SURVEY.test(rest);
    const file = join(root, rest);
    if ((!isAllowed && !isSurvey) || !existsSync(file)) {
      response.statusCode = 404;
      response.end();
      return;
    }
    response.setHeader(
      'Content-Type',
      isSurvey
        ? 'application/octet-stream'
        : rest.endsWith('png')
          ? 'image/png'
          : rest.endsWith('webp')
            ? 'image/webp'
            : 'image/jpeg',
    );
    response.setHeader('Cache-Control', isSurvey ? 'no-cache' : 'max-age=3600');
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
