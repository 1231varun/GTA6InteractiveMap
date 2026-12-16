import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { licenceNotices } from './tools/licences.ts';
import { guidePages } from './tools/vite-guide-pages.ts';
import { localFiles } from './tools/vite-local-files.ts';
import { wordsFirst } from './tools/words-first.ts';

// The app builds into one self-contained index.html, so it opens by double-click and hosts anywhere.
export default defineConfig({
  base: './',
  plugins: [localFiles(), guidePages(), licenceNotices(), viteSingleFile(), wordsFirst()],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { watch: { ignored: ['**/tiles/**', '**/photos/**', '**/public/survey/**', '**/survey-next/**'] } },
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
});
