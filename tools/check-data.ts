// Checks the guide's data: ids, categories, sources, places and positions.
import { CATEGORIES, SOURCES } from '../src/data/catalogue';
import { buildWorldWithInteriors, places } from '../src/guide-data';

const { land, pins, sites } = buildWorldWithInteriors();
const problems: string[] = [];
const seen = new Set<string>();
let adrift = 0;

for (const pin of pins) {
  const report = (message: string) => problems.push(`${pin.id}: ${message}`);
  if (seen.has(pin.id)) report('duplicate id');
  seen.add(pin.id);
  if (!CATEGORIES[pin.cat]) report(`unknown category ${pin.cat}`);
  if (!places[pin.place]) report(`unknown place ${pin.place}`);
  for (const source of pin.sources)
    if (!SOURCES[source] && !source.startsWith('https://')) report(`unknown source ${source}`);
  if (!pin.imported && !pin.description) report('no description');
  if (!Number.isFinite(pin.x + pin.y)) report('no position');
  if (!pin.underwater && land.shoreAt(pin.x, pin.y) < 0) adrift++;
}

console.log(
  `${pins.length} pins, ${sites.length} enterable places, ${land.roads.length} roads, ${land.bridges.length} bridges`,
);
console.log(`${adrift} land pins sit on islands too small to draw`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else console.log('No problems found.');
