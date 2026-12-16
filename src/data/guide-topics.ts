import type { Category } from '../domain/pins';

export interface GuideTopic {
  /** The page's address, under guides/. */
  slug: string;
  categories: Category[];
  /** Short name, for links. */
  name: string;
  /** What people would type into a search. `n` is how many entries have written details. */
  title: (n: number) => string;
  heading: string;
  intro: string;
  /** How it works, for topics that need explaining first. */
  how?: string[];
}

/** One guide page each. Only categories with written entries get a page: a list of names helps nobody. */
export const GUIDE_TOPICS: GuideTopic[] = [
  {
    slug: 'named-guns',
    categories: ['gun'],
    name: 'Named guns',
    title: (n) => `GTA 6 named gun locations: ${n} guns, step by step`,
    heading: 'GTA 6 named gun locations',
    intro:
      'Named guns are one-off versions of ordinary weapons, hidden around Leonida. Each one below has its location, the steps to reach it and anything you need to bring.',
  },
  {
    slug: 'safe-codes',
    categories: ['safe'],
    name: 'Safe codes',
    title: () => 'GTA 6 safe codes, bunker codes and keypad doors',
    heading: 'GTA 6 safe codes and locations',
    intro:
      'Every safe, bunker and keypad code in the guide, in one table. Below it are the safes and bunkers with directions, including the President Russo bunker trail.',
  },
  {
    slug: 'rare-cars',
    categories: ['car'],
    name: 'Rare cars',
    title: (n) => `GTA 6 rare car locations: where to find ${n} vehicles`,
    heading: 'GTA 6 rare car locations',
    intro:
      'Where to find rare and one-off vehicles, how to get past the guards and gates around them, and what registering one costs when a guide gives the price.',
  },
  {
    slug: 'collectible-cards',
    categories: ['card'],
    name: 'Collectible cards',
    title: (n) => `GTA 6 collectible card locations: ${n} with directions`,
    heading: 'GTA 6 collectible card locations',
    intro:
      'Cards are tucked away inside homes, garages and workplaces all over the state. These have directions to the exact room. Cards still count towards your collection after you sell them.',
  },
  {
    slug: 'banks-and-jewelry-stores',
    categories: ['bank', 'jewel'],
    name: 'Banks and jewelry stores',
    title: () => 'GTA 6 banks and jewelry stores: locations and payouts',
    heading: 'GTA 6 bank and jewelry store locations',
    intro:
      'Which banks and jewelry stores you can rob, how tight the security is and how much players have taken from each. The payouts are ranges from published guides, so yours may differ.',
  },
  {
    slug: 'gang-stash-houses',
    categories: ['stash'],
    name: 'Gang stash houses',
    title: (n) => `GTA 6 gang stash houses: ${n} locations and payouts`,
    heading: 'GTA 6 gang stash house locations',
    intro:
      'Stash houses hold gang cash and goods behind armed guards. These entries cover where they are, what to expect inside and the best recorded takes.',
  },
  {
    slug: 'towable-atms',
    categories: ['atm'],
    name: 'Towable ATMs',
    title: () => 'GTA 6 ATM robbery: where to find ATMs you can tow',
    heading: 'GTA 6 towable ATM locations',
    intro:
      'Some ATMs can be pulled out of the wall with a tow truck. Start with the truck itself, then work through the machines players have had the best results with.',
  },
  {
    slug: 'kitty-litter-labs',
    categories: ['lab'],
    name: 'Kitty Litter labs',
    title: () => 'GTA 6 Kitty Litter lab locations in Vice City',
    heading: 'GTA 6 Kitty Litter lab locations',
    intro:
      'Kitty Litter labs hide behind shutters, in lockups and in ordinary flats. These are the landmarks to look for around each one.',
  },
  {
    slug: 'fences-and-pawn-shops',
    categories: ['fence'],
    name: 'Fences and pawn shops',
    title: () => 'GTA 6 fences and pawn shops: where to sell loot',
    heading: 'GTA 6 fence and pawn shop locations',
    intro:
      'Where to turn stolen goods into cash. Some buyers specialise: one takes jewelry, another takes cards, doubloons and meteorites.',
  },
  {
    slug: 'gun-shops',
    categories: ['shopgun'],
    name: 'Gun shops',
    title: () => 'GTA 6 gun shop locations, stock and prices',
    heading: 'GTA 6 gun shop locations',
    intro: 'Gun shops and the special weapons each one sells, with prices where a guide lists them.',
  },
  {
    slug: 'heavy-weapons',
    categories: ['cache'],
    name: 'Heavy weapons and caches',
    title: () => 'GTA 6 weapon caches: free heavy weapons and where to look',
    heading: 'GTA 6 heavy weapon and cache locations',
    intro:
      'Places where powerful weapons are simply lying around, some guarded and some not. Check what each one needs before you set off.',
  },
  {
    slug: 'waink-scans',
    categories: ['scan'],
    name: 'WAiNK scans',
    title: (n) => `GTA 6 WAiNK scan locations: ${n} landmarks to scan`,
    heading: 'GTA 6 WAiNK scan locations',
    intro:
      'Landmarks, murals and oddities you can scan for your collection. Each entry tells you where to stand and what to look for.',
  },
  {
    slug: 'styles-books-magazines',
    categories: ['style'],
    name: 'Styles, books and magazines',
    title: () => 'GTA 6 style magazines and books: locations',
    heading: 'GTA 6 style magazine and book locations',
    intro:
      'Magazines unlock new hair and makeup once you scan them, and books can be read where you find them. Most sit in bedrooms, bathrooms and back offices.',
  },
  {
    slug: 'meteorite-chunks',
    categories: ['meteor'],
    name: 'Meteorite chunks',
    title: () => 'GTA 6 meteorite chunk locations',
    heading: 'GTA 6 meteorite chunk locations',
    intro:
      'Meteorite chunks turn up on beaches, under piers and in flooded caves. They glow at night, so the open-air ones are easier to spot after dark.',
  },
  {
    slug: 'cocaine-flamingos',
    categories: ['flamingo'],
    name: 'Cocaine flamingos',
    title: () => 'GTA 6 cocaine flamingo locations',
    heading: 'GTA 6 cocaine flamingo locations',
    intro:
      'Garden flamingos with something hidden inside. Here are the ones with clear directions, and how many more the map marks in each area.',
  },
  {
    slug: 'underwater-finds',
    categories: ['dive'],
    name: 'Underwater finds',
    title: () => 'GTA 6 underwater locations: plane, ship and yacht wrecks',
    heading: 'GTA 6 underwater locations',
    intro:
      'Sunken planes, ships and other finds beneath the waves. Nearly all of them need a boat, and the deeper ones need a good supply of air.',
  },
  {
    slug: 'shipwrecks',
    categories: ['treasure'],
    name: "Kenton's shipwrecks",
    title: () => "GTA 6 shipwreck locations: all 41 of Kenton's relics",
    heading: "GTA 6 shipwrecks: Kenton's treasure locations",
    intro:
      "Every wreck and dive site in Kenton's treasure hunt, with all 41 relics. For each one you get the distance and direction from the middle of the site, and what to look for when you're close.",
    how: [
      'Finish Island Dreams, an early Jason mission. It introduces Kenton Rees, who runs the boat charter on Key Lento.',
      'Wait for him to get in touch. Purple search areas then appear on the map, out at sea.',
      'Take the scuba gear from the back of his yellow boat or the dock. It comes with the metal detector.',
      'Stop inside a search area, dive, and sweep with the detector. Follow its green light to each find.',
      'Some finds are in buried chests. Hold both triggers and tap X (A on Xbox) to pull the chest free, then open it.',
      "Sell your finds at the counter in Kenton's shop. Guides report $200 for each relic.",
      "You need five of the seven sets for 100%. Nuestra Señora del Ocio is the practice wreck and isn't one of them.",
    ],
  },
  {
    slug: 'activities',
    categories: ['fun'],
    name: 'Activities and stunts',
    title: () => 'GTA 6 activities: shooting ranges, stunts and more',
    heading: 'GTA 6 activity and stunt locations',
    intro:
      'Things to do between jobs, from shooting ranges and stunt jumps to the quiet spots where you can meditate.',
  },
];

/** The address and search title for each region in regions.ts, in the same order. */
export const REGION_PAGES: { slug: string; title: string }[] = [
  { slug: 'leonida-keys', title: 'GTA 6 Leonida Keys map: guns, loot and collectibles' },
  { slug: 'vice-city', title: 'GTA 6 Vice City map: guns, loot and collectibles' },
  { slug: 'hamlet', title: 'GTA 6 Hamlet and Pelican Valley locations' },
  { slug: 'grassrivers', title: 'GTA 6 Grassrivers map: swamp guns and loot' },
  { slug: 'capri', title: 'GTA 6 Capri and Belpoint Island locations' },
  { slug: 'port-gellhorn', title: 'GTA 6 Port Gellhorn map: guns, loot and more' },
  { slug: 'ambrosia', title: 'GTA 6 Ambrosia and Lake Leonida locations' },
  { slug: 'leonard-county', title: 'GTA 6 Leonard County and east coast locations' },
  { slug: 'mount-kalaga', title: 'GTA 6 Mount Kalaga map: guns, loot and more' },
];
