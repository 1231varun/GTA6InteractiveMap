/* Fetches one level of a map described in tiles/<id>.json, ready for build-survey.ts (macOS only, for sips).
   npx tsx tools/survey/get-tiles.ts <id> <level> <folder> */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TileArchive, readFrom } from '../pmtiles';
import { readArchiveNotes } from '../vite-local-map';

const [id, levelText, folder] = process.argv.slice(2);
const level = Number(levelText);
const note = readArchiveNotes(process.cwd()).get(id);
if (!note || !folder || !(level >= 0)) throw new Error('Usage: get-tiles.ts <id> <level> <folder>');

const across = 2 ** level;
const archive = new TileArchive(readFrom(note.archive));
const pictures = join(folder, 'jpg');
mkdirSync(pictures, { recursive: true });
/** The same picture is used again and again at sea, so each is kept once under its own fingerprint. */
const index = new Array<string>(across * across).fill('');
let next = 0;
let bytes = 0;

async function work() {
  for (let i = next++; i < index.length; i = next++) {
    const [x, y] = [i % across, Math.floor(i / across)];
    for (let attempt = 0; ; attempt++)
      try {
        const [z, left, top] = note!.top;
        const picture = await archive.tile(z + level, left * across + x, top * across + y);
        if (!picture) throw new Error(`Tile ${x},${y} is missing`);
        const name = createHash('sha1').update(picture).digest('hex').slice(0, 12);
        index[i] = name;
        const file = join(pictures, `${name}.jpg`);
        if (!existsSync(file)) {
          writeFileSync(file, picture);
          bytes += picture.length;
        }
        break;
      } catch (error) {
        if (attempt === 4) throw error;
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      }
  }
}
// A handful at a time is plenty, and easy on the server.
await Promise.all(Array.from({ length: 6 }, work));

const files = readdirSync(pictures);
for (let i = 0; i < files.length; i += 300)
  execFileSync('sips', ['-s', 'format', 'bmp', ...files.slice(i, i + 300).map((f) => join(pictures, f)), '--out', folder], { stdio: 'ignore' }); // prettier-ignore
rmSync(pictures, { recursive: true });
writeFileSync(join(folder, 'index.json'), JSON.stringify(index));
console.log(`level ${level}: ${files.length} pictures, ${(bytes / 1e6).toFixed(1)} MB`);
