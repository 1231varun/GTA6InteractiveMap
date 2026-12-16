// Writes dist/sw.js, which keeps the finished site on the visitor's device. Runs last, after every other file.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildServiceWorker, type BuiltFile } from './offline';

const out = fileURLToPath(new URL('../dist/', import.meta.url));
const files = readdirSync(out, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry): BuiltFile => {
    const full = join(entry.parentPath, entry.name);
    return { path: relative(out, full).split(sep).join('/'), content: readFileSync(full) };
  });
const worker = buildServiceWorker(files);
writeFileSync(join(out, 'sw.js'), worker);
console.log(`Offline copy ${/afterglow-(\w+)/.exec(worker)![1]}`);
