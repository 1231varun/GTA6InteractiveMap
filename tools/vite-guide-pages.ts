import type { Plugin } from 'vite';
import { readLicences } from './licences.ts';

/** Serves the guide pages while the app runs on this computer. A build writes them to files instead. */
export function guidePages(): Plugin {
  return {
    name: 'guide-pages',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split('?')[0];
        if (!/^\/(guides|credits)(\/|$)/.test(path)) return next();
        void (async () => {
          try {
            const pages = await server.ssrLoadModule('/src/adapters/pages/guide-pages.ts');
            const { pins, places } = (await server.ssrLoadModule('/tools/guide-world.ts')).buildGuideWorld();
            const files = pages.buildGuidePages(pins, places, readLicences()) as {
              path: string;
              content: string;
            }[];
            const wanted = `${path.slice(1).replace(/\/?(index\.html)?$/, '')}/index.html`;
            const file = files.find((f) => f.path === wanted);
            response.statusCode = file ? 200 : 404;
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            response.end(file?.content ?? 'No such guide');
          } catch (error) {
            next(error);
          }
        })();
      });
    },
  };
}
