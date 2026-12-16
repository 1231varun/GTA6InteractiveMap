import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ARCHIVE = /^(\w+)\.json$/;

/** tiles/<id>.json: a map kept in one PMTiles file on the web, to measure from. */
export interface ArchiveNote {
  name: string;
  /** Address of the .pmtiles file. */
  archive: string;
  /** The tile in the file that shows the whole square: level, column, row. */
  top: [z: number, x: number, y: number];
  levels: number;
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
      console.warn(`tiles/${file} couldn't be read, so it's left out`);
    }
  }
  return notes;
}
