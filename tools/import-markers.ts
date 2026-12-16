// Turns GTAVIMap's marker files into src/data/markers.json.
//   npm run data:import -- <folder with en.json and data/*.json>
//
// Keeps marker names, categories, positions and door codes. It skips that
// site's descriptions, screenshots and map imagery, and any marker it hides.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ENTRIES } from '../src/data/entries';
import { projection } from '../src/guide-data';

interface Marker {
  id: string;
  cat: string;
  label: string;
  name: string;
  X: number;
  Y: number;
  low: 0 | 1;
  code: string;
}
const fit = (X: number, Y: number) => projection.toMap([X, Y]);
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: npm run data:import -- <folder>');
  process.exit(1);
}
const L = readJson(join(dir, 'en.json'));
const nameOf = (k: string): string => (L[`base.${k}.name`] || '').trim();

// Their category key → [Saltline category, label]
const RULES: [RegExp, string, string | ((set: string) => string)][] = [
  [/^native_cards_/, 'card', (n) => `${n} card`],
  [/^native_waink_landmarks/, 'scan', 'Landmark scan'],
  [/^native_waink_curiosities/, 'scan', 'Curiosity scan'],
  [/^native_waink_sculptures/, 'scan', 'Sculpture scan'],
  [/^native_waink_peewees/, 'scan', 'Peewees billboard'],
  [/^native_waink_no_flusher/, 'scan', 'No Flusher tag'],
  [/ahol_street_art/, 'art', 'Ahol street art'],
  [/1010_murals/, 'art', '1010 mural'],
  [/cocaine_flamingos/, 'flamingo', 'Cocaine flamingo'],
  [/meteorites/, 'meteor', 'Meteorite chunk'],
  [/underwater_discoveries/, 'dive', 'Underwater discovery'],
  [/kentons_treasures/, 'treasure', "Kenton's dive site"],
  [/kenton_relics/, 'treasure', "Kenton's relic"],
  [/doubloons/, 'treasure', 'Doubloon'],
  [/book_swaps/, 'style', 'Book swap'],
  [/reading_collectibles/, 'style', 'Magazine, book or comic'],
  [/style_magazines/, 'style', 'Style magazine'],
  [/tattoo_magazines/, 'style', 'Tattoo magazine'],
  [/luxury_watches/, 'watch', 'Luxury watch'],
  [/scoop_containers/, 'scoop', 'SCOOP container'],
  [/meditations/, 'fun', 'Meditation spot'],
  [/unique_playlists/, 'fun', 'Unique playlist'],
  [/shooting_ranges/, 'fun', 'Shooting range'],
  [/gyms/, 'fun', 'Gym'],
  [/wyman_cars/, 'car', "Wyman's car"],
  [/standout_vehicles|vehicle_spawns/, 'car', 'Standout vehicle'],
  [/vehicle_model/, 'car', 'Ocelot Jugular'],
  [
    /easter_eggs|portal|ufo|presidential|crab_research|skunk|moreau_myst|ghost_cat|kirk_effigy/,
    'egg',
    'Easter egg',
  ],
  [/keypad_doors/, 'safe', 'Keypad door'],
  [/keypad_safes/, 'safe', 'Safe'],
  [/atm_towables/, 'atm', 'Towable ATM'],
  [/world_atms/, 'cash', 'ATM'],
  [/^big_banks$/, 'bank', 'Big bank'],
  [/banks$/, 'bank', 'Bank'],
  [/payday/, 'bank', 'Payday loan store'],
  [/high_end_jewelry/, 'jewel', 'High-end jewelry store'],
  [/jewelry/, 'jewel', 'Jewelry store'],
  [/pawn_shops/, 'fence', 'Pawn shop'],
  [/_dropoff$/, 'fence', 'Drop-off'],
  [/^contacts$/, 'fence', 'Contact'],
  [/convenience_stores/, 'store', 'Convenience store'],
  [/liquor_stores/, 'store', 'Liquor store'],
  [/fast_food/, 'store', 'Fast food'],
  [/^criminals|^native_operation_/, 'stash', 'Illegal operation'],
  [/kitty_litter/, 'lab', 'Kitty Litter lab'],
  [/gun_stores/, 'shopgun', 'Gun shop'],
  [/^random_encounter/, 'event', 'Random event'],
  [/stunt_jumps/, 'jump', 'Stunt jump'],
  [/base_jumps/, 'jump', 'BASE jump'],
  [/knife_flights/, 'flight', 'Knife flight'],
  [/under_bridges/, 'flight', 'Under the bridge'],
  [/racing|animal_crackers|hit_n_run|drones/, 'race', 'Race'],
  [/basketball/, 'game', 'Basketball hoop'],
  [/pool_tables/, 'game', 'Pool table'],
  [/arcade/, 'game', 'Arcade machine'],
  [/minigolf/, 'game', 'Mini golf'],
  [/golf_courses/, 'game', 'Golf course'],
  [/fishing/, 'fish', 'Fishing spot'],
  [/region_bars/, 'food', 'Bar'],
  [/juice/, 'food', 'Juice bar'],
  [/cafes/, 'food', 'Cafe or takeout'],
  [/kiosks/, 'food', 'Food kiosk'],
  [/street_food/, 'food', 'Food truck'],
  [/region_clubs/, 'sight', 'Club'],
  [/hair_beauty/, 'shop', 'Hair and beauty'],
  [/tattoos/, 'shop', 'Tattoo parlor'],
  [/electronics/, 'shop', 'Electronics'],
  [/sportswear/, 'shop', 'Sportswear shop'],
  [/footwear/, 'shop', 'Shoe shop'],
  [/souvenir/, 'shop', 'Souvenir and swimwear shop'],
  [/formal/, 'shop', 'Formal wear'],
  [/thrift/, 'shop', 'Thrift store'],
  [/casual/, 'shop', 'Street clothes'],
  [/^native_shops/, 'shop', 'Shop'],
  [/gas_stations/, 'garage', 'Gas station'],
  [/mod_shops/, 'garage', 'Mod shop'],
  [/pay_n_spray/, 'garage', "Pay 'n' Spray"],
  [/car_washes/, 'garage', 'Car wash'],
  [/electric_chargers/, 'garage', 'EV charger'],
  [/rental_vehicles/, 'garage', 'Vehicle rental'],
  [/garages$/, 'home', 'Garage'],
  [/train_stations/, 'travel', 'Train station'],
  [/ferry/, 'travel', 'Ferry terminal'],
];
/** Hair shops that only cut hair, according to their own signs. */
const BARBERS = /P[eé]rez|Crosstown Cutz|Clip & Fade|Kurt's/;
/** One shop can be listed under several kinds of clothes. */
const CLOTHES = /Sportswear|Shoe|Souvenir|Formal|Thrift|Street clothes/;
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|a)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const raw: Marker[] = [];
const unknown = new Set<string>();
for (const f of readdirSync(join(dir, 'data'))
  .filter((f) => f.startsWith('native-'))
  .sort())
  for (const c of readJson(join(dir, 'data', f))) {
    const rule = RULES.find(([re]) => re.test(c.key));
    if (!rule) {
      unknown.add(c.key);
      continue;
    }
    const set = nameOf(c.key),
      label = typeof rule[2] === 'function' ? rule[2](set) : rule[2];
    for (const m of c.markers) {
      if (m.hidden) continue;
      let name = rule[1] === 'event' ? set : nameOf(m.key);
      if (/^(safe|scoop container|fragment)$/i.test(name) || norm(name) === norm(label)) name = '';
      raw.push({
        id: 'i' + createHash('sha1').update(m.key).digest('hex').slice(0, 7),
        cat: rule[1],
        label: label === 'Hair and beauty' && BARBERS.test(name) ? 'Barber' : label,
        name,
        X: Math.round(m.x),
        Y: Math.round(m.y),
        low: m.z < -1 ? 1 : 0,
        code: m.doorCode || '',
      });
    }
  }
if (unknown.size) console.log('Skipped categories:', [...unknown].join(', '));

// Drop exact repeats, then link markers to hand-written pins by name.
const seen = new Set<string>();
let list = raw.filter((m) => {
  const kind = CLOTHES.test(m.label) ? 'Clothes' : m.label.replace('High-end jewelry', 'Jewelry').replace('Big bank', 'Bank').replace('Juice bar', 'Cafe or takeout'); // prettier-ignore
  const k = `${m.cat}|${kind}|${Math.round(m.X / 4)}|${Math.round(m.Y / 4)}`;
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});
const FAMILY: Record<string, string[]> = {
  stash: ['stash', 'egg'],
  safe: ['safe', 'stash', 'egg', 'jewel'],
  cache: ['stash', 'scoop', 'scan'],
  home: ['home'],
  sight: ['sight', 'food', 'scan', 'race', 'stash'],
  fun: ['fun', 'race', 'game', 'jump'],
  bank: ['bank'],
  car: ['car'],
  fence: ['fence'],
  lab: [],
  gun: [],
  atm: [],
  style: ['style', 'watch'],
  dive: ['dive', 'treasure'],
};
const ALIAS: Record<string, string | null> = {
  'h-jason': null,
  'u-kenton': 'islanddreams boatcharter',
  'o-anchor': 'rusty anchor',
  'c-tower': 'badger r d tower',
  'c-carrier': 'leonida carrier warehouse',
  'f-russo1': 'friends of freedom memorial',
  'f-russo2': 'sharktooth island bunker',
  'f-carter': 'carter mining boathouse safe',
  'f-janjak': 'janjak s garage',
  't-casa': 'casa guardia',
  't-final': 'biker hideout',
  't-m7': 'weed grow',
  't-irons': 'irons building supply',
  't-slator': 'slator towing inc',
  'g-w22': 'fishing shacks',
  'g-crabshack': 'boathouse',
  'g-akulus': 'sunrise rv park',
  'g-laird': 'manatee motel',
  'g-polilla': 'palmer fishing warehouse',
  'g-vfg1': 'watson bay safehouse',
  'g-shortstraw': 'hog stars garage',
  'g-kvga': 'irons building supply',
  'g-throttler': 'farm fix meth lab',
  'g-gutterball': 'kingpin bowling',
  'g-scrapper': 'la cascara motel',
  'g-junevatra': 'june warehouse',
  'g-mgkz': 'nova auto junkyard',
  'g-fra': 'casa guardia',
  'g-s4s': 'sound4sound studio',
  'g-gbvf5': 'saber shipping facility',
  'g-es18': 'saber shipping yard',
  'g-w10': 'la perle trap house',
  'g-chronic': 'industrial weed grow',
  'g-heathen': 'vespucci mansion',
  'g-explorer': 'selkie hole',
  'g-ridefree': 'biker hideout',
  'g-type9': 'griffin shooting range',
  'x-griffin': 'griffin shooting range',
  'x-boone': 'elimination races',
  'x-raceway': 'superbike races',
  'x-dino': 'dino golf',
  'g-bat': 'dino golf',
  'm-selkie': 'selkie hole',
  'n-tyrone': 'tyrone',
  'n-yasmani': 'yasmani',
  'n-dunk': 'dunk s trailer',
  'm-carcass': 'abismo key carcass',
  'p-hallow': 'halloween house',
  'g-eris': 'illegal goods store',
  'f-hailes': 'mount hailes golf course',
  'g-zodiac': null,
};
const links: Record<string, number[]> = {},
  used = new Set<string>();
for (const p of ENTRIES) {
  const alias = ALIAS[p.id];
  if (alias === null) continue;
  const want = alias || norm(p.name.replace(/^ATM .*/, '').replace(/^(Fleeca|Lombank), /, '$1 '));
  if (want.length < 4) continue;
  const fam = FAMILY[p.cat] || [p.cat];
  const hits = list.filter(
    (m) =>
      m.name &&
      (alias
        ? norm(m.name) === want || norm(m.name).startsWith(want + ' ')
        : fam.includes(m.cat) &&
          (norm(m.name) === want ||
            norm(m.name.replace(/ - [^-]+$/, '')) === want ||
            (want.length > 8 && norm(m.name).includes(want)))),
  );
  if (!hits.length) continue;
  const dist = (m: Marker) => {
    const [x, y] = fit(m.X, m.Y);
    return Math.hypot(x - p.x, y - p.y);
  };
  hits.sort((a, b) => dist(a) - dist(b));
  const h = hits[0];
  // Cards and magazines come in several versions. A long jump means the wrong one matched.
  if (['card', 'style'].includes(p.cat) && dist(h) > 140) continue;
  links[p.id] = [h.X, h.Y];
  if (fam.includes(h.cat) && h.cat === p.cat) used.add(h.id);
}
list = list.filter((m) => !used.has(m.id));

type Row = (string | number)[];
const groups = new Map<string, { c: string; l: string; m: Row[] }>();
for (const m of list) {
  const k = `${m.cat}|${m.label}`;
  if (!groups.has(k)) groups.set(k, { c: m.cat, l: m.label, m: [] });
  const row: Row = [m.id, m.X, m.Y, m.name || 0];
  if (m.low || m.code) row.push(m.low);
  if (m.code) row.push(m.code);
  groups.get(k)!.m.push(row);
}
const out = JSON.stringify({
  source: 'GTAVIMap by jeanropke',
  url: 'https://jeanropke.github.io/GTAVIMap/',
  links,
  groups: [...groups.values()],
});
writeFileSync(new URL('../src/data/markers.json', import.meta.url), out);
const ids = list.map((m) => m.id);
const by: Record<string, number> = {};
for (const m of list) by[m.cat] = (by[m.cat] || 0) + 1;
console.log(
  `${raw.length} read, ${list.length} new pins, ${Object.keys(links).length} existing pins given real positions, ${(out.length / 1024).toFixed(0)} KB, duplicate ids: ${ids.length - new Set(ids).size}`,
);
console.log(by);
const far = ENTRIES.filter((p) => links[p.id])
  .map((p) => {
    const [x, y] = fit(links[p.id][0], links[p.id][1]);
    return [p.id, Math.round(Math.hypot(x - p.x, y - p.y))] as const;
  })
  .filter((r) => r[1] > 45);
console.log(
  'Linked pins that moved furthest:',
  far
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map((r) => r.join(' '))
    .join(', '),
);
console.log(
  'Not linked:',
  ENTRIES.filter((p) => !links[p.id])
    .map((p) => p.id)
    .join(' '),
);
