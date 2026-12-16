import type { MarkerNote } from '../domain/pins';

/*
 * What to look for around each of Kenton's 41 relics. The markers already have
 * exact positions, so these only add landmarks. Where guides disagree about the
 * side of the wreck, the marker's own position wins and the side is left out.
 */
const at = (partOf: string, hints: Record<string, string>): [string, MarkerNote][] =>
  Object.entries(hints).map(([id, hint]) => [id, { partOf, steps: [hint], sources: ['KG', 'TW'] }]);

export const RELIC_NOTES: Record<string, MarkerNote> = Object.fromEntries([
  ...at('w-noche', {
    i5b3fb7c: 'By the exposed planks, a short swim from the Ivory Saint.',
    i27b04af: 'By the upright wreckage on the north side.',
    i64e5abb: 'Near the large anchor and the barrels.',
    i1e81f9a: 'By a fishing net and broken timber, along the main mast.',
    i9aa384d: 'At the bow, half hidden in seaweed and rubble.',
    i8a4e703: 'Next to a barrel by the stern.',
    i6de8ea4: 'In a buried chest on the open seabed, well clear of the hull.',
  }),
  ...at('w-etica', {
    ia165269: 'Inside the opening in the middle of the hull, under broken timbers.',
    i39a3e17: 'On the sand beside a wooden crate, close to the middle opening.',
    i51e1d7d: 'By broken timbers near the mast, below a purple sea fan.',
    i754fa6c: 'On the seabed beside the hull, near some fallen railings.',
    ie4e27d2: 'In a buried chest, in the shade of a coral-covered rock.',
  }),
  ...at('w-torres', {
    i71054d6: 'In the sand along the middle of the wreck.',
    i987976c: 'On the side nearest the bow.',
    ic6933cb: 'By a coral-covered rock.',
    iae83a6c: 'Buried in seagrass, just off the wreck.',
    ica645ea: 'In the coral at the end of the wreck.',
    i9c16f89: 'In the sand beside the hull, among scattered pottery.',
  }),
  ...at('w-lujuriosa', {
    i2a03b8f: 'Among the stones near the forward mast.',
    i9574605: 'Among the stones beside the wreck.',
    i54a1444: 'Among the rocks on the way to the bow.',
    ibb48dbd: 'At the stern.',
    icb488e0: 'Wedged among the rocks around the bow.',
    i7321093: 'In a buried chest tucked into the coral, away from the hull.',
  }),
  ...at('w-sierra', {
    ifec162d: 'Among rocks and coral beside the wreck.',
    ia68d194: 'In the debris around a torn red sail.',
    ifa21f13: 'By the bow.',
    ieb1ff62: 'In the sand, a little way from the red sails.',
    i29b9897: "By what's left of the stern.",
    ie923ac1: 'In the sand beside a large coral-covered rock.',
  }),
  ...at('u-belpoint', {
    i6fc7b7f: 'Inside a barrel surrounded by coral.',
    i87d70c6: 'Further down the channel, by a box with a starfish on it.',
    i6f6c968: 'Beside two boxes and some wreckage.',
    i9db6eab: 'By a purple plant, next to some wooden boxes.',
    i3288d54: "Among the cages, across the channel from the Lover's Grail.",
  }),
  ...at('u-bobcat', {
    i3f323f7: 'Among the flowers on the seabed.',
    ibfcc585: 'On the open seabed, towards the edge of the search area.',
    i34f86f7: 'In a crevice in the rock.',
    i99db5cc: 'On the open seabed, near the edge of the search area.',
    i001d8b1: 'On the open seabed. Let the metal detector lead you in.',
    ic24fca8: 'On the open seabed. Let the metal detector lead you in.',
  }),
]);
