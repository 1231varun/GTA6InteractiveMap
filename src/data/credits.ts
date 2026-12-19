import { IMPORT_SOURCE } from '../domain/pins';
import { SOURCES } from './catalogue';
import { CHAPTER_SOURCES } from './chapters';
import { ALL_SOURCES } from './details';
import { LOOT_SOURCES } from './loot';
import { siteName } from './sites';

export interface Credit {
  name: string;
  url: string;
  by: string;
  /** What we use it for. */
  use: string;
  terms: string;
}

/** Other people's work that visitors receive as part of the site. */
export const CREDITS: Credit[] = [
  {
    name: 'three.js',
    url: 'https://threejs.org/',
    by: 'mrdoob and the three.js authors',
    use: 'Draws the map in 2D and 3D.',
    terms: 'MIT License. Full text below.',
  },
  {
    name: 'Sofia Sans Extra Condensed',
    url: 'https://github.com/lettersoup/Sofia-Sans',
    by: 'The Sofia Sans Project Authors, packaged by Fontsource',
    use: 'The lettering for headings and place names.',
    terms: 'SIL Open Font License 1.1. Full text below.',
  },
  {
    name: 'GTAVIMap',
    url: SOURCES[IMPORT_SOURCE][1],
    by: 'jeanropke',
    use: "Names, categories, positions and door codes for most of the pins. The shape of the land was measured from its tiles of the game's map. The tiles themselves and its code aren't used.",
    terms: "The site allows its collected data to be reused, subject to the rights of the game's owners.",
  },
  {
    name: 'Open GTA 6 Map',
    url: 'https://github.com/fbritoferreira/gta6',
    by: 'fbritoferreira and contributors',
    use: 'Positions of about 100 safes, containers and named guns, and facts about many more. Positions are rounded to the metre, and the text is rewritten in our own words.',
    terms:
      'Map data from Open GTA 6 Map (fbritoferreira), CC BY 4.0: https://creativecommons.org/licenses/by/4.0/',
  },
  {
    name: 'GTA VI Landmarks Data',
    url: 'https://map.gtadb.org/',
    by: 'GTADB',
    use: 'Positions of towers, lighthouses, stadiums, airfields, fire stations and dealers. Positions are rounded to the metre, and the text is our own.',
    terms: 'CC BY 4.0: https://creativecommons.org/licenses/by/4.0/',
  },
  {
    name: 'gta6map',
    url: 'https://github.com/gta6map/gta6map.github.io',
    by: 'the gta6map contributors',
    use: 'The idea for the small, steady pins.',
    terms: 'Released by its contributors as public domain.',
  },
];

/** Everyone whose published guides the entries are based on, one link for each site. */
export const GUIDE_SOURCES = [
  ...new Map(
    [
      ...Object.values(SOURCES).map(([, url]) => url),
      ...ALL_SOURCES,
      ...CHAPTER_SOURCES,
      ...LOOT_SOURCES,
    ].map((url) => [siteName(url), { name: siteName(url), url: new URL('/', url).href }]),
  ).values(),
]
  .filter(({ name }) => !name.includes('jeanropke'))
  .sort((a, b) => a.name.localeCompare(b.name));
