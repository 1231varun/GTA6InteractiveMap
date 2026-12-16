import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildServiceWorker, type BuiltFile } from './offline';

const SCOPE = 'https://example.com/map/';
const file = (path: string, text: string): BuiltFile => ({ path, content: Buffer.from(text) });
const SITE = [
  file('index.html', 'the map'),
  file('guides/guns/index.html', 'guns'),
  file('guides/guns/uzi/index.html', 'one gun'),
  file('guides/guns/index.md', 'guns as plain text'),
  file('icons/a.png', 'icon'),
  file('sitemap.xml', 'xml'),
  file('share.jpg', 'picture'),
  file('screenshots/a.jpg', 'picture'),
  file('404.html', 'missing'),
  file('survey/base.bin', 'the land'),
  file('survey/close/1,2.bin', 'one street'),
];

type Handler = (event: object) => void;
let server: Map<string, string>;
let isOnline: boolean;
/** What the page itself has already fetched. */
let browserCache: Set<string>;
let stores: Map<string, Map<string, Response>>;

/** Runs a worker against a pretend browser and server. */
function run(source: string) {
  const handlers = new Map<string, Handler>();
  const fetched = vi.fn(async (input: string | { url: string }, options?: RequestInit) => {
    if (!isOnline) throw new TypeError('offline');
    const path = (typeof input === 'string' ? input : input.url).replace(SCOPE, '');
    const isCached = options?.cache !== 'only-if-cached' || browserCache.has(path);
    const text = isCached ? server.get(path) : undefined;
    return new Response(text ?? '', { status: text === undefined ? 404 : 200 });
  });
  const caches = {
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        put: async (url: string, response: Response) => void store.set(url, response),
        match: async (url: string) => store.get(url)?.clone(),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const self = {
    registration: { scope: SCOPE },
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
  };
  new Function('self', 'caches', 'fetch', 'crypto', source)(self, caches, fetched, webcrypto);
  const wait = async (type: string) => {
    let work: Promise<unknown> = Promise.resolve();
    handlers.get(type)!({ waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  };
  const get = async (url: string, mode = 'navigate') => {
    let answer: Promise<Response> | undefined;
    const request = { url, mode, method: 'GET' };
    const later: Promise<unknown>[] = [];
    handlers.get('fetch')!({
      request,
      respondWith: (p: Promise<Response>) => (answer = p),
      waitUntil: (p: Promise<unknown>) => later.push(p),
    });
    const response = await answer;
    await Promise.all(later);
    return response;
  };
  return { install: () => wait('install'), activate: () => wait('activate'), get, self };
}
const serve = (files: BuiltFile[]) =>
  (server = new Map(files.map((f) => [f.path.replace(/index\.html$/, ''), f.content.toString()])));

beforeEach(() => {
  isOnline = true;
  browserCache = new Set();
  stores = new Map();
  serve(SITE);
});

describe('the offline copy', () => {
  it('opens every page without internet, however the address is written', async () => {
    const worker = run(buildServiceWorker(SITE));
    await worker.install();
    await worker.activate();
    isOnline = false;
    const text = async (path: string) => (await worker.get(SCOPE + path))!.text();
    expect(await text('')).toBe('the map');
    expect(await text('index.html')).toBe('the map');
    expect(await text('?from=share')).toBe('the map');
    expect(await text('guides/guns/')).toBe('guns');
    const redirect = (await worker.get(`${SCOPE}guides/guns`))!;
    expect(redirect.headers.get('location')).toBe(`${SCOPE}guides/guns/`);
    expect(await text('somewhere/else')).toBe('the map');
    const entry = (await worker.get(`${SCOPE}guides/guns/uzi/`))!;
    expect(entry.headers.get('location')).toBe(`${SCOPE}guides/guns/`);
  });

  it('answers at once when something was never saved', async () => {
    const worker = run(buildServiceWorker(SITE));
    await worker.install();
    isOnline = false;
    expect((await worker.get(`${SCOPE}local-map/manifest.json`, 'cors'))!.status).toBe(504);
  });

  it('leaves other sites alone', async () => {
    const worker = run(buildServiceWorker(SITE));
    expect(await worker.get('https://example.com/another-project/')).toBeUndefined();
  });

  it('refuses a half-updated site, and keeps the copy it had', async () => {
    const old = run(buildServiceWorker(SITE));
    await old.install();
    await old.activate();
    const newer = [file('index.html', 'a better map'), ...SITE.slice(1)];
    const update = run(buildServiceWorker(newer));
    await expect(update.install()).rejects.toThrow('not the new version yet');
    expect(update.self.skipWaiting).not.toHaveBeenCalled();
    expect(stores.size).toBe(1);
    expect(await (await old.get(SCOPE))!.text()).toBe('the map');

    serve(newer);
    const retry = run(buildServiceWorker(newer));
    await retry.install();
    await retry.activate();
    expect(stores.size).toBe(1);
    isOnline = false;
    expect(await (await retry.get(SCOPE))!.text()).toBe('a better map');
  });

  it('keeps the overview of the land once the page has fetched it, and never the tiles', async () => {
    const land = `${SCOPE}survey/base.bin`;
    const tile = `${SCOPE}survey/close/1,2.bin`;
    const worker = run(buildServiceWorker(SITE));
    await worker.install();
    expect([...stores.values()][0].has(land)).toBe(false);
    for (const url of [land, tile]) expect((await worker.get(url, 'cors'))!.status).toBe(200);
    isOnline = false;
    expect(await (await worker.get(land, 'cors'))!.text()).toBe('the land');
    expect((await worker.get(tile, 'cors'))!.status).toBe(504);
  });
  it('takes the overview from the browser on the first visit, but only the right version', async () => {
    const land = `${SCOPE}survey/base.bin`;
    browserCache.add('survey/base.bin');
    await run(buildServiceWorker(SITE)).install();
    expect([...stores.values()][0].has(land)).toBe(true);

    stores.clear();
    server.set('survey/base.bin', 'an older land');
    const worker = run(buildServiceWorker(SITE));
    await worker.install();
    expect(await (await worker.get(land, 'cors'))!.text()).toBe('an older land');
    expect([...stores.values()][0].has(land)).toBe(false);
  });

  it('saves only what is useful offline, and makes a new version for any change', () => {
    const source = buildServiceWorker(SITE);
    for (const path of [
      'sitemap.xml',
      'share.jpg',
      'screenshots/a.jpg',
      '404.html',
      'survey/close/1,2.bin',
      'guides/guns/uzi/',
      'guides/guns/index.md',
    ])
      expect(source).not.toContain(`"${path}"`);
    expect(source).not.toMatch(/__\w+__/);
    const version = (files: BuiltFile[]) => /afterglow-(\w+)/.exec(buildServiceWorker(files))![1];
    expect(version(SITE)).toBe(version([...SITE].reverse()));
    expect(version(SITE)).not.toBe(version([file('index.html', 'the map!'), ...SITE.slice(1)]));
  });
});
