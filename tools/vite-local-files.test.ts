import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { isPackagedCopy, scanLocalFiles } from './vite-local-files';

let root: string;
const put = (path: string) => {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), '');
};
beforeEach(() => void (root = mkdtempSync(join(tmpdir(), 'afterglow-'))));
afterEach(() => rmSync(root, { recursive: true }));

it('finds photo pairs and the measured land', () => {
  ['photos/b1,ig.jpg', 'photos/b1,irl.jpg', 'photos/notes.txt', 'survey/survey.json'].forEach(put);
  const { photos, hasSurvey } = scanLocalFiles(root);
  expect(photos).toHaveLength(1);
  expect(photos[0].photos.map((p) => p.label)).toEqual(['In the game', 'Real life']);
  expect(hasSurvey).toBe(true);
});

it('copes with no folders at all', () =>
  expect(scanLocalFiles(root)).toEqual({ photos: [], hasSurvey: false }));

it('spots the packaged copy, which has no survey, and nothing else', () => {
  expect(['/dist', '/dist/', '/dist/index.html'].every(isPackagedCopy)).toBe(true);
  expect(['/', '/index.html', '/dist/other.js', '/src/dist/index.html'].some(isPackagedCopy)).toBe(false);
});
