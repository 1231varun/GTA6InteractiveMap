import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import type { LocalManifest } from '../src/adapters/local/local-files';

const ROOT = '/local-map/';
const SURVEY = /^survey\/(\w+\/\d+,\d+|\w+)\.(bin|json)$/;
const PHOTO = /^photos\/\w+,\w+\.(jpg|jpeg|png|webp)$/;
const PHOTO_TYPES: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp' };
/** Photo file endings and what to call them. */
const PHOTO_KINDS: Record<string, string> = { ig: 'In the game', irl: 'Real life' };

export function scanLocalFiles(root: string): LocalManifest {
  const photos = new Map<string, { label: string; url: string }[]>();
  const folder = join(root, 'photos');
  for (const file of existsSync(folder) ? readdirSync(folder).sort() : []) {
    const match = /^(\w+),(\w+)\.(jpg|jpeg|png|webp)$/.exec(file);
    if (!match || !PHOTO_KINDS[match[2]]) continue;
    const list = photos.get(match[1]) ?? [];
    list.push({ label: PHOTO_KINDS[match[2]], url: `local-map/photos/${encodeURIComponent(file)}` });
    photos.set(match[1], list);
  }
  return {
    photos: [...photos].map(([id, list]) => ({ id, photos: list })),
    hasSurvey: existsSync(join(root, 'survey', 'survey.json')),
  };
}

/** The packaged copy in dist/ can't reach the survey, so its address leads to the real app instead. */
export const isPackagedCopy = (path: string) => /^\/dist\/?(index\.html)?$/.test(path);

/**
 * Serves the photos/ and survey/ folders while the app runs on this computer.
 * They are never copied into a build.
 */
export function localFiles(): Plugin {
  let root = process.cwd();
  const serve: Connect.NextHandleFunction = (request, response, next) => {
    const path = decodeURIComponent((request.url ?? '').split('?')[0]);
    if (!path.startsWith(ROOT)) return next();
    const rest = path.slice(ROOT.length);
    if (rest === 'manifest.json') {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(scanLocalFiles(root)));
      return;
    }
    const isSurvey = SURVEY.test(rest);
    const file = join(root, rest);
    if ((!isSurvey && !PHOTO.test(rest)) || !existsSync(file)) {
      response.statusCode = 404;
      response.end();
      return;
    }
    const type = isSurvey ? 'application/octet-stream' : (PHOTO_TYPES[extname(file)] ?? 'image/jpeg');
    response.setHeader('Content-Type', type);
    response.setHeader('Cache-Control', isSurvey ? 'no-cache' : 'max-age=3600');
    createReadStream(file).pipe(response);
  };
  return {
    name: 'local-files',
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
