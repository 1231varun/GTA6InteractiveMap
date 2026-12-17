// Place anchors for the Afterglow schematic.
//
// This is an original drawing. Positions follow the relative geography that
// published guides describe ("north-west Gulf coast", "west of Downtown"), not
// coordinates taken from the game's own map. Sizes are exaggerated where there
// is a lot to find (Key Lento, Vice City).
//
// x runs west to east, y runs north to south.
// tier: 1 region, 2 town or major island, 3 district or small island
// u:    radius of the built-up area, h: how tall its buildings get
// g:    the same spot in GTAVIMap's coordinates, used to fit imported markers
// label: where the name goes on a map drawn to scale, in the same coordinates
// loose: true when guides only give a county or disagree on the position

import type { Place } from '../domain/places';

const define = <K extends string>(places: Record<K, Place>) => places;

export const PLACES = define({
  // Regions
  kalaga:      { name: 'Mount Kalaga', x: 455, y: 128, g: [-3572, 6615], tier: 1, info: 'Wooded peaks, rivers and trails in the far north, in Lummox County.' },
  gellhornR:   { name: 'Kelly County', x: 300, y: 420, label: [-5766, 3189], tier: 1, info: 'The western interior, from the Port Gellhorn coast to the farms around Ambrosia.' },
  leonard:     { name: 'Leonard County', x: 660, y: 350, label: [-964, 4086], tier: 1, info: 'The eastern interior between Lake Leonida and the Atlantic coast.' },
  grassrivers: { name: 'Grassrivers', x: 430, y: 735, label: [-3601, -4430], tier: 1, info: 'Wetland and mangrove country in the south-west. Airboats, alligators and very few roads.' },
  vicecity:    { name: 'Vice City', x: 690, y: 735, label: [-673, -391], tier: 1, info: 'The state\'s biggest city, on the south-east Atlantic coast.' },
  keys:        { name: 'Leonida Keys', x: 560, y: 1165, label: [-2510, -5759], tier: 1, info: 'An island chain off the southern tip, joined by bridges along one main road.' },

  // Towns
  gellhorn:    { name: 'Port Gellhorn', x: 208, y: 300, g: [-6501, 3968], tier: 2, u: 34, h: 4, info: 'A faded resort town on the north-west Gulf coast: motels, docks, strip malls and a closed funfair.' },
  ambrosia:    { name: 'Ambrosia', x: 445, y: 470, g: [-2852, 3901], tier: 2, u: 24, h: 3, info: 'Sugar and industry beside Lake Leonida. Biker territory.' },
  capri:       { name: 'Capri', x: 242, y: 515, g: [-6952, 227], tier: 2, u: 24, h: 4, info: 'A wealthy canal town on the west coast, between the raceway and Grassrivers.' },
  watson:      { name: 'Watson Bay', x: 342, y: 800, g: [-4733, -3303], tier: 2, u: 14, h: 2, info: 'A small fishing town on the Gulf side of Grassrivers.' },
  hamlet:      { name: 'Hamlet', x: 600, y: 850, g: [-2743, -3297], tier: 2, u: 27, h: 3, info: 'The last mainland town before the Keys, south-west of Vice City.' },
  waning:      { name: 'Waning Sands', x: 733, y: 512, g: [-359, 4615], tier: 2, u: 20, h: 6, info: 'An Atlantic beach town north of Vice City, with the Evergreen Mall.' },
  belville:    { name: 'Belville', x: 655, y: 560, g: [-1155, 3376], tier: 2, u: 20, h: 3, info: 'Suburbs in Leonard County, north-west of the Decor District.' },
  millport:    { name: 'Millport', x: 700, y: 232, g: [-1197, 6615], tier: 2, u: 15, h: 3, info: 'A north-east coast town, south-east of Lake Tallaloko.' },
  keylento:    { name: 'Key Lento', x: 590, y: 1085, g: [-2609, -6326], tier: 2, u: 30, h: 1.6, info: 'The main island of the Keys and where Jason\'s story starts. Drawn larger than scale because so much is hidden here.' },
  southwind:   { name: 'Southwind', x: 416, y: 1146, g: [-6383, -6440], tier: 2, u: 11, h: 1.8, info: 'The town on Goose Key, near the western end of the Keys.' },
  frogswater:  { name: 'Frogswater', x: 358, y: 392, g: [-4178, 4222], tier: 2, u: 11, h: 1.6, info: 'An inland Kelly County settlement. Home of Dino Golf.' },
  emerald:     { name: 'Emerald Springs', x: 372, y: 486, g: [-3936, 2612], tier: 2, u: 9, h: 1.4, info: 'Spring-fed pools near Ambrosia, with a flooded cave system at Selkie Hole.' },
  bonanza:     { name: 'Bonanza', x: 405, y: 34, g: [-4108, 8429], tier: 2, u: 9, h: 1.6, info: 'An old mining area in Lummox County.' },
  moreau:      { name: 'Moreau', x: 452, y: 64, g: [-3556, 7817], tier: 2, u: 8, h: 1.6, info: 'A small Lummox County town below the mountains.' },
  grayson:     { name: 'Grayson', x: 318, y: 112, g: [-5533, 6902], tier: 2, u: 8, h: 1.6, info: 'A Lummox County town near Bonanza.' },
  tallaloko:   { name: 'Tallaloko', x: 676, y: 192, label: [-1781, 7127], tier: 2, u: 8, h: 1.4, loose: true, info: 'East Lummox County, beside Lake Tallaloko.' },
  pelican:     { name: 'Pelican Valley', x: 530, y: 925, g: [-3732, -4062], tier: 2, info: 'Marsh south of Hamlet. Bring a boat and a torch, and expect alligators.' },

  // Vice City districts
  downtown:    { name: 'Downtown', x: 716, y: 708, g: [-515, -47], tier: 3, u: 17, h: 26, info: 'Towers, banks and the Catalan Blvd hotels.' },
  littlecuba:  { name: 'Little Cuba', x: 690, y: 703, g: [-1197, 94], tier: 3, u: 15, h: 3, info: 'Immediately west of Downtown. Guardia Brothers territory.' },
  crosstown:   { name: 'Crosstown', x: 708, y: 668, g: [-725, 1035], tier: 3, u: 14, h: 6, info: 'Between Downtown and La Perle.' },
  stockyard:   { name: 'Stockyard', x: 720, y: 635, g: [-350, 1872], tier: 3, u: 13, h: 4, info: 'Street art and car culture in the north of the city.' },
  decor:       { name: 'Decor District', x: 727, y: 619, g: [-149, 2199], tier: 3, u: 11, h: 7, info: 'Designer stores in the north of the city.' },
  laperle:     { name: 'La Perle', x: 702, y: 643, g: [-868, 1649], tier: 3, u: 14, h: 2.4, info: 'North Vice City, next to Stockyard and Bayside. San4San territory.' },
  bayside:     { name: 'Bayside', x: 728, y: 653, g: [-96, 1399], tier: 3, u: 11, h: 9, info: 'Waterfront blocks on the bay, near La Perle.' },
  balsero:     { name: 'Balsero', x: 648, y: 670, g: [-2276, 944], tier: 3, u: 18, h: 2.4, info: 'Warehouses and junkyards on the western edge of the city.' },
  tequesta:    { name: 'Tequesta', x: 704, y: 750, g: [-832, -1141], tier: 3, u: 15, h: 3, info: 'A residential district.' },
  salton:      { name: 'Salton', x: 670, y: 705, g: [-1703, 18], tier: 3, u: 12, h: 2.4, info: 'A working district with a fire station and tow yard.' },
  rockridge:   { name: 'Rockridge', x: 683, y: 671, g: [-1364, 904], tier: 3, u: 14, h: 3, info: 'A residential district with a hospital.' },
  southside:   { name: 'Southside', x: 664, y: 788, g: [-1831, -2147], tier: 3, u: 17, h: 2.6, info: 'Inland south Vice City. PTT Youngin$ territory.' },
  peacock:     { name: 'Peacock Bay', x: 693, y: 788, g: [-1105, -2146], tier: 3, u: 12, h: 4, info: 'A leafy waterfront district in the south of the city, next to Southside.' },
  vcia:        { name: 'VCIA', x: 637, y: 735, g: [-2569, -769], tier: 3, info: 'Vice City International Airport, on the western side of the city.' },
  port:        { name: 'Port Vice City', x: 763, y: 728, g: [723, -525], tier: 3, info: 'The cruise and cargo port, on the bay side of the city.' },
  peacockest:  { name: 'Peacock Estates', x: 690, y: 812, g: [-1129, -2601], tier: 3, u: 9, h: 1.8, info: 'Warehouses and gated villas by Hamlet.' },

  // Beach and bay
  washington:  { name: 'Washington Beach', x: 793, y: 622, g: [1463, 2190], tier: 3, u: 15, h: 8, info: 'Beachfront hotels on the barrier island.' },
  ocean:       { name: 'Ocean Beach', x: 804, y: 694, g: [1780, 313], tier: 3, u: 16, h: 6, info: 'The southern end of the barrier island, along Shore Drive.' },
  starfish:    { name: 'Starfish Island', x: 766, y: 686, g: [773, 512], tier: 3, u: 6, h: 1.5, info: 'Gated mansions in the bay.' },
  dalton:      { name: 'Dalton Island', x: 806, y: 768, g: [1849, -1366], tier: 3, u: 5, h: 1.5, info: 'A private island in the bay.' },
  rialto:      { name: 'Rialto Islands', x: 766, y: 667, label: [527, 1218], tier: 3, u: 5, h: 1.5, loose: true, info: 'Small residential islands in the bay.' },
  vespucci:    { name: 'Vespucci Island', x: 754, y: 651, g: [459, 1311], tier: 3, u: 6, h: 1.5, info: 'A mansion island in the Rialto group, reached by a bridge from Vice Beach.' },
  casanova:    { name: 'Casanova Island', x: 777, y: 651, g: [1225, 1412], tier: 3, u: 5, h: 1.5, info: 'A row of waterfront homes.' },
  catalan:     { name: 'Catalan Key', x: 742, y: 794, g: [-235, -2118], tier: 3, u: 7, h: 7, info: 'An island key off Peacock Bay.' },
  gloriana:    { name: 'Gloriana Key', x: 766, y: 776, g: [756, -1647], tier: 3, u: 7, h: 3, info: 'A long key south of the beach, with a water-sports stadium.' },

  // Keys and outer islands
  corsair:     { name: 'Corsair Key', x: 705, y: 1028, g: [-845, -3911], tier: 3, u: 9, h: 1.4, info: 'A long island at the eastern end of the chain.' },
  shoeless:    { name: 'Shoeless Keys', x: 570, y: 1040, g: [-2846, -5216], tier: 3, info: 'Sandy islets between Corsair Key and Key Lento.' },
  abismo:      { name: 'Abismo Key', x: 512, y: 1132, g: [-4296, -7458], tier: 3, u: 6, h: 1.4, info: 'Linked to Key Lento by the lower bridge.' },
  maroon:      { name: 'Maroon Key', x: 486, y: 1112, g: [-4530, -6770], tier: 3, u: 5, h: 1.4, info: 'West of Abismo Key, with a viewpoint car park.' },
  permit:      { name: 'Permit Keys', x: 446, y: 1108, g: [-5808, -6281], tier: 3, info: 'Tiny uninhabited keys east of Southwind. Boat access only.' },
  milezero:    { name: 'Mile Zero Air Station', x: 384, y: 1156, g: [-6954, -6656], tier: 3, info: 'The military airfield on Goose Key. Entering brings an immediate wanted level.' },
  riquezas:    { name: 'Riquezas Keys', x: 332, y: 1140, g: [-8058, -5971], tier: 3, info: 'The western end of the Keys.' },
  bobcat:      { name: 'Bobcat Key', x: 226, y: 712, g: [-6383, -1895], tier: 3, u: 6, h: 1.4, info: 'An island off Watson Bay, with Bobcat Bight at its northern tip.' },
  belpoint:    { name: 'Belpoint Island', x: 182, y: 520, g: [-8396, 181], tier: 3, u: 5, h: 1.5, info: 'West of Capri, with a pier on its north side.' },
  lonely:      { name: 'Castaway islet', x: 236, y: 838, label: [-7267, -3909], tier: 3, info: 'An unnamed island south of Bobcat Key. The label here is ours.' },
  sharktooth:  { name: 'Sharktooth Island', x: 780, y: 432, g: [133, 5294], tier: 3, info: 'A small island north of Waning Sands.' },
  hyde:        { name: 'Hyde Island', x: 560, y: -70, g: [-2334, 9025], tier: 3, info: 'Off the north coast, in Lummox County. Boat access.' },

  waxman:      { name: 'Waxman Island', x: 752, y: 700, g: [498, 288], tier: 3, u: 5, h: 2, info: 'An industrial island in the bay.' },
  leaflinks:   { name: 'Leaf Links', x: 763, y: 606, g: [567, 2505], tier: 3, u: 4, h: 1.5, info: 'A golf course and mansions at the north end of the bay.' },
  draper:      { name: 'Draper Island', x: 112, y: 235, g: [-7772, 4754], tier: 3, info: 'An island off Port Gellhorn.' },
  zephyr:      { name: 'Zephyr Islands', x: 158, y: 108, g: [-6995, 6180], tier: 3, info: 'A group of islands off the north-west coast.' },
  sandbars:    { name: 'Sandbars', x: 78, y: 372, g: [-9013, 2933], tier: 3, info: 'Low sandbanks far out in the Gulf.' },
  crude:       { name: 'Crude Islands', x: 106, y: 432, g: [-8490, 2233], tier: 3, info: 'Small islands in the Gulf.' },
  featherstone:{ name: 'Featherstone Islands', x: 318, y: -42, g: [-5329, 8315], tier: 3, info: 'Islands off the north coast.' },
  attaway:     { name: 'Saint Attaway Islands', x: 488, y: -62, g: [-3189, 8642], tier: 3, info: 'Islands off the north coast.' },
  frampton:    { name: 'Frampton Islands', x: 640, y: -38, g: [-1542, 8323], tier: 3, info: 'Islands off the north-east coast.' },
  hardin:      { name: 'Little Hardin Island', x: 798, y: 330, g: [450, 5921], tier: 3, info: 'A small island off the east coast.' },
  leobay:      { name: 'Leonida Bay', x: 392, y: 1000, g: [-5633, -5145], tier: 3, water: true, info: 'The wide bay between Grassrivers and the Keys.' },

  // Inland features
  lake:        { name: 'Lake Leonida', x: 552, y: 415, g: [-1986, 4786], tier: 2, water: true, info: 'The big lake in the centre-north, beside Ambrosia.' },
  tallake:     { name: 'Lake Tallaloko', x: 640, y: 172, g: [-1781, 7127], tier: 3, water: true, info: 'North-west of Millport.' },
  cottonmouth: { name: 'Cottonmouth Lake', x: 440, y: 806, label: [-3484, -4784], tier: 3, water: true, info: 'A swamp lake in Grassrivers.' },
  bigpine:     { name: 'Big Pine', x: 318, y: 712, g: [-5201, -1827], tier: 3, info: 'Swamp woods in northern Grassrivers.' },
  manifest:    { name: 'Manifest Canyon', x: 300, y: 222, g: [-5472, 5250], tier: 3, info: 'A canyon inland of Port Gellhorn.' },
  buckskin:    { name: 'Buckskin Swamp', x: 385, y: 577, g: [-3834, 1203], tier: 3, info: 'Wet country in Kelly County.' },
  raceway:     { name: 'Gellhorn Raceway', x: 224, y: 372, g: [-6725, 2209], tier: 3, info: 'The big circuit south of Port Gellhorn.' },
  prison:      { name: 'Leonida State Prison', x: 318, y: 318, label: [-5056, 1831], tier: 3, loose: true, info: 'The Kelly County prison and prison farm.' },
  hamletpen:   { name: 'Hamlet prison', x: 584, y: 832, label: [-2834, -2854], tier: 3, info: 'A second prison, by Hamlet. Easy to mix up with the state prison near Port Gellhorn.' },
  wetman:      { name: 'Wetman Bay', x: 470, y: 940, g: [-4505, -4432], tier: 3, info: 'A bay south-west of Hamlet. Kingfishers country.' },
});
