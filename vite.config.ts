import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { localMap } from './tools/vite-local-map.ts';

// The build is one self-contained index.html, so it opens by double-click and hosts anywhere.
export default defineConfig({
  base: './',
  plugins: [localMap(), viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { watch: { ignored: ['**/tiles/**', '**/photos/**'] } },
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
});
