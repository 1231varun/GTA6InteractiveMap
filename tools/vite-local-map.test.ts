import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isPackagedCopy, scanLocalMap } from './vite-local-map';

let root: string;
const put = (path: string) => {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), '');
};
beforeEach(() => void (root = mkdtempSync(join(tmpdir(), 'afterglow-'))));
afterEach(() => rmSync(root, { recursive: true }));

it('finds whole maps, everything added to them and photo pairs', () => {
  [
    'tiles/anna,3/0/0,0,0.jpg',
    'tiles/anna,3/1/1,0,1.jpg',
    'tiles/anna,3,ben,1/1/1,1,0.jpg',
    'tiles/ben,1/1/1,1,1.jpg',
    'tiles/cleo,2/1/1,0,0.jpg',
  ].forEach(put);
  ['photos/b1,ig.jpg', 'photos/b1,irl.jpg', 'photos/notes.txt'].forEach(put);
  const { tileSets, photos } = scanLocalMap(root);
  expect(tileSets).toEqual([
    {
      id: 'anna,3',
      name: 'Anna v3',
      ranges: { 0: { x0: 0, x1: 0, y0: 0, y1: 0 }, 1: { x0: 1, x1: 1, y0: 0, y1: 0 } },
      patches: [
        { folder: 'anna,3,ben,1', keys: ['1/0/1'] },
        { folder: 'ben,1', keys: ['1/1/1'] },
      ],
    },
  ]);
  expect(photos).toHaveLength(1);
  expect(photos[0].photos.map((p) => p.label)).toEqual(['In the game', 'Real life']);
});

it('lists a map kept in one file on the web, and skips notes it cannot use', () => {
  const note = { name: 'Real', archive: 'https://maps.test/a.pmtiles', top: [8, 127, 127], levels: 2, corner: [-5, 5], size: 10, pixels: 256, credit: 'Someone' }; // prettier-ignore
  put('tiles/real.json');
  writeFileSync(join(root, 'tiles/real.json'), JSON.stringify(note));
  writeFileSync(join(root, 'tiles/file.json'), JSON.stringify({ ...note, archive: 'file:///etc/passwd' }));
  writeFileSync(join(root, 'tiles/broken.json'), '{');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { tileSets } = scanLocalMap(root);
  expect(warn).toHaveBeenCalledOnce();
  warn.mockRestore();
  expect(tileSets).toEqual([
    {
      id: 'real',
      name: 'Real',
      ranges: { 0: { x0: 0, x1: 0, y0: 0, y1: 0 }, 1: { x0: 0, x1: 1, y0: 0, y1: 1 } },
      patches: [],
      grid: { corner: [-5, 5], size: 10, pixels: 256 },
      isGameMap: true,
      credit: 'Someone',
    },
  ]);
});

it('copes with no folders at all', () =>
  expect(scanLocalMap(root)).toEqual({ tileSets: [], photos: [], hasSurvey: false }));

it('spots the packaged copy, which has no tiles, and nothing else', () => {
  expect(['/dist', '/dist/', '/dist/index.html'].every(isPackagedCopy)).toBe(true);
  expect(['/', '/index.html', '/dist/other.js', '/src/dist/index.html'].some(isPackagedCopy)).toBe(false);
});
