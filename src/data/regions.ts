import type { Region } from '../domain/places';

const LIST: [name: string, places: string][] = [
  ['Leonida Keys', 'leobay keylento southwind corsair shoeless abismo maroon permit milezero riquezas keys'],
  [
    'Vice City and the beach',
    'vicecity downtown littlecuba crosstown stockyard decor laperle bayside balsero tequesta salton rockridge southside peacock vcia port washington ocean starfish dalton rialto vespucci casanova catalan gloriana waxman leaflinks',
  ],
  ['Hamlet and Pelican Valley', 'hamlet hamletpen peacockest pelican wetman'],
  ['Grassrivers and Watson Bay', 'grassrivers watson bobcat lonely cottonmouth bigpine'],
  ['Capri', 'capri belpoint'],
  [
    'Port Gellhorn and the west',
    'gellhorn gellhornR raceway prison manifest buckskin frogswater draper sandbars crude',
  ],
  ['Ambrosia and the lake', 'ambrosia lake emerald'],
  ['Leonard County and the east coast', 'belville waning millport sharktooth leonard hardin'],
  [
    'Mount Kalaga and the north',
    'kalaga bonanza moreau grayson tallaloko tallake hyde zephyr featherstone attaway frampton',
  ],
];

export const REGIONS: Region[] = LIST.map(([name, places]) => ({ name, places: new Set(places.split(' ')) }));
