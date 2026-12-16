import { IMPORT_SOURCE } from '../domain/pins';
import { SOURCES } from './catalogue';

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
    use: 'Names, categories, positions and door codes for most of the pins. None of its code, pictures or map images are used.',
    terms: "The site allows its collected data to be reused, subject to the rights of the game's owners.",
  },
  {
    name: 'gta6map',
    url: 'https://github.com/gta6map/gta6map.github.io',
    by: 'the gta6map contributors',
    use: 'The tile format for optional local maps, and the idea for the small, steady pins.',
    terms: 'Released by its contributors as public domain.',
  },
];

/** Everyone whose published guides the written entries are based on. */
export const GUIDE_SOURCES = Object.entries(SOURCES)
  .filter(([key]) => key !== IMPORT_SOURCE)
  .map(([, [name, url]]) => ({ name, url }))
  .sort((a, b) => a.name.localeCompare(b.name));
