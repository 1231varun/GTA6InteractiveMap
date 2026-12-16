import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { readArchiveNotes } from './archive-notes';

it('reads notes about maps on the web, and skips ones it cannot use', () => {
  const root = mkdtempSync(join(tmpdir(), 'afterglow-'));
  mkdirSync(join(root, 'tiles'));
  const note = { name: 'Real', archive: 'https://maps.test/a.pmtiles', top: [8, 127, 127], levels: 2 };
  writeFileSync(join(root, 'tiles/real.json'), JSON.stringify(note));
  writeFileSync(join(root, 'tiles/file.json'), JSON.stringify({ ...note, archive: 'file:///etc/passwd' }));
  writeFileSync(join(root, 'tiles/broken.json'), '{');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect([...readArchiveNotes(root)]).toEqual([['real', note]]);
  expect(warn).toHaveBeenCalledOnce();
  warn.mockRestore();
  rmSync(root, { recursive: true });
  expect(readArchiveNotes(root).size).toBe(0);
});
