import type { Vec2 } from '../domain/geometry';
import type { Move } from '../domain/pins';
import { ENTRIES } from './entries';

/* Fixes to the written entries and the imported markers, found while checking them against newer guides. The
   positions below were checked on 17 December 2026 against GTAVIMap and Open GTA 6 Map (CC BY 4.0). */

/** The same thing listed twice: a written entry, and the imported marker that shows exactly where it is. */
export const SAME_AS: Record<string, string> = {
  'p-hallow': 'i1aefe32',
  'm-carcass': 'ie3c15d6',
  'm-belville': 'i47cf2cd',
  's-blackeagle': 'i261ea35',
  's-biffs': 'if1658d7',
  's-ironoak': 'ic5f3226',
  's-tequesta': 'i37820dc',
  's-gellhorn': 'i2667942',
  's-capri': 'i8753c9d',
  's-martez': 'icb84995',
  's-rusty': 'i6fadb9d',
  'l-crosstown': 'i38293e0',
  'l-rockcondo': 'i708b27c',
  'l-rockyard': 'i8ee8997',
  'l-rockcentral': 'iaf4c507',
  'l-salton': 'ibec8fb5',
  'l-balsero': 'i7e582ed',
  'l-tequesta': 'icb52f52',
  'l-vicedale': 'i1d67d2a',
  'l-cuba': 'if867eab',
  'l-decor': 'ia000cf9',
  'l-perle': 'i7e77a16',
  'a-15': 'i1276411',
  'a-16': 'i91831f6',
  'a-17': 'i3207a36',
  'a-19': 'id391293',
  'a-20': 'iacf8c20',
  'a-21': 'i5b6f5a7',
  'a-22': 'iddc608b',
  'a-23': 'iaa25536',
  'a-24': 'i453a242',
  'w-plunge': 'i6a35c70',
  'w-funfair': 'ifea8d8b',
  'y-bombazo': 'i8eca4d9',
  'y-blush': 'i980a308',
  'y-earweb': 'ie5572dd',
  'y-garnet': 'ibc77fba',
  'y-cateye': 'i4836a8c',
  'm-belpoint': 'ic6bc43e',
  'm-sos': 'i2457eec',
  'm-tower': 'i1f0c63e',
  'u-plane': 'i8ac631e',
  'u-heli': 'i5ce2b44',
  'u-cargo': 'i4585daa',
  'u-yacht': 'ie653fe5',
  'f-belville': 'ie584368',
  'f-cotton': 'ieaed20a',
  'f-rook': 'i7aee2c1',
  'f-russo2': 'idd1112d',
  'f-hailes': 'i1c69768',
  'f-janjak': 'i2299f55',
  'f-marbelle': 'i5d63b1d',
  'f-sneaker': 'i7e9cf31',
  'f-legendary': 'i078961f',
  'v-kitcar': 'if4db704',
  'v-wreck': 'iab9d2ea',
  'v-hogstars': 'i5188c63',
  'x-meditate1': 'i6f218cd',
  'x-meditate2': 'ibcba828',
  't-kolt': 'i694769d',
};

/**
 * The district guides name, where it isn't the one whose middle lies nearest to the pin.
 * Found on 19 December 2026, when several guides were read side by side for what each place pays.
 */
export const PLACED: Record<string, string> = {
  // Saber Shipping Facility and its safe. Four guides say Balsero, and so does our own text.
  ia346ceb: 'balsero',
  if9dc55b: 'balsero',
  // Palmis Liquor, the cigar front behind it and its safe are in La Perle.
  ida3b562: 'laperle',
  i2dcf27d: 'laperle',
  i4c50f9d: 'laperle',
  // The safe inside Lombank, Bayside.
  ie8ed408: 'bayside',
  // The safe at Slator Towing, which guides and the yard's own pin put in Salton.
  i736d510: 'salton',
  // Mill Station Radar Base. Two guides file it under Grassrivers, north of Watson Bay.
  i8bb4548: 'grassrivers',
};

const at = (x: number, y: number, place?: string): Move => ({ game: [x, y] as Vec2, place });

/** Where things really are, for entries that no marker covers or that were linked to the wrong one. */
export const MOVED: Record<string, Move> = {
  'g-lowpoint': at(-1311, 442, 'littlecuba'),
  // Outside the ice cream shop it belongs to, not in Crosstown.
  i9f82e4f: at(-4068, -2506, 'grassrivers'),
  'v-rsx': at(-546, 1467, 'bayside'),
  'v-banshee': at(-1632, -1751, 'southside'),
  'v-hellfire': at(-6962, 150, 'capri'),
  // Guns
  'g-huntsman': at(-3565, -4076),
  'g-swampbait': at(-3568, -4072),
  'g-nipper': at(-5552, -6722),
  'g-smuggler': at(-6115, -5917),
  'g-turnt': at(-7362, -703),
  'g-vatra': at(-7170, -2418),
  'g-soldier': at(-6631, -1719),
  'g-drugmule': at(-7469, -5336),
  'g-comshot': at(-2858, -6246),
  'g-gunnut': at(-2231, -5389),
  'g-m306': at(-2615, 1382),
  'g-kalinga': at(-2597, 1378),
  'g-hobo': at(-2516, -3614),
  'g-hunter': at(-4675, -3696, 'watson'),
  'g-cockroach': at(-954, -932),
  'g-clunker': at(-6529, 4361),
  'g-kolt': at(-6359, 4313),
  'g-donnie': at(-2689, -6053),
  'g-convict': at(-4975, 2000, 'prison'),
  'g-stoner': at(-2810, 4509),
  'g-hostile': at(-4923, -2520),
  'g-zodiac': at(1797, 606),
  'g-quarter': at(119, 359, 'waxman'),
  'g-couch': at(-6458, 3680),
  'g-satan': at(-6345, 4374, 'gellhorn'),
  'g-hyde': at(-2490, 9120),
  'g-type9': at(-2407, 1184),
  // Loot
  'c-hamletwh': at(-1842, -2886),
  'c-scoop': at(883, -353),
  'c-tank': at(-6760, -6480),
  'c-impound': at(-2668, -3594),
  'f-russo3': at(-5644, -1604),
  // Cards, scans and magazines
  'k-powers': at(-5363, 3473),
  'w-poodle': at(-2777, -6145),
  'w-labrador': at(-1874, -5339),
  'y-jason': at(-2353, -5521),
  'y-remote': at(-6255, -6505),
  'y-orca': at(-6313, -6540),
  'y-starlet': at(-5347, 3455),
  // Cars
  'v-penumbra': at(552, 1280),
  'v-lustrous': at(878, 1283),
  'v-goldrush': at(1997, 813, 'ocean'),
  'v-dubsta': at(590, 467),
  'v-thraxtrailer': at(-3069, -3542),
  'v-vitello': at(648, 3772),
  'v-growler': at(-986, 1376),
  'v-elegy': at(-6739, 2498),
  'v-pixel': at(-6961, -121),
  'v-infernus': at(-834, 783),
  'v-bobcat': at(-5880, 5237),
  'v-pizza': at(-3030, -6553),
  // Places and things to do
  'x-jump': at(-3722, -7005, 'abismo'),
  'x-ambrace': at(-2967, 4721),
  'x-boone': at(-3118, -3378),
  'h-jason': at(-2356, -5530),
  'h-starlet': at(-5354, 3461),
  'h-yhotel': at(1990, 1584),
  'h-bayside': at(-480, 1219),
  'r-vbh': at(1026, 2080),
  'r-southside': at(-1677, -2267),
  'r-rockridge': at(-1086, 942),
  'r-belville': at(-1411, 2877),
  'r-vbpd': at(1501, 414),
  'r-gellhorn': at(-6210, 3055),
  'r-ambrosia': at(-2841, 4255),
  'r-hamlet': at(-2646, -3529),
  'r-saltonfire': at(-1550, 99),
  'q-vcia': at(-2155, -729),
  'q-milezero': at(-6955, -6400),
  'q-watson': at(-5910, -2472, 'bobcat'),
  'q-wildhog': at(-7332, 3250, 'gellhorn'),
  'q-brian': at(-2557, -5856),
  'o-ocean': at(1952, 640),
  'o-mall': at(-560, 4069),
  'o-megamundo': at(-475, -300),
  'o-refinery': at(-2781, 3973),
  // No source gives these exactly, so they sit in the area their directions describe.
  't-swampboat': { ...at(-3100, -5000), approximate: true },
  // The only ship lying out in Leonida Bay on the game's map.
  'f-gabriella': { ...at(-6452, -4302), approximate: true },
  'w-noflush': { ...at(1702, -143), approximate: true },
  'a-hamlettow': { ...at(-2990, -3545), approximate: true },
  'c-airbase': { ...at(-4456, -6927), approximate: true },
  n9c8c36c: { ...at(-6426, 2700), approximate: true },
  n1c21e9c: { ...at(-6779, 3957), approximate: true },
  n52c4f65: { ...at(1852, 175), approximate: true },
  nacffe5b: { ...at(-5440, 3560), approximate: true },
  ne2d07e2: { ...at(-700, 1000), approximate: true },
};

/**
 * Entries that repeat a marker with fuller details, or that several newer guides contradict. Lucia's apartment is
 * the same flat as Bayside Apartments 201.
 */
const DROPPED: ReadonlySet<string> = new Set([
  'k-daisy',
  'k-pierce',
  'k-morgan',
  'k-garcia',
  'k-lupin',
  'k-miles',
  'k-red',
  'k-spears',
  'k-sam',
  'k-staks',
  'k-taurua',
  'n-dorado',
  'y-watch',
  'y-alcazar',
  'o-rideout',
  'x-hoop',
  'h-lucia',
]);

/** Really out at sea: on a boat, on the sea floor or a light on a reef. */
export const AT_SEA: ReadonlySet<string> = new Set(['ne3b0f25', 'n16b448e', 'nef8f8ef', 'n383db6c']);

/** Animals to study with binoculars, which an older guide took for WAiNK scans. */
const ANIMALS: ReadonlySet<string> = new Set(['w-poodle', 'w-labrador']);

/** The written entries with those two fixes made. */
export const WRITTEN = ENTRIES.filter((e) => !DROPPED.has(e.id)).map((e) =>
  ANIMALS.has(e.id) ? { ...e, cat: 'egg' as const, label: 'Animal to study' } : e,
);
