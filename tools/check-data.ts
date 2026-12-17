// Checks the guide's data: ids, categories, sources, places and positions, on the drawn land and the real one.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { OVERVIEW, readSurvey } from '../src/adapters/survey/survey-files';
import { CATEGORIES, SOURCES } from '../src/data/catalogue';
import { AT_SEA } from '../src/data/corrections';
import { STATE_SCALE, stateFrame } from '../src/domain/state-frame';
import { SurveyedLand } from '../src/domain/surveyed-land';
import { buildWorldWithInteriors, places } from '../src/guide-data';
import { buildMeasuredGuide } from '../src/measured-guide';

/** Docks, bridges and moored boats reach this far out. Any further, and a pin on land is in the wrong place. */
const FARTHEST_OUT = 60;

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

// The real land, where a wrong position shows: nobody lives in the sea.
const file = (name: string) => readFileSync(new URL(`../public/survey/${name}`, import.meta.url));
const survey = readSurvey(
  JSON.parse(file('survey.json').toString()),
  OVERVIEW.map((name) => Uint8Array.from(inflateSync(file(`${name}.bin`)))),
);
const real = buildMeasuredGuide();
const measured = new SurveyedLand(survey, stateFrame, STATE_SCALE, real.places);
for (const pin of real.pins) {
  if (!pin.game) {
    problems.push(`${pin.id}: no game coordinates, so it can't be placed. Add it to MOVED in corrections.ts`);
    continue;
  }
  const shore = measured.shoreAt(pin.x, pin.y) / STATE_SCALE;
  const isOut = shore < -FARTHEST_OUT || (!!pin.interior && shore < -8);
  if (isOut && !pin.underwater && !AT_SEA.has(pin.id))
    problems.push(`${pin.id}: ${pin.name} is ${Math.round(-shore)} m out at sea`);
}
const rough = real.pins.filter((p) => p.approximate).length;

console.log(
  `${pins.length} pins, ${sites.length} enterable places, ${land.roads.length} roads, ${land.bridges.length} bridges`,
);
console.log(`${rough} pins only mark the right area, because no source gives the exact spot`);
console.log(`On the drawn map, ${adrift} land pins sit on islands too small to draw`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else console.log('No problems found.');
