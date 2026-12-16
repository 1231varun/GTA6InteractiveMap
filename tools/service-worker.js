/* Keeps a copy of the site on the visitor's device, so it opens without internet.
   tools/build-offline.ts fills in FILES and CACHE. It only runs on the published site. */
const FILES = __FILES__;
const CACHE = 'afterglow-__VERSION__';

const at = (path) => new URL(path, self.registration.scope).href;
const fingerprint = async (data) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/**
 * Servers can hand out an old copy for a few minutes after an update. Each file has
 * to match its fingerprint, or nothing is saved and the browser tries again later.
 */
async function save() {
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(
      Object.entries(FILES).map(async ([path, expected]) => {
        const response = await fetch(at(path), { cache: 'reload' });
        if (!response.ok) throw new Error(`${path} answered ${response.status}`);
        const found = await fingerprint(await response.clone().arrayBuffer());
        if (found !== expected) throw new Error(`${path} is not the new version yet`);
        await cache.put(at(path), response);
      }),
    );
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}

async function dropOldCopies() {
  for (const name of await caches.keys())
    if (name.startsWith('afterglow-') && name !== CACHE) await caches.delete(name);
}

async function answer(request) {
  const url = new URL(request.url);
  url.search = url.hash = '';
  const isPage = request.mode === 'navigate';
  if (isPage) url.pathname = url.pathname.replace(/\/index\.html$/, '/');
  const cache = await caches.open(CACHE);
  const saved = await cache.match(url.href);
  if (saved) return saved;
  // "guides/named-guns" without its last slash still means the guide.
  if (isPage && (await cache.match(`${url.href}/`))) return Response.redirect(`${url.href}/`);
  try {
    return await fetch(request);
  } catch {
    // A clear "not there" lets the app carry on at once, where an error would make it wait and retry.
    return (isPage && (await cache.match(at('./')))) || new Response('', { status: 504 });
  }
}

self.addEventListener('install', (event) => event.waitUntil(save().then(() => self.skipWaiting())));
self.addEventListener('activate', (event) =>
  event.waitUntil(dropOldCopies().then(() => self.clients.claim())),
);
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'GET' && request.url.startsWith(self.registration.scope))
    event.respondWith(answer(request));
});
