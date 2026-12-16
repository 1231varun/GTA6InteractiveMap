// Every pin in the guide. Facts were gathered from the sources listed in
// meta.js and rewritten for this project.
//
// e(id, category, name, place, dx, dy, details)
//   dx, dy  offset from the place anchor in map units
//   d       what it is
//   s       steps
//   need    tools, missions or warnings
//   code    keypad or safe code
//   clash   where the guides disagree
//   src     source keys
//   ch      chapter it becomes available, if a guide says so
//   w       pin belongs in the water
//   area    guides only give the district or town, not an exact spot
//   story   hide details until story spoilers are switched on

import type { Category, GuideEntry } from '../domain/pins';
import { PLACES } from './places';

type PlaceId = keyof typeof PLACES;
interface Details {
  d: string;
  s?: string[];
  need?: string;
  code?: string;
  clash?: string;
  src: string;
  ch?: number;
  w?: 1;
  area?: 1;
  story?: 1;
}

export const ENTRIES: GuideEntry[] = [];
const e = (id: string, cat: Category, name: string, place: PlaceId, dx: number, dy: number, o: Details) => {
  const { x, y } = PLACES[place];
  ENTRIES.push({
    id, cat, name, place, x: x + dx, y: y + dy,
    description: o.d, steps: o.s ?? [], need: o.need, code: o.code, clash: o.clash,
    sources: o.src.split(' '), chapter: o.ch, underwater: !!o.w, approximate: !!o.area, story: !!o.story,
  });
};

/* ───────────── Named guns ───────────── */

e('g-w22', 'gun', 'Kingfishers W-22', 'wetman', -6, -26, { d: 'A quiet small-game rifle, kept at the Kingfishers\' fishing shacks.', s: ['Come in by boat; the shacks sit on the water.', 'Clear the camp. Expect more than 20 gang members.', 'Check the desk in the building nearest the water for the weapon crate.', 'Leave from the river side and take one of their boats.'], need: 'Plenty of ammo and armor.', ch: 1, clash: 'The site is called Fishing Shacks in some guides and a Kingfisher compound in another. One says it only opens once Donnie mentions the robbery.', src: 'PT GF G6 GM' });
e('g-huntsman', 'gun', 'Cruel Huntsman\'s SM-69', 'pelican', -10, 2, { d: 'A hunting sniper rifle on the boardwalk of a ruined swamp cabin.', s: ['Go in daylight. The water around the cabin is full of alligators.', 'Wade across to the cabin in the middle of the marsh.', 'Look on the boardwalk between the two buildings, by the dead alligators.'], src: 'PT GF G6' });
e('g-swampbait', 'gun', 'Swamp Bait Akulus', 'pelican', -12, 5, { d: 'A heavy revolver inside the same swamp cabin as the Cruel Huntsman\'s SM-69.', s: ['Reach the cabin as you would for the SM-69.', 'Go inside the main cabin. The revolver is there, with ammo on the floor.'], src: 'PT GF G6' });
e('g-crabshack', 'gun', 'Crabshack VF5', 'pelican', 8, 14, { d: 'A military SMG with a sight and flashlight, locked in the boathouse of a crab research outpost.', s: ['Switch the power on outside the main house.', 'Find the computer password on the floor of a side room and log in.', 'Use the notes to open the safe. It also holds cash and the boathouse code.', 'Follow the wooden path to the boathouse and enter the code.', 'The SMG is on the floor beside the dead researcher.'], code: 'Safe 0072, boathouse 0212', clash: 'Two guides agree on the boathouse code. Only one gives the safe code.', src: 'PT GF G6' });
e('g-nipper', 'gun', 'Assassin Nipper .38', 'permit', 9, 13, { d: 'A compact pistol in a boat wreck on the Permit Keys.', s: ['Take a boat to the south-eastern islet.', 'Find the wreck on the south shore.', 'Open the hatch in its floor.'], need: 'A boat.', ch: 1, clash: 'One guide describes the island as east of Southwind instead of naming Permit Keys.', src: 'PT G6 GF' });
e('g-smuggler', 'gun', 'Smuggler Gorse 425', 'permit', 6, -10, { d: 'A stubby shotgun by a beached smuggler boat.', s: ['Boat to the northernmost islet of the Permit Keys.', 'Search the beached speedboat and the sand around it.'], need: 'A boat.', ch: 1, clash: 'Guides place the wreck on the northern shore or mid-island.', src: 'PT G6 GF' });
e('g-turnt', 'gun', 'Turnt Nipper .38', 'bobcat', 3, -22, { d: 'A compact pistol stuck up a tree with a crashed paramotor.', s: ['Head to Bobcat Bight at the northern tip of Bobcat Key.', 'Look for the craft caught in the pines.', 'Shoot the ropes until it drops.', 'Check the seat and the ground behind it.'], src: 'PT GF' });
e('g-vatra', 'gun', 'Double Cross Vatra', 'bobcat', -22, 4, { w: 1, d: 'A heavy SMG on the seabed below a drifting boat.', s: ['Go west from Bobcat Key by boat.', 'Look for a boat with bodies floating near it.', 'Dive straight down from there.'], need: 'A boat. One guide says a notepad from the swamp plane-crash event points here.', src: 'PT G6' });
e('g-soldier', 'gun', 'Soldier\'s Combat Knife', 'bobcat', -7, 17, { d: 'A combat knife in a half-sunken tank.', s: ['Follow the Bobcat Key shoreline to the sunken tank.', 'Climb on top and look in the hatch.'], src: 'PT' });
e('g-explorer', 'gun', 'Explorer\'s Knife', 'emerald', -7, 6, { d: 'A diving knife at the far end of the Selkie Hole cave.', s: ['Dive in at Selkie Hole on the west edge of Emerald Springs.', 'Follow the yellow guide line through the flooded tunnels to the end.'], need: 'Enough air for a long dive.', src: 'PT' });
e('g-drugmule', 'gun', 'Drug Mule KZ-59', 'riquezas', 14, -16, { w: 1, d: 'An assault rifle under a sunken speedboat.', s: ['Take a boat to the water between the Riquezas Keys and Key Lento, north of Mile Zero Air Station.', 'Look for drug packages floating on the surface.', 'Dive to the wreck and swim under its left side.'], need: 'A boat.', clash: 'One guide says the north coast of the Riquezas Keys, another the sea west of Key Lento.', src: 'PT GF' });
e('g-comshot', 'gun', 'Unpacked Comshot 12', 'keylento', -35, -5, { d: 'A shotgun behind a bathroom door in a pale green stilt house.', s: ['Find the stilt house across from the Key Lento Mini Mart, on the north-west coast.', 'Take the outside stairs and go past the first door.', 'Enter the bedroom and look behind the en-suite bathroom door.'], need: 'Breaking in sets off an alarm, so be quick.', ch: 1, src: 'PT GF' });
e('g-gunnut', 'gun', 'Gun Nut SMS-01', 'keylento', 23, 9, { d: 'An advanced sniper rifle in a house full of other guns.', s: ['From Jason\'s house, go a short way to the beach house near the Wonder Whale store.', 'Break in through the upstairs door.', 'Deal with the owner, then open the case on the kitchen counter.', 'Search every room for a launcher, a machine gun and several other weapons.'], need: 'Expect a fight.', src: 'PT GF BL' });
e('g-type9', 'gun', 'Conspiracist Type 9', 'balsero', -12, -8, { d: 'A machine pistol in a hidden bunker under a trailer, with a rocket launcher beside it.', s: ['Find the fenced trailer lot across from Griffin Shooting Range.', 'Climb the fence and enter the antenna-covered blue trailer.', 'Open the floor hatch on the left and climb down.', 'Take the pistol from the bench, then the Hauners H-AT launcher and grenades.'], need: 'One guide says it opens after the Building a Life mission.', ch: 1, src: 'PT GF G6' });
e('g-m306', 'gun', 'Black Eagle Import M306 TMR', 'balsero', 5, 5, { d: 'A suppressed marksman rifle in a caged storeroom.', s: ['Save first, then switch to Lucia. Jason can\'t fit through the gap.', 'Enter the warehouse next to the Black Eagle gun store.', 'Deal with the staff before anyone calls the police.', 'Go left and squeeze through the narrow wooden gap to the cage.', 'Open the gun case. A second rocket launcher is also in this building.'], need: 'Lucia.', src: 'PT GF' });
e('g-kalinga', 'gun', 'Black Eagle Import Kalinga .50', 'balsero', 8, 2, { d: 'A heavy pistol in the office safe of the Black Eagle warehouse.', s: ['Find the office in the front corner of the warehouse.', 'Enter the keypad code.', 'Open the safe carefully. A wrong code sets off an explosive.'], code: 'Keypad 789987, safe 031462', need: 'Save before trying the safe.', clash: 'The codes come from one creator. Another guide puts this pistol on an office table in a warehouse near Hamlet.', src: 'PT GF G6' });
e('g-hobo', 'gun', 'Marabunta Grande Hobo', 'hamlet', -4, 24, { d: 'A gold shotgun in a storage building beside the highway.', s: ['Drive south out of Hamlet and stop at the shed just off the highway.', 'Deal with the two captors inside.', 'Open the gun case, then take the cash from the table and the yellow toolbox.'], ch: 1, clash: 'One guide doesn\'t mention a fight.', src: 'GF G6 HN' });
e('g-mgkz', 'gun', 'Marabunta Grande KZ-59', 'hamlet', 17, -14, { d: 'A gold assault rifle at Nova Auto Junkyard.', s: ['Go to the junkyard in north-east Hamlet.', 'Search the yard for the gun case.'], src: 'GF VH' });
e('g-laird', 'gun', 'Kingfishers Laird 350', 'pelican', 15, -14.5, { d: 'A sniper rifle at the Manatee Motel, next door to the tiger room.', s: ['Go to the run-down motel south of Hamlet.', 'Loot the first room and pick up the flare gun by the cages.', 'Fight off the men who arrive.', 'Open the gun case in the next room.'], clash: 'There are two special Laird 350 rifles and guides mix up which is where.', src: 'PT GF G6' });
e('g-hunter', 'gun', 'Hunter\'s Laird 350', 'hamlet', -10, 34, { d: 'A sniper rifle given as a reward for helping an injured hunter.', s: ['Drive the roads just south of Hamlet in daylight until the event appears.', 'Fetch the hunter\'s truck.', 'Drive both men to the hospital.'], need: 'Random event, daytime only.', src: 'GF G6' });
e('g-akulus', 'gun', 'Kingfishers Akulus', 'cottonmouth', 6, -15, { d: 'A heavy revolver in an orange and white RV at Sunrise RV Park.', s: ['Approach from the north side of Cottonmouth Lake.', 'Take out the guard at the front gate.', 'Open the gun case on the bed in the RV just north of the dock.', 'Open the dock warehouse safe, then leave before the dogs and reinforcements reach you.'], code: 'Dock warehouse safe 6769', ch: 2, src: 'PT GF GM' });
e('g-cockroach', 'gun', 'Cockroach Xtreme 556', 'tequesta', -7, -6, { d: 'A carbine behind a wall of toilet paper at the Sunrise Motel. No fight needed.', s: ['Walk to the storeroom at the back of the motel courtyard.', 'Knock down the stack of toilet paper.', 'Take the carbine and the grenade launcher behind it.'], clash: 'One guide calls the room a one-car garage and leaves out the launcher.', src: 'PT GF' });
e('g-polilla', 'gun', 'La Polilla Negra KZ-59', 'bobcat', 3, 9, { d: 'A gold assault rifle at Palmer Fishing Warehouse, with a silenced sniper and a grenade launcher.', s: ['Go through the gap in the fence. The silenced sniper is in the bushes by the crates.', 'Pick off the pier guard from outside, then clear the main building.', 'Take the grenade launcher from the ground-floor workbench.', 'Upstairs, open the safe, then the gun case opposite. A luxury watch is on the table.', 'Leave by boat. Reinforcements come by road.'], code: 'Safe 1886', src: 'PT GF GH' });
e('g-vfg1', 'gun', 'La Polilla Negra VF-G1', 'watson', 5, 4, { d: 'A gold silenced rifle in the Watson Bay safehouse.', s: ['Enter from the river side, beside the stairs.', 'Read the kitchen computer for the safe code.', 'Open the safe under the microwave.', 'Take the rifle from the open case in the upstairs back room.'], code: 'Safe 1819', src: 'GF GH' });
e('g-shortstraw', 'gun', 'Final Chapter Shortstraw', 'ambrosia', 12, 6, { d: 'A sawn-off shotgun in the Final Chapter clubhouse.', s: ['Climb onto the roof and drop in through the half-open window.', 'Clear the bikers. There are many and they hit hard.', 'Take the shotgun from the stand below the framed vest.', 'Look for the Moreland 850 pump shotgun as well.'], clash: 'One guide calls the building Hog Stars Garage and puts the gun on a bar table.', src: 'PT GF' });
e('g-kvga', 'gun', 'Final Chapter KVGA-12', 'ambrosia', -13, -5, { d: 'An automatic shotgun at Irons Building Supply.', s: ['Enter the warehouse.', 'Check the small ground-floor room. The gun hangs on the wall.'], src: 'PT' });
e('g-throttler', 'gun', 'Throttler Vero', 'belville', -14, -9, { d: 'A stubby semi-automatic shotgun in the Farm Fix meth lab.', s: ['Enter the lab north of Vice City.', 'Look on the counter beside the TV couch.', 'The office safe code is written on a notepad.'], code: 'Safe 2121', src: 'PT GF HN' });
e('g-clunker', 'gun', 'Clunker 556', 'gellhorn', -14, -8, { d: 'A carbine at Brooks Boatworks on the docks, with a rocket launcher on the roof.', s: ['Slip in through the broken fence.', 'Open the gun case in the first small building.', 'Ride the lift to the roof and drop through the hole for the launcher.', 'Photograph the wall map. Its codes open other places in town.'], code: 'Wall map 6823, 6969, 0300', need: 'High security.', ch: 2, src: 'PT GF' });
e('g-kolt', 'gun', 'Kolt & Associates 556', 'gellhorn', 2, -23, { d: 'A carbine at the stash house in north Port Gellhorn.', s: ['Go round the side of the house by Wasteland Off-Road.', 'Hop the back fence.', 'Check the blue barrels in the yard, then inside the house.'], ch: 2, clash: 'One guide puts it inside the house, another in the backyard barrels.', src: 'PT GF' });
e('g-ridefree', 'gun', 'Ride Free H&L .38', 'ambrosia', 22, -4, { d: 'A revolver in the back office of a biker bar.', s: ['Get onto the roof and thin the bikers out with a grenade.', 'Break in once it quietens down.', 'Check the back room under the black flag and the office desk.'], code: 'Safe 1982', clash: 'The bar is called the Biker Hideout in one guide and the Thirsty Wolf in another.', src: 'PT GF GH' });
e('g-scrapper', 'gun', 'Scrapper VF5C', 'gellhorn', 7, 9, { d: 'A silenced compact SMG on the top floor of La Cascara Motel.', s: ['Fight up through the motel to the fourth floor.', 'Open the weapon crate.', 'Open the safe beside it.'], code: 'Safe 6969', ch: 2, src: 'PT GF' });
e('g-gutterball', 'gun', 'Gutterball Moreland 850', 'gellhorn', 4, 20, { d: 'A pump shotgun in an abandoned bowling alley.', s: ['Go to Kingpin Bowling in south Port Gellhorn.', 'Clear the pill-press crew.', 'Open the gun case on the pool table at the back.', 'Check the office safe.'], code: 'Office safe 0300', need: 'High security.', ch: 2, src: 'PT GM HN' });
e('g-heathen', 'gun', 'Kingpin Heathen', 'vespucci', -2, 2, { d: 'A bullpup rifle on the upstairs gun wall of a guarded mansion.', s: ['Slip past or clear the guards.', 'Use the outside stairs.', 'Take the rifle from the upstairs wall. Body armor and two safes are close by.'], src: 'PT GF' });
e('g-donnie', 'gun', 'Donnie\'s H&L .38', 'keylento', 8, 11, { story: 1, d: 'A revolver in the trunk of Donnie\'s car. You can miss this one for good.', s: ['During the Chapter 1 mission Don Gone, open the trunk of the car before you lose it.'], need: 'Only available during the mission.', ch: 1, src: 'PT GF' });
e('g-convict', 'gun', 'Convict Kalinga .50', 'prison', 3, -14, { d: 'A heavy pistol at the end of a flooded mine tunnel.', s: ['Find the barn just north of Leonida State Prison.', 'Kick the door in and drop through the floor hatch.', 'Follow the tunnel to the end.'], clash: 'One guide calls the building a shack.', src: 'PT GF' });
e('g-stoner', 'gun', 'Stoner K17 MCD', 'ambrosia', -2, -20, { d: 'An automatic pistol on a motel nightstand.', s: ['Stop at the roadside motel just north of Ambrosia, south of the Florence & Co. pawn shop.', 'Go into room 115.', 'Look on the nightstand.'], src: 'PT VH' });
e('g-bat', 'gun', 'Buntosaurus Bat', 'frogswater', 6, 5, { d: 'A baseball bat in the batting cages at Dino Golf.', s: ['Go to the batting cages.', 'Look for the bat leaning on the red mesh inside one of them.'], src: 'PT' });
e('g-fra', 'gun', 'Guardia Brothers FRA', 'littlecuba', -6, 4, { d: 'A battle rifle at Casa Guardia.', s: ['Clear the Guardia Brothers compound.', 'Check the small room across from the stairs.', 'Open the safe before you leave.'], code: 'Safe 1965', src: 'PT GF HN' });
e('g-s4s', 'gun', 'San4San K17', 'stockyard', -6, -4, { d: 'A service pistol at Sound4Sound Studio.', s: ['Enter the studio in north-west Stockyard.', 'Go through the recording room to the storage room behind it.'], src: 'PT GF' });
e('g-es18', 'gun', 'Guardian ES18', 'port', -6, 3, { d: 'A gold burst-fire pistol at Saber Shipping Yard.', s: ['Climb the trash container and go through the gap in the barbed wire.', 'Clear the main building.', 'Open the case by the back door.', 'Read the office map for the safe code.'], code: 'Safe 8046', need: 'The alarm brings a four-star wanted level.', clash: 'A second Saber site in south-east Balsero holds a different gun, the Guardia Brothers VF5.', src: 'GF HN' });
e('g-gbvf5', 'gun', 'Guardia Brothers VF5', 'balsero', 12, 11, { d: 'A military SMG at the Saber Shipping Facility by the river.', s: ['Ride the scissor lift to the roof.', 'Take the stairs down.', 'Open the gun case outside the office.'], src: 'PT GF' });
e('g-eris', 'gun', 'Eris Fresh DSG', 'southside', 3, -11, { d: 'An SMG on a workbench near the PTT Youngin$ goods store.', s: ['Come in through the bushes and the fence.', 'Go to the back room and check the workbench.'], src: 'GF' });
e('g-chronic', 'gun', 'Chronic Vatra', 'bigpine', 5, -11, { d: 'A heavy SMG at an industrial weed grow north of Big Pine.', s: ['Go through the hole in the fence.', 'Climb the tower ladder and clear the guards from above.', 'Open the gun case on the ground floor.'], need: 'High security.', src: 'GF' });
e('g-hostile', 'gun', 'Hostile Super400', 'grassrivers', -44, -18, { area: 1, d: 'A shotgun at the Mill Station radar base, with a grenade launcher upstairs.', s: ['Wait for the robbery opportunity to appear on your in-game map.', 'Enter through the fence hole and clear the guards.', 'Take the Hillinger Boomer from the upstairs crate.', 'Open the gun case for the shotgun.'], src: 'GF' });
e('g-lowpoint', 'gun', 'Low Point Nipper .38', 'hamlet', -17, -9, { area: 1, story: 1, d: 'A compact pistol on the roof Lucia crosses in the prologue.', s: ['Return once Lucia is free to roam.', 'Find the strip of shops with the payday loan store and travel agent.', 'Climb to the roof and look beside the round vent.'], clash: 'The guide doesn\'t name the town. The pin assumes the escape starts near the Hamlet prison.', src: 'GF' });
e('g-zodiac', 'gun', 'Zodiac Nipper .38', 'ocean', -4, -11, { area: 1, d: 'A compact pistol in the garage of the Ocean Beach lab.', s: ['Find the Ocean Beach lab robbery.', 'Check the garage.'], src: 'PT' });
e('g-quarter', 'gun', 'Quarter Mile ES9', 'port', 5, -3, { d: 'A military pistol at Chatfield Storage and Logistics on Waxman Island.', s: ['Start the dock robbery.', 'Search the storage area for the gun.'], src: 'PT' });
e('g-w10', 'gun', 'Chromium W-10', 'laperle', -2, -10, { d: 'A micro SMG at the La Perle trap house.', s: ['Clear the San4San crew in north La Perle.', 'Look in the gaming room.'], src: 'PT' });
e('g-junevatra', 'gun', 'Kolt & Associates Vatra', 'gellhorn', -4, -13, { area: 1, d: 'A heavy SMG at June Warehouse.', s: ['Enter the warehouse in Port Gellhorn.', 'Open the weapon case by the fridge.'], ch: 2, src: 'PT' });
e('g-couch', 'gun', 'Couch Potato Mustang .357', 'gellhorn', 19, -5, { d: 'A magnum revolver hidden in a hanging couch.', s: ['Find the trailer off Tanglewood Lane.', 'Search the couch.'], src: 'PT VH' });
e('g-satan', 'gun', 'Legendary pump shotgun', 'gellhornR', -46, -14, { area: 1, d: 'The reward for a strange midnight boss fight.', s: ['Visit the red garage in Kelly County around midnight.', 'Join the ritual.', 'Win the fight.'], src: 'GF VH' });
e('g-hyde', 'gun', 'Hyde Island sniper', 'hyde', 0, 0, { d: 'A scoped rifle won in a manhunt where you are the target.', s: ['Take a boat to Hyde Island. You will be captured.', 'Escape the container. You start with no weapons.', 'Outrun the hunter and the dog.', 'Beat the hunter and take the rifle.'], need: 'A boat.', src: 'GF VH' });

/* ───────────── Heavy weapons and caches ───────────── */

e('c-tower', 'cache', 'SM-69 and parachute on the R&D tower', 'keylento', -1, -3, { d: 'A sniper rifle at the top of the big concrete tower in the middle of Key Lento.', s: ['Walk in through the tower gate, not the office building.', 'Climb the stairs and ladders.', 'Flip the breaker in the control room near the top.', 'Take the rifle from the balcony rail and the parachute from the top railing.', 'Look in the control room for a collectible card.'], need: 'This is a standard gun, so you lose it if you die.', ch: 1, clash: 'One guide describes the tower by Donnie\'s trailer instead of the Badger warehouse.', src: 'G6 GF BL' });
e('c-hamletwh', 'cache', 'Dead gang warehouse', 'peacockest', -6, 5, { d: 'A Type 9 SMG and a Duke 556 rifle among bodies. No fight.', s: ['Enter the warehouse at Peacock Estates, by Hamlet.', 'The SMG is just inside on the right.', 'The rifle is on the floor beside a body.'], src: 'GF G6' });
e('c-airbase', 'cache', 'Blimp base guns', 'maroon', -5, 1, { d: 'A DSG SMG, a Laird 350 and a Super400 shotgun beside a sofa.', s: ['Follow the road past the blimp site to its end.', 'Hop the fence.', 'Grab the three guns by the sofa.', 'Climb the left side of the blimp tower for another Laird 350.'], src: 'GF' });
e('c-scoop', 'cache', 'Yellow SCOOP container', 'port', 8, 2, { d: 'A locked container with a rifle, a pistol, an SMG and armor.', s: ['Find the yellow container in the Port Vice City cargo yard.', 'Cut the padlock.'], need: 'A cut-off tool.', clash: 'Two guides describe yellow containers with different contents. They may not be the same one.', src: 'GF PT' });
e('c-carrier', 'cache', 'Leonida Carrier Warehouse', 'balsero', -5, 8, { d: 'A gang site by the railway with a GRX 556 rifle, a watch, a safe and a Kamacho in the garage.', s: ['Clear the warehouse.', 'Open the safe beside the gun cabinet in the room behind the office.', 'Check the back garage for the Gunrunner Kamacho.'], code: 'Safe 9256', clash: 'Only one guide gives the code.', src: 'GH HN RS' });
e('c-tank', 'cache', 'Rhino tank and Lazer jet', 'milezero', 2, 2, { d: 'Military vehicles that can appear in the southern hangars.', s: ['Plan your exit before you enter the base.', 'Cross quickly to the southern hangars.', 'Take whichever vehicle has spawned.'], need: 'You get an instant wanted level of at least three stars.', src: 'G6 GS' });
e('c-impound', 'cache', 'Police trunk guns', 'hamlet', 7, 8, { d: 'A rifle and a shotgun in police car trunks at the Hamlet impound.', s: ['Get into the impound without being seen.', 'Open the trunks of the parked police cars.'], src: 'G6 VH' });

/* ───────────── Gun shops ───────────── */

e('s-blackeagle', 'shopgun', 'Black Eagle Ammu-Nation', 'balsero', 4, 0, { d: 'Sells the Nite Raptor K17 ($2,050) and the Nitepower AZ1200 ($4,830).', src: 'PT HN' });
e('s-phils', 'shopgun', 'Phil\'s Ammu-Nation', 'southside', -5, 5, { d: 'Sells the Honky Tonk Mustang .357.', src: 'PT GB' });
e('s-bigshots', 'shopgun', 'Big Shots', 'hamlet', 9, 0, { area: 1, d: 'Sells the Sand Storm ES9.', src: 'PT' });
e('s-biffs', 'shopgun', 'Biff\'s', 'ambrosia', 4, 12, { area: 1, d: 'Sells the Jack Sheepe H&L .38 ($2,260).', src: 'PT' });
e('s-quickscope', 'shopgun', 'Quickscope', 'downtown', 8, 8, { area: 1, d: 'Sells the Rogue Alpha DRX.', src: 'PT' });
e('s-ironoak', 'shopgun', 'Iron & Oak', 'stockyard', 4, 4, { area: 1, d: 'Sells the WCR-1.', src: 'PT' });
e('s-tequesta', 'shopgun', 'Tequesta Guns & Ammo', 'tequesta', 5, 6, { area: 1, d: 'Sells the Moneymaker W-10.', src: 'PT' });
e('s-jackson', 'shopgun', 'Jackson Firearms', 'balsero', -3, -13, { area: 1, d: 'Sells the Spangled Vatra ($2,520).', src: 'PT' });
e('s-gellhorn', 'shopgun', 'Ammu-Nation, Port Gellhorn', 'gellhorn', 12, 2, { area: 1, d: 'Sells the Darknite Drifter ($2,420). The nearby Pawn & Gun has the Basher Gorse 425.', src: 'PT' });
e('s-capri', 'shopgun', 'Capri gun store', 'capri', 8, -5, { area: 1, d: 'Sells the Woodhatch Longshot ($2,990).', src: 'PT' });
e('s-rockridge', 'shopgun', 'Vice City Gun & Pawn', 'rockridge', -6, 5, { area: 1, d: 'Sells the Bruiser Super400 ($5,930).', src: 'PT' });
e('s-prestige', 'shopgun', 'Prestige Firearms', 'ocean', -5, 4, { area: 1, d: 'Sells the Vice City Heathen ($5,150).', src: 'PT' });
e('s-martez', 'shopgun', 'Martez Empenos', 'littlecuba', 5, 6, { area: 1, d: 'Sells the Little Cuba Hind ($3,570).', src: 'PT' });
e('s-barrage', 'shopgun', 'Barrage Gun Supply', 'southwind', 4, 4, { d: 'Sells the Mossy Mediator ($1,890).', src: 'PT GH' });
e('s-aplenty', 'shopgun', 'Guns Aplenty!', 'watson', -5, 5, { area: 1, d: 'Sells the Fincredible Laird 350.', src: 'PT' });
e('s-rusty', 'shopgun', 'Rusty Willis Jr.', 'grayson', 5, 3, { area: 1, d: 'Sells the Firebreak SM-69 ($3,890). The guide only says Lummox County.', src: 'PT' });

/* ───────────── Safes ───────────── */

e('f-cotton', 'safe', 'Cottonmouth Lake trailer', 'cottonmouth', -19, 11, { d: 'A safe in a trailer south-west of the lake.', s: ['Find the trailer south-west of Cottonmouth Lake.', 'Look under the kitchen microwave.'], code: '44017', src: 'HN' });
e('f-russo1', 'safe', 'Russo bunker: memorial clue', 'downtown', 11, -2, { d: 'The start of the President Russo bunker trail.', s: ['Visit the Friends of Freedom memorial on Catalan Blvd, east Downtown.', 'Read it for the clue that starts the trail.', 'Continue to the bunkers on Sharktooth Island and in the Grassrivers swamp.'], src: 'HN' });
e('f-russo2', 'safe', 'Russo bunker: Sharktooth Island', 'sharktooth', 0, 4, { d: 'A coded bunker door at the back of the island.', s: ['Take a boat north from Waning Sands.', 'Walk to the back of Sharktooth Island.', 'Enter Russo\'s birthday on the door.'], code: '010317', need: 'A boat.', src: 'HN' });
e('f-russo3', 'safe', 'Russo bunker: swamp hatch', 'bigpine', -13, -4, { d: 'A hatch in the swamp woods with a keypad fixed to a tree.', s: ['Search the woods west of Big Pine.', 'Find the keypad on a tree.', 'Enter the code to open the hatch.'], code: '085355', src: 'HN' });
e('f-gabriella', 'safe', 'Gabriella wreck', 'lonely', 34, 12, { w: 1, d: 'A safe on the bridge of a sunken cargo ship in Leonida Bay.', s: ['Boat south-west from Watson Bay.', 'Dive to the wreck.', 'Swim into the bridge to reach the safe.'], need: 'A boat.', src: 'HN' });
e('f-hailes', 'safe', 'Mount Hailes office', 'lake', 84, 4, { d: 'An office safe on the eastern shore of Lake Leonida.', s: ['Go to the clubhouse on the east shore.', 'Enter the smaller building beside it.'], src: 'HN' });
e('f-carter', 'safe', 'Carter Mining Boathouse', 'bonanza', 8, 7, { d: 'A safe, cash and narcotics in a Lummox County boathouse. About $4,700 in one run.', s: ['Use the south-east entrance.', 'Read the sticky note on the second table.', 'Open the safe on the left, just inside the door.'], code: '1686 in one run', clash: 'One guide says the code changes each time, so check the sticky note.', src: 'GM GH' });
e('f-janjak', 'safe', 'Janjak\'s Garage', 'laperle', 6, 2, { d: 'A San4San garage safe.', s: ['Enter the garage in La Perle.', 'The code is on a sticky note on the fridge.'], code: '4444', src: 'HN' });
e('f-marbelle', 'safe', 'Marbelle Hotel', 'crosstown', -8, -3, { d: 'A ground-floor safe on NW 8th St.', s: ['Enter the hotel lobby.', 'Look to the left of the stairs.'], src: 'HN' });
e('f-sneaker', 'safe', 'Illegal sneaker trade', 'laperle', 2, 8, { d: 'A back-room safe. It holds a note, not cash.', s: ['Find the sneaker shop in La Perle.', 'Go through to the back room.'], src: 'HN' });
e('f-legendary', 'safe', 'Legendary Custom Jewelry', 'ocean', 4, -8, { d: 'A back-room safe in the Ocean Beach mall.', s: ['Start Billy\'s Mall Rats job.', 'Open the safe in the back room.', 'Take the goods to Billy for $12,000.'], code: '4207', src: 'GH' });
e('f-belville', 'safe', 'Belville laundry', 'belville', -9, -11, { d: 'A wall safe in an abandoned laundry, with a collectible card close by.', s: ['Find the laundry in north-west Belville, just south of the biker hideout.', 'Climb up and drop in through the hole in the roof.', 'Open the wall safe.'], code: '62412', clash: 'One guide lists the safe without a code.', src: 'HN BL' });
e('f-rook', 'safe', 'Celerica house safe', 'belville', 9, 7, { d: 'A bedroom safe holding the gold Leroy Rook card, one of the rarer ones.', s: ['Find the house just south-east of the Celerica campus.', 'Open the safe in the bedroom.'], src: 'BL CC' });

/* ───────────── Gang stash houses ───────────── */

e('t-kolt', 'stash', 'Kolt stash house', 'gellhorn', 6, -26, { d: 'A cash stash by Wasteland Off-Road.', s: ['Scout the fence line first.', 'Clear the house and search each room.'], ch: 2, src: 'HN LM' });
e('t-sunrise', 'stash', 'Sunrise RV Park', 'cottonmouth', 13, -12, { d: 'A Kingfishers smuggling site worth $10,700 to $17,900.', s: ['Come back in Chapter 2, when the gang has regrouped.', 'Clear the gate, then the dock.', 'Open both safes: the dock warehouse and the front desk.'], code: 'Dock warehouse 6769', ch: 2, src: 'GH GM' });
e('t-manatee', 'stash', 'Manatee Motel', 'pelican', 18, -11, { d: 'A gang cash drop. About $1,900 cash and $640 in cocaine in one run.', s: ['Search the rooms in order.', 'Watch for the tiger.', 'Be ready for men arriving outside.'], need: 'High security.', clash: 'Guides put it in Grassrivers, Pelican Valley or just south of Hamlet.', src: 'GH GM HN' });
e('t-casa', 'stash', 'Casa Guardia', 'littlecuba', -9, 1, { d: 'The Guardia Brothers compound. The best recorded run among these sites, at $24,674.', s: ['Clear the yard, then the house.', 'Open the safe.', 'Check behind the building for a custom Benefactor.'], code: 'Safe 1965', src: 'GH HN RS' });
e('t-southtrap', 'stash', 'Southside trap house', 'southside', 2, 1, { d: 'A PTT Youngin$ cash house in central Southside.', src: 'HN' });
e('t-kamar', 'stash', 'Kamar Devon Community Center', 'southside', -5, -9, { d: 'A PTT Youngin$ site with a special K17 pistol.', src: 'HN PT' });
e('t-ptt', 'stash', 'Illegal Goods Store', 'southside', 6, -8, { d: 'A PTT Youngin$ store in north Southside.', src: 'HN LE' });
e('t-laperle', 'stash', 'La Perle trap house', 'laperle', -5, -8, { d: 'A San4San house with a gold-to-black Toros in the front yard.', s: ['Use the side or back fence.', 'Clear the house.', 'The car is unlocked, but the gang reacts when you drive off.'], src: 'HN RS' });
e('t-parlor', 'stash', 'Parlor Apartments', 'rockridge', -9, 8, { d: 'A San4San site in south-west Rockridge.', src: 'HN' });
e('t-slator', 'stash', 'Slator Towing Inc', 'salton', -5, 3, { d: 'An independent crew\'s tow yard.', src: 'HN' });
e('t-irons', 'stash', 'Irons Building Supply', 'ambrosia', -16, -2, { d: 'A biker drug site. One run found about $13,200 of cocaine and a bike that sold for $6,440.', src: 'GH PT' });
e('t-final', 'stash', 'Final Chapter clubhouse', 'ambrosia', 15, 9, { d: 'A biker clubhouse with about $3,300 in cash and crystal.', src: 'GH GF' });
e('t-m7', 'stash', 'M7 weed grow', 'tallaloko', 8, -3, { d: 'A gang grow site.', clash: 'One guide puts it at Tallaloko in East Lummox, another in Hamlet.', src: 'GM LC' });
e('t-swampboat', 'stash', 'Destroyed smuggler boat', 'keylento', -66, -32, { w: 1, d: 'Cocaine in the top compartment of a wrecked boat.', s: ['Boat into the swamp north-west of Key Lento.', 'Climb the wreck and open the top compartment.'], need: 'A boat.', src: 'HN' });

/* ───────────── Kitty Litter labs ───────────── */

e('l-crosstown', 'lab', 'Crosstown lab, flat 103', 'crosstown', 3, 2, { ch: 3, d: 'Opposite Vice City Pawn, south-east of Jack of Hearts.', src: 'HN' });
e('l-rockcondo', 'lab', 'Rockridge condo, flat 5', 'rockridge', 4, -6, { ch: 3, d: 'On Santiago Ave, by Bump & Grind.', src: 'HN' });
e('l-rockyard', 'lab', 'Rockridge yard lab', 'rockridge', 8, 3, { ch: 3, d: 'Behind a shutter in a yard.', s: ['Find the blue building beside Peterson\'s Autoshop.', 'Go round the back.', 'Move the laundry van, then open the shutter.'], src: 'GM' });
e('l-rockcentral', 'lab', 'Central Rockridge lockup', 'rockridge', 0, 2, { ch: 3, d: 'Between a Xero gas station and a payday loan shop.', src: 'HN' });
e('l-salton', 'lab', 'Salton lockup', 'salton', 4, -4, { ch: 3, d: 'By the fire station. Two laundry vans mark it.', src: 'HN' });
e('l-balsero', 'lab', 'Balsero trailer', 'balsero', -10, 7, { ch: 3, d: 'West of Leonida Carrier Warehouse.', src: 'HN' });
e('l-tequesta', 'lab', 'Tequesta motel condo', 'tequesta', -3, 2, { ch: 3, d: 'Upstairs in a motel, west of Vice Seven.', src: 'HN LM' });
e('l-vicedale', 'lab', 'Airport trailer', 'vcia', -13, 13, { ch: 3, d: 'West of the highway by VCIA, south of Dave\'s Pit Stop. A card is hidden close to it.', src: 'HN LM' });
e('l-cuba', 'lab', 'Little Cuba condo', 'littlecuba', 1, -8, { ch: 3, d: 'A walk-up off the interstate, south of Safia Restaurant.', src: 'HN LM' });
e('l-decor', 'lab', 'Decor District lockup', 'decor', -5, 3, { ch: 3, d: 'Under an overpass, west of Slinger and Mezzasega.', src: 'HN' });
e('l-perle', 'lab', 'La Perle trailer park', 'laperle', 10, -4, { ch: 3, d: 'The last trailer on the right in the trailer park.', s: ['Enter through the east double gate.', 'Deal with three guards.', 'Go to the last trailer on the right.'], src: 'GM HN' });

/* ───────────── Banks ───────────── */

e('b-keylento', 'bank', 'Fleeca, Key Lento', 'keylento', 12, -9, { ch: 3, d: 'A small bank with medium security. Take: $5,000 to $20,000.', need: 'The dye pack jammer from Credit Check.', src: 'GM' });
e('b-watson', 'bank', 'Shorefront, Watson Bay', 'watson', 0, -6, { ch: 3, d: 'A small bank with medium security. Take: $5,000 to $20,000.', need: 'The dye pack jammer from Credit Check.', src: 'GM' });
e('b-wash', 'bank', 'Fleeca, Washington Beach', 'washington', -4, 10, { ch: 3, d: 'A small bank with high security. Take: $10,000 to $30,000.', code: 'Safe 1641 during Credit Check', need: 'The dye pack jammer from Credit Check.', src: 'GM' });
e('b-ocean', 'bank', 'Fleeca, Ocean Beach', 'ocean', 3, 6, { ch: 4, d: 'A large bank with high security. Take: $75,000 to $135,000.', src: 'GM' });
e('b-lombank', 'bank', 'Lombank, Downtown', 'downtown', 0, -4, { area: 1, d: 'The richest vault recorded: $126,000 to $205,000.', s: ['Decide on a loud or quiet route first. A route without police exists.', 'Clear the vault, the safe and the tills.'], src: 'GH' });
e('b-fleecadt', 'bank', 'Fleeca, Downtown', 'downtown', -5, 6, { area: 1, d: 'A vault worth $23,000 to $50,000 on paper. One run took $16,400.', src: 'GH HN' });
e('b-vcia', 'bank', 'Fleeca, VCIA', 'vcia', 12, -10, { area: 1, d: 'A vault by the airport, listed at $93,000 to $130,000. One run took only $17,600.', src: 'GH' });
e('b-tequesta', 'bank', 'Fleeca, Tequesta', 'tequesta', 8, -3, { area: 1, d: 'A vault listed at $62,000 to $98,000.', src: 'GH' });
e('b-bayside', 'bank', 'Lombank, Bayside', 'bayside', 2, 3, { area: 1, d: 'A small bank. One run took $15,300 in marked bills.', clash: 'One guide lists it in Crosstown.', src: 'GH HN' });
e('b-druthers', 'bank', 'Druthers State Bank', 'belville', 3, -4, { area: 1, d: 'A small bank in Belville. Take: $15,000 to $45,000.', src: 'GH HN LC' });
e('b-gibson', 'bank', 'Gibson Brothers Bank', 'capri', 2, 3, { area: 1, d: 'Capri\'s bank job. A towable ATM stands outside.', src: 'LC GH' });
e('b-quick', 'bank', 'Quick Buck, Hamlet', 'hamlet', 2, -5, { ch: 3, area: 1, d: 'A payday loan shop. Take: $5,000 to $15,000.', need: 'The dye pack jammer from Credit Check.', src: 'GM' });
e('b-cashflow', 'bank', 'Cash Flow', 'gellhorn', -2, 5, { area: 1, d: 'A payday loan shop. One run took $3,000, shared with a partner.', src: 'GH LC' });

/* ───────────── Jewelry and fences ───────────── */

e('j-siren', 'jewel', 'The Siren\'s Chest', 'keylento', 17, -6, { ch: 3, area: 1, d: 'A low-security jewelry store. Take: $1,000 to $10,000.', clash: 'One guide found no cash reward here.', src: 'GM HN GH' });
e('j-victoria', 'jewel', 'Victoria Lee Jeweler', 'capri', -4, -6, { ch: 3, area: 1, d: 'Medium security. Take: $9,000 to $20,000.', src: 'GM HN' });
e('j-blanc', 'jewel', 'Blanc & Giroux', 'decor', 3, 1, { ch: 3, area: 1, d: 'Medium security. Take: $14,000 to $25,000.', src: 'HN' });
e('j-brilliant', 'jewel', 'Brilliant Cuts', 'belville', -2, 5, { ch: 3, area: 1, d: 'Medium security. Take: $9,000 to $20,000.', src: 'HN' });
e('j-place', 'jewel', 'The Jewelry Place', 'balsero', -15, 1, { ch: 3, area: 1, d: 'Low security, in west Balsero. Take: $1,000 to $10,000.', src: 'HN' });
e('j-donovan', 'jewel', 'Donovan Banks & Co.', 'peacock', 3, 2, { ch: 3, area: 1, d: 'Part of Yasmani\'s Jewelry Jobs.', src: 'HN' });
e('j-richardson', 'jewel', 'Richardson Jewelry', 'downtown', 4, 3, { ch: 3, area: 1, d: 'Part of Yasmani\'s Jewelry Jobs.', src: 'HN' });
e('n-pawn', 'fence', 'Vice City Pawn', 'crosstown', 0, 5, { d: 'Buys collectible cards, doubloons and meteorites. Cards still count after you sell them.', src: 'GM' });
e('n-tyrone', 'fence', 'Tyrone', 'laperle', -8, 2, { ch: 3, area: 1, d: 'A fence in La Perle who also hands out lab jobs.', src: 'LC HN' });
e('n-yasmani', 'fence', 'Yasmani', 'littlecuba', 4, -3, { ch: 3, area: 1, d: 'The jewelry fence in Little Cuba.', src: 'LC HN' });
e('n-dunk', 'fence', 'Dunk\'s trailer', 'gellhorn', 14, 10, { ch: 2, area: 1, d: 'Port Gellhorn\'s fence.', src: 'LC' });
e('n-dorado', 'fence', 'Zenon\'s Pawn Shop', 'laperle', 5, -10, { area: 1, d: 'A pawn shop that also sells the Backdoor Hobo shotgun.', src: 'PT' });

/* ───────────── Towable ATMs ───────────── */

const ATM = ['Steal a tow truck. One is kept behind the Atomic auto parts yard in Hamlet.', 'Hook the ATM and pull it free.', 'Drive it to a fence and lose the police on the way.'];
e('a-hamlettow', 'atm', 'Tow truck for ATM jobs', 'hamlet', -9, 4, { d: 'The vehicle you need to pull ATMs out of the wall.', s: ['Look behind the Atomic auto parts yard in Hamlet.'], src: 'GH' });
e('a-15', 'atm', 'ATM by Marbles', 'ambrosia', 4, -6, { d: 'Paid about $7,200 in marked bills in one run.', s: ATM, src: 'GH' });
e('a-16', 'atm', 'ATM by the canal bridges', 'balsero', 13, -6, { d: 'In Balsero, by the Leonida Canal bridges. About $7,200.', s: ATM, src: 'GH' });
e('a-17', 'atm', 'ATM by Gibson Brothers Bank', 'capri', 5, 6, { d: 'About $7,200.', s: ATM, src: 'GH' });
e('a-19', 'atm', 'ATM by Fleeca, Key Lento', 'keylento', 15, -11, { d: 'About $7,200.', s: ATM, src: 'GH' });
e('a-20', 'atm', 'ATM by Barrage Gun Supply', 'southwind', 8, 1, { d: 'In Southwind. About $7,200.', s: ATM, src: 'GH' });
e('a-21', 'atm', 'ATM by Pollo Diablo', 'millport', 2, 4, { d: 'In Millport. About $7,200.', s: ATM, src: 'GH' });
e('a-22', 'atm', 'ATM by Taco Bomb', 'moreau', -4, 3, { d: 'In Moreau, West Kalaga. About $7,200.', s: ATM, src: 'GH' });
e('a-23', 'atm', 'ATM by Money Shift', 'gellhorn', 4, 3, { d: 'In Port Gellhorn. About $7,200.', s: ATM, src: 'GH' });
e('a-24', 'atm', 'ATM by Tactical Outlet Guns', 'belville', 8, 0, { d: 'In Belville. About $7,200.', s: ATM, src: 'GH' });

/* ───────────── Collectible cards ───────────── */

const card = (id: string, who: string, set: string, place: PlaceId, dx: number, dy: number, where: string[], o: Partial<Details> = {}) =>
  e(id, 'card', who, place, dx, dy, { d: `${set} card.`, s: where, src: 'BL', ...o });

card('k-garcia', 'Juan Carlos Garcia', 'Liberty City Swingers', 'keylento', 4, 4, ['Enter the garage in the middle of Key Lento.', 'Check the box.']);
card('k-pearson', 'Dartanyon Pearson', 'Liberty City Wrath', 'keylento', -5, -12, ['Break into the house in north-central Key Lento.', 'Look on the fireplace.', 'Read Trigger Happy issue 99 in the same house.']);
card('k-thelma', 'Thelma', 'Delight Dancers', 'keylento', 1, -5, ['Climb the concrete tower in the middle of the island.', 'Stop one floor below the top, in the control room.']);
card('k-taber', 'Lionel Taber', 'Los Santos Pounders', 'keylento', 42, 3, ['Go to the party house in the south-east corner.', 'Open the garage keypad.', 'Take the card, and the spider-web Coquette parked inside.'], { code: 'Garage 092319', src: 'BL GH' });
card('k-lopez', 'Santiago Lopez', 'Los Santos Panic', 'keylento', 10, 7, ['Walk west from Jason\'s house to the trailer.', 'Check the nightstand.'], { src: 'BL CC' });
card('k-lupin', 'Lupin de Juarez', 'Vice City Club de Futbol', 'keylento', -17, 6, ['Find the trailer east of The Rusty Anchor.']);
card('k-miles', 'D\'Angelou Miles', 'Liberty City Penetrators', 'keylento', -23, 12, ['Enter the long building directly south of The Rusty Anchor.', 'Check the box inside.']);
card('k-aimie', 'Aimie', 'Delight Dancers', 'keylento', -23, 7, ['Look in The Rusty Anchor\'s restroom.'], { src: 'CC' });
card('k-bernard', 'Marquise Bernard', 'Los Santos Panic', 'keylento', 40, -20, ['Go behind Kenton\'s shop.', 'Look on the barrel by the water container.'], { src: 'BL CC' });
card('k-silver', 'Drake Silver', 'America\'s Next Top set', 'keylento', 58, 9, ['Boat or swim to the islet east of the Key Lento Pay \'n\' Spray.', 'Look near the tent and deck chair.']);
card('k-purple', 'Georgia Purple', 'Nine1Nine', 'keylento', 8, -6, ['Enter the building beside the Key Lento Pay \'n\' Spray.', 'Check the small back room.']);
card('k-daisy', 'Daisy', 'Delight Dancers', 'keylento', -5, -5, ['Climb onto the roof of the smaller building beside the concrete tower.']);
card('k-immig', 'Immigrantasma', 'Right Wing', 'abismo', -12, 3, ['Go under the bridge west of Abismo Key.', 'Check the stall in the women\'s restroom.']);
card('k-pace', 'Pricilla Pace', 'Jack of Hearts', 'permit', 2, -1, ['Boat to the middle island of the Permit Keys.', 'Search the beach party site just north-east of the signpost.'], { need: 'A boat.' });
card('k-powers', 'Bryson Powers', 'Rookie', 'gellhorn', 1, 13, ['Go to the Starlet Motel laundry room.', 'Look in the washer.'], { src: 'BL CC' });
card('k-red', 'Red', 'Right Wing', 'gellhorn', -11, 5, ['Enter the abandoned funfair.', 'Check the bumper cars.']);
card('k-orange', 'Funny Bones', 'ED Comics', 'gellhorn', -4, -20, ['Climb the water tower in north Port Gellhorn.', 'The card is at the top.']);
card('k-spears', 'Charlie Spears', 'Vice City Flamingos', 'raceway', 12, -5, ['Find the restricted building by the helipad beside the raceway.', 'Go upstairs to the storage room.', 'Break open the locked box.']);
card('k-sam', 'Great Uncle Sam', 'Right Wing', 'gellhorn', 8, -19, ['Enter the trailer south of the stash house.', 'Read Off the Hook issue 54 while you are there.']);
card('k-pierce', 'Reggie Pierce', 'Vice City Manatees', 'gellhorn', 15, -14, ['Find the drive-in theater north of the Pay \'n\' Spray.', 'Climb onto the roof.']);
card('k-blue', 'Brianna Blue', 'Purple rarity', 'capri', 2, 15, ['Stop at the gas station in south Capri.', 'Check the back room.']);
card('k-velasco', 'Lalo Velasco', 'Liberty City Swingers', 'capri', 15, 12, ['Go to the mansion on the south-east edge of Capri.', 'Look in the garage.'], { need: 'Gold rarity.' });
card('k-femi', 'Femi-Nemesis', 'ED Comics', 'vcia', 12, -15, ['Go to the trailer by the lab, north-east of VCIA.']);
card('k-staks', 'Staks', 'Right Wing', 'crosstown', 6, -5, ['Go to the ground floor of the Chapter 3 apartment block.', 'Check the communal room toward the pool.'], { ch: 3 });
card('k-tracy', 'Tracy', 'Delight Dancers', 'salton', 7, 2, ['Find the water and sewage plant in East Salton.', 'Get in from the roof.', 'Search the top floor.']);
card('k-yamada', 'Ichiro Yamada', 'Liberty City Swingers', 'port', 1, 4, ['Enter the warehouses at the port terminal.', 'Look on the table. You also pass it in the Doggie Bag mission.']);
card('k-nicole', 'Nicole', 'Delight Dancers', 'hamletpen', -3, 9, ['Go to the apartments south of the Hamlet prison.', 'Enter the top-right flat in the middle row.']);
card('k-gomez', 'Xavier Gomez', 'Los Santos Corkers', 'hamlet', 22, 11, ['Find the car wash north-east of Boone Speedway.', 'Check the office.']);
card('k-mcvee', 'Nicky Mcvee', 'Vice City Narcos', 'watson', -2, 8, ['Find the small house south-west of Top Fun Drones.', 'Open the fridge.']);
card('k-chip', 'Chip', 'Delight Dancers', 'watson', -6, -9, ['Go to the houses at the north end of town, west side.', 'Search the bedroom.', 'Smash the flamingo behind the next house.']);
card('k-clemmons', 'Jonah Clemmons', 'Los Santos Corkers', 'watson', 2, 2, ['Find the small house just south-west of the Watson Bay safehouse.', 'Search the back bedroom.']);
card('k-alford', 'Delord Nathan Alford', 'Vice City Manatees', 'belville', -11, -8, ['Get into the abandoned laundry through the roof.', 'Search the ground floor, then open the wall safe.']);
card('k-illum', 'Illuminaughty', 'Legends of Ratface', 'belville', 0, -9, ['Go to the northern row of houses in the town centre.', 'Check the garage of the second house from the left in the middle block.', 'Look under the bed for a meteorite chunk.']);
card('k-braelynn', 'Braelynn', 'Nine1Nine', 'manifest', -44, -36, ['Drive to Hoffman Observatory on the western peak of North Kelly.', 'Climb the car wreck and scaffold to the open window.', 'Scan the tattoo magazine inside too.']);
card('k-stine', 'Robbie Stine', 'Liberty City Wrath', 'grayson', -10, 8, ['Find the building with the tall chimney, south of the gas station in West Kalaga.', 'Climb the ladder into the office.']);
card('k-taurua', 'Tusi Taurua', 'Vice City Manatees', 'tallaloko', 72, -40, ['Search the large warehouse in the north-east of East Lummox.']);
card('k-morgan', 'John Morgan', 'Vice City Manatees', 'casanova', 0, 4, ['Go to the south edge of Casanova Island.', 'Check the garage in the middle of the row.']);
card('k-brizz', 'Dominic Brizzolato', 'Vice City Manatees', 'catalan', 4, -5, ['Enter the oceanarium north-east of Catalan Key.', 'Look inside the shark-mouth display, by the turtle.'], { need: 'Gold rarity.' });

/* ───────────── WAiNK scans ───────────── */

const scan = (id: string, name: string, place: PlaceId, dx: number, dy: number, d: string, o: Partial<Details> = {}) => e(id, 'scan', name, place, dx, dy, { d, src: 'BL', ...o });

scan('w-plaque', 'Fatal Incursion Plaque', 'keylento', -44, 12, 'By the sea at the south-west point of Key Lento.');
scan('w-whale', 'The Wonder Whale', 'keylento', 26, 4, 'The large whale in front of the clothes shop of the same name.', { src: 'BL LE' });
scan('w-plunge', 'Plunge Masters mural', 'keylento', 29, 0, 'On the back wall of a house, slightly north-east of the Wonder Whale.');
scan('w-tower', 'Badger R&D Tower', 'keylento', 2, -1, 'The tall concrete tower west of the Pay \'n\' Spray.');
scan('w-poodle', 'Festive Poodle', 'keylento', 4, -15, 'A dog in the garden of the Christmas house, in the northern seafront row.');
scan('w-labrador', 'Cartoon Labrador', 'keylento', 39, 5, 'A dog at the party house in the south-east corner. Read Peche issue 69 inside.');
scan('w-herbie', 'Thicc Herbie', 'maroon', 5, 1, 'The blimp. Scan it from the viewpoint car park on the west side of Abismo Key.');
scan('w-carcass', 'Abismo Key Carcass', 'abismo', -3, 6, 'On the seaward edge of Abismo Key, directly south of the blimp. A meteorite chunk is beside it.');
scan('w-finger', 'Fingerpost', 'permit', -2, -1, 'A signpost hidden in the northern trees on the middle island.', { need: 'A boat.' });
scan('w-party', 'Beach Party Site', 'permit', 4, 1, 'Just north-east of the Fingerpost, on the same island.', { need: 'A boat.' });
scan('w-funfair', 'Gellhorn Funfair', 'gellhorn', -13, 2, 'The big wheel at the closed funfair.');
scan('w-halloween', 'Halloween House', 'capri', 9, -9, 'In the middle of the six-street grid south of Tortoise Lake. There is a flamingo in the garden.');
scan('w-lure', 'Large Lure', 'ocean', 1, 24, 'At the southern end of Vice Beach, south of Lucciano\'s.');
scan('w-oil', 'Gimme All Your Oil', 'stockyard', 9, -8, 'A large pistol sculpture, south of the mall and north-east of Stockyard Speedshop.');
scan('w-topiary', 'Belville Topiary', 'belville', 12, 4, 'A trimmed hedge in a back garden, south-east of the Celerica campus.');
scan('w-ruins', 'Imperial Spanish Ruins', 'kalaga', -62, 22, 'On top of the south-western peak in Mount Kalaga National Park.');
scan('w-hoffman', 'Hoffman Observatory', 'manifest', -48, -40, 'On the peak at the western end of North Kelly.');
scan('w-selkie', 'Selkie Hole', 'emerald', -6, 2, 'By the stairs at the dive spot, on the west edge of Emerald Springs.');
scan('w-skyride', 'Sky Ride', 'emerald', 5, 7, 'Look south from Black Bear Cafe in Emerald Springs.');
scan('w-aqua', 'Aqua Stadium', 'gloriana', 2, 17, 'The largest building in southern Gloriana Key.');
scan('w-noflush', 'No Flusher garage', 'ocean', -3, 18, 'The reward garage for the No Flusher tags, in south Ocean Beach.', { s: ['Scan ten tags with WAiNK. The tenth reveals the garage.', 'Read the note by the keypad.', 'Enter the code to claim the blue and black Thrax.'], code: '8554013', clash: 'One video shows a shorter code, 855413. Another guide puts the car on Starfish Island.', src: 'CC LM RC RG' });

/* ───────────── Styles, books and magazines ───────────── */

e('y-blush', 'style', 'Sunset Blush makeup', 'keylento', 9, -14, { d: 'A style magazine in a bedroom.', s: ['Break into the house on the northern coast of Key Lento.', 'Scan the magazine in the bedroom.'], src: 'BL' });
e('y-jason', 'style', 'Jason\'s books', 'keylento', 13, 10, { d: 'Four readable books in Jason\'s own house. The easiest place to start.', s: ['Search each room before you leave for the first time.'], ch: 1, src: 'CC' });
e('y-bombazo', 'style', 'Bombazo issue 2342', 'hamletpen', -8, 10, { d: 'A magazine in an apartment bathroom.', s: ['Go to the apartments south of the Hamlet prison.', 'Take the left-most row, bottom floor.', 'Look in the bathroom.'], src: 'BL' });
e('y-earweb', 'style', 'Ear Web Buzz Cut', 'hamlet', -14, 7, { d: 'A hairstyle magazine.', s: ['Find the trailer park just west of Righto Cash & Carry.', 'Scan the magazine in the trailer.'], src: 'BL' });
e('y-garnet', 'style', 'Goth Garnet makeup', 'hamlet', 4, -11, { d: 'A makeup magazine in a warehouse back office.', s: ['Enter the warehouse just north of Hamlet Police Department.', 'Check the back office.'], src: 'BL' });
e('y-cateye', 'style', 'Diamond Pink Cat Eye', 'belville', -5, -10, { d: 'A makeup magazine in a house full of mannequins.', s: ['Go to the northern row in the town centre.', 'Enter the left-most house.', 'Scan the magazine on the living room table.'], src: 'BL' });
e('y-remote', 'style', 'Remote Strike', 'southwind', 10, 4, { d: 'A book behind the closed bar east of Southwind.', src: 'BL' });
e('y-orca', 'style', 'Orca', 'southwind', -1, 8, { d: 'A book on a table in the tiki bar at the south of Southwind.', src: 'BL' });
e('y-starlet', 'style', 'Starlet Motel reading', 'gellhorn', -1, 11, { d: 'Magazines in the motel reception and kitchen.', ch: 2, src: 'CC' });
e('y-watch', 'style', 'Diamond watch', 'catalan', -1, 8, { d: 'A luxury watch on a balcony sofa.', s: ['Go to the big pool villa at the south end of Catalan Key.', 'Climb to the upper back balcony.', 'Check the corner of the blue sofa.'], src: 'HN' });
e('y-alcazar', 'style', 'Novak Alcazar watch', 'keylento', 37, 1, { d: 'A luxury watch in the yellow party house on Dolphin Drive.', s: ['Enter the party house.', 'Search the dresser.'], src: 'CC' });

/* ───────────── Flamingos and meteorites ───────────── */

e('p-mid', 'flamingo', 'Eccentric house flamingo', 'keylento', -11, 3, { d: 'In the garden of the oddly decorated house in mid-Key Lento.', src: 'BL' });
e('p-costa', 'flamingo', 'La Costa flamingo', 'capri', -8, 10, { d: 'Outside La Costa in south-west Capri, two blocks from Hair By Clair.', src: 'BL' });
e('p-hallow', 'flamingo', 'Halloween House flamingo', 'capri', 11, -7, { d: 'In the Halloween House garden.', src: 'BL' });
e('p-watson', 'flamingo', 'Watson Bay flamingo', 'watson', -3, -10, { d: 'Behind a house on the west side, at the north end of town.', src: 'BL' });
e('p-abismo', 'flamingo', 'Abismo Key flamingo', 'abismo', 9, 3, { d: 'On the south-east coast of Abismo Key.', src: 'BL' });
e('m-carcass', 'meteor', 'Carcass chunk', 'abismo', 0, 5, { d: 'Beside the Abismo Key Carcass, on the seaward edge.', src: 'BL' });
e('m-belpoint', 'meteor', 'Belpoint pier chunk', 'belpoint', 0, -10, { d: 'Under the pier at the north of Belpoint Island.', src: 'BL' });
e('m-sos', 'meteor', 'SOS beach chunks', 'lonely', -2, 1, { d: 'Two chunks on a lonely island south of Bobcat Key.', s: ['Boat to the island at night, when the chunks glow.', 'Take one from the SOS sign.', 'Cross to the opposite beach for the second.'], need: 'A boat.', src: 'BL' });
e('m-belville', 'meteor', 'Belville bedroom chunk', 'belville', 2, -11, { d: 'Under a bed in a garage, in the northern row of the town centre.', src: 'BL' });
e('m-selkie', 'meteor', 'Selkie Hole chunks', 'emerald', -9, 3, { d: 'Five chunks in the flooded tunnels.', s: ['Dive from the Selkie Hole stairs.', 'Explore each side tunnel.', 'Continue to the end for the Explorer\'s Knife.'], need: 'Enough air for a long dive.', src: 'BL' });
e('m-tower', 'meteor', 'Kalaga tower chunk', 'kalaga', 72, 32, { area: 1, d: 'In the rocks below the tower south-east of Killtelligence Provisions. The tower is also a BASE jump.', src: 'BL' });

/* ───────────── Underwater ───────────── */

e('u-plane', 'dive', 'Crashed plane', 'corsair', 60, -14, { w: 1, d: 'A wreck with a meteorite chunk in the chassis.', s: ['Go just east of the small island off the east end of Corsair Key.', 'Dive and search the chassis.'], need: 'A boat.', src: 'BL' });
e('u-heli', 'dive', 'Crashed helicopter', 'corsair', 38, 22, { w: 1, area: 1, d: 'A helicopter wreck in the waters around Corsair Key.', src: 'BL' });
e('u-cargo', 'dive', 'Sunken cargo ship', 'corsair', 56, 38, { w: 1, d: 'A cargo ship with a meteorite chunk inside.', s: ['From the helicopter wreck, head south-east.', 'Look for the seaweed.', 'Swim in through the hole in the side.'], need: 'A boat.', src: 'BL' });
e('u-yacht', 'dive', 'Crashed yacht', 'corsair', 8, 30, { w: 1, area: 1, d: 'A yacht wreck near Key Lento and Corsair Key.', src: 'BL' });

/* ───────────── Kenton's wrecks. Where each relic lies is in relics.ts. ───────────── */

e('u-kenton', 'treasure', 'Kenton\'s shop', 'keylento', 40, -20, { ch: 1, d: 'The Island Dreams boat charter, where Kenton Rees starts the treasure hunt and buys what you find.', s: ['Finish Island Dreams, an early Jason mission.', 'Wait for Kenton to get in touch. Purple search areas then appear at sea.', 'Take the scuba gear from the back of his yellow boat or from the dock.', 'Bring your finds back, go up to his counter and choose Treasures.'], clash: 'Kenton is reported to leave at the end of Chapter 1 and come back in Chapter 2 or 3.', src: 'KG VY BM CC BL' });
e('w-ocio', 'treasure', 'Nuestra Señora del Ocio', 'keylento', 95, -60, { w: 1, ch: 1, d: 'The practice wreck from the Island Dreams mission. It holds 10 gold doubloons instead of relics, and isn\'t one of the seven sets.', s: ['Head out to the east of Key Lento, past the small island offshore.', 'Sweep the sand beside the low rocks on the east side of the wreck.', 'Keep digging there. One dig can turn up more than one doubloon.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', src: 'BM KG VY' });
e('w-noche', 'treasure', 'Nuestra Señora de la Noche', 'keylento', 0, 40, { w: 1, d: 'The biggest set, with seven relics. One of the first wrecks Kenton sends you to.', s: ['Go to the search area closest to the south end of Key Lento, not the one by Abismo Key.', 'Lap the hull from bow to stern. Six of the relics are in or beside it.', 'Swim out to the buried chest for the seventh.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', clash: 'One guide puts the buried chest west of the stern. Its marker is to the east.', src: 'KG TW BM VY' });
e('w-etica', 'treasure', 'Nuestra Señora de la Ética Laxa', 'abismo', 50, 5, { w: 1, d: 'The southernmost wreck, with five relics. One of the first wrecks Kenton sends you to.', s: ['Boat east from Abismo Key to the southern search area.', 'Start at the opening in the middle of the hull. Three relics are close to it.', 'Check the sand to the east, then head south to the buried chest.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', src: 'KG TW BM VY' });
e('w-torres', 'treasure', 'Urca de Cinco Torres', 'keylento', 5, 25, { w: 1, d: 'Six relics, just east of the small hook-shaped island. Opens after the first wrecks.', s: ['Find the hook-shaped island south of Key Lento and stop on its east side.', 'Work around the wreck. The relics are spread out on every side of it.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', src: 'KG TW BM VY' });
e('w-lujuriosa', 'treasure', 'Nuestra Señora Lujuriosa', 'keylento', -8, 30, { w: 1, d: 'Six relics, between the hook-shaped island and the longer one below it. Opens after the first wrecks.', s: ['Dive this straight after Urca de Cinco Torres. They\'re only a short boat ride apart.', 'Swim a full lap of the hull before you surface.', 'Look in the coral to the west for the buried chest.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', src: 'KG TW BM VY' });
e('w-sierra', 'treasure', 'Urca de Santa Sierra', 'keylento', 40, 35, { w: 1, d: 'Six relics, most of them sailors\' instruments. It lies further out than the others and joins the map later.', s: ['Boat out past the small islands, to the east of the other wrecks.', 'Use the torn red sails as your landmark.', 'Finish at the big coral-covered rock to the north.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', src: 'KG TW BM VY' });
e('u-bobcat', 'treasure', 'Bobcat Dive Site', 'bobcat', -24, 8, { w: 1, d: 'Six pirate relics on the open seabed. There is no wreck here.', s: ['Boat out to sea from Bobcat Key.', 'Stop in the middle of the search area and sweep outwards with the detector.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', clash: 'Guides and markers disagree about which side some of these lie on, so trust the detector.', src: 'KG TW VY' });
e('u-belpoint', 'treasure', 'Belpoint Strait', 'belpoint', 26, 30, { w: 1, d: 'Five relics in a channel between two underwater cliffs. There is no wreck here.', s: ['Boat to the water off the south end of Belpoint Island.', 'Start with a full oxygen bar, because this is a deep dive.', 'Drop into the channel and follow it.'], need: 'Scuba gear, which comes with the metal detector. Look on the back of Kenton\'s boat or on the dock by his shop.', src: 'KG TW VY' });

/* ───────────── Rare vehicles ───────────── */

e('v-drank', 'car', 'Purple Drank Emerus', 'port', -2, -4, { d: 'A purple hypercar behind the fence at Chatfield Storage and Logistics, Waxman Island.', s: ['Clear the guards.', 'Get through the fence or gate.', 'Drive it out.'], clash: 'Most guides say it has no tracker. One video shows one.', src: 'RS RG RC' });
e('v-penumbra', 'car', '\'97 Penumbra FF', 'vespucci', 2, -3, { d: 'A tuner coupe in a Vespucci Island garage. All four car guides list it.', s: ['Cross the Rialto Islands bridge from Vice Beach.', 'Find the villa with the small green gate near Neptune Circle.', 'Use the side door, then open the garage from inside.', 'Register it with Moses for about $6,500.'], src: 'RX RS RG RC' });
e('v-ruby', 'car', 'Royal Ruby Emerus', 'vespucci', 3, 2, { d: 'A red hypercar at a guarded Vespucci Island house.', s: ['Avoid the front gate, where the guards stand.', 'Go round the side, behind the hedge.', 'Take it from the covered garage.'], need: 'Registering costs about $29,900.', src: 'RS RG' });
e('v-charred', 'car', 'Charred Toros', 'laperle', -8, -6, { d: 'A gold SUV that fades to black, in a trap house front yard.', s: ['Go to the house off NW 10th Ave, south of the interchange.', 'Come in over the side or back fence.', 'It is unlocked. The gang reacts when you leave.'], need: 'Registering costs at least $8,950.', src: 'RS RG RC' });
e('v-lustrous', 'car', 'Lustrous Toros', 'casanova', -1, 1, { ch: 3, d: 'A gold SUV in a mansion garage.', s: ['Go to the south side of Casanova Island.', 'Climb the black iron gate.', 'Clone the key and drive out.'], need: 'Key Cloner.', src: 'RS RG RC' });
e('v-goldrush', 'car', 'Gold Rush Tempesta', 'washington', 2, -8, { ch: 3, d: 'A gold supercar at Crimson Palms Condominiums.', s: ['Enter the condo parking garage.', 'Check the covered bays on the upper level.', 'If it isn\'t there, try outside Cirque de Cuisine on Shore Drive.'], need: 'Key Cloner. It has an advanced tracker.', clash: 'One guide says these are two different cars.', src: 'RS RG RC' });
e('v-dubsta', 'car', 'Gilded Dubsta', 'starfish', -4, 0, { ch: 3, d: 'A gold off-roader in a house garage at the west end of Starfish Island.', need: 'Key Cloner. Registering costs $20,750.', src: 'RS RC' });
e('v-furia', 'car', 'Big Cat Furia', 'starfish', 4, -1, { ch: 3, d: 'A leopard-print supercar by the fountain of a gated mansion.', need: 'Key Cloner. Registering costs $66,250.', clash: 'One guide puts a Furia at Peacock Estates instead.', src: 'RS RC' });
e('v-rsx', 'car', 'Itali RSX', 'vespucci', -2, -3, { ch: 3, d: 'A supercar behind a wooden gate at the north end of Vespucci Island.', s: ['Open the garage with the wall panel.', 'Clone the key.', 'Drive out through the gate.'], need: 'Key Cloner.', src: 'RS RG RC' });
e('v-thraxtrailer', 'car', 'Thrax on a trailer', 'hamlet', 24, 19, { ch: 3, d: 'A hypercar on a trailer at Boone Speedway.', need: 'A way to remove the tracker. The car on the trailer can change between visits.', src: 'RS RC' });
e('v-vitello', 'car', 'Pegassi Vitello', 'waning', 6, 8, { d: 'A supercar in a gated villa off Flamingo Parkway.', s: ['Hop the villa fence.', 'Check the garage nearest the house, right of the entrance.', 'Leave through the main gate.'], src: 'RX RC' });
e('v-growler', 'car', 'Vanessa\'s pink Growler', 'laperle', 2, -3, { ch: 3, story: 1, d: 'A pink sports car in a Del Rio Boulevard lockup. You can miss it.', s: ['Use the laptop in the Chapter 3 apartment.', 'Answer the questions in this order: Muffins, Queen, 15.', 'Read the chat for the garage code.', 'Open the lockup beside Auntie\'s Place.'], code: '92665', need: 'Do this before you leave the apartment in Chapter 4.', src: 'RG RC HN' });
e('v-hogstars', 'car', 'Wrapped Gauntlet', 'ambrosia', 9, 11, { d: 'A muscle car inside the Hog Stars building.', s: ['Climb to the roof.', 'Drop in through the skylight.', 'Open the garage from inside.'], need: 'Registering costs about $8,500.', src: 'RS RG RC' });
e('v-hellfire', 'car', 'Gauntlet Hellfire', 'hamlet', 19, 5, { d: 'A muscle car in a gang-held scrapyard off Galerina Street, near Boone Speedway.', src: 'RX' });
e('v-banshee', 'car', 'Bravado Banshee', 'capri', -10, -2, { d: 'A sports car outside the Sweetbay Inn.', s: ['Go to East Buckley Drive at about 3 a.m.', 'If it isn\'t there, come back another night.'], clash: 'One guide puts it in a Southside showroom instead.', src: 'RX RG' });
e('v-elegy', 'car', 'Drift Elegy', 'raceway', -8, 5, { ch: 2, d: 'A drift car in a raceway garage.', s: ['Enter by the side door and go through the offices.', 'Remove the tracker before you register it.'], need: 'Registering costs about $14,000.', src: 'RS RG' });
e('v-pixel', 'car', 'Pixel Elegy', 'capri', 13, 4, { ch: 3, d: 'A tuner car in a yellow shipping container.', s: ['Go to the back of the Capri construction yard.', 'Find the container behind the toilet and wooden crate.', 'Cut the lock.'], need: 'A cut-off tool.', src: 'RG' });
e('v-infernus', 'car', 'Pegassi Infernus', 'crosstown', -4, 4, { d: 'A classic supercar on level seven of the police garage on NW 9th Street.', s: ['Wait for the gate to open.', 'Follow the ramps up to level seven.', 'Check for a tracker before you deliver it.'], src: 'RX' });
e('v-bobcat', 'car', 'Applesauce Bobcat', 'manifest', -20, 6, { d: 'A pickup in a coded garage at Father Scrumpy\'s orchard, west of Manifest Canyon.', code: '360782', src: 'HN' });
e('v-revenant', 'car', 'Revenant Gauntlet', 'ambrosia', -26, -20, { area: 1, d: 'A muscle car in a barn north-west of Ambrosia.', need: 'Sells for $6,095 or costs $23,750 to register.', src: 'GH' });
e('v-kitcar', 'car', 'Wyman\'s kit car', 'capri', -12, -13, { d: 'In a garage on the north-west finger of Capri.', clash: 'One guide says Wyman\'s cars are only in the Ultimate Edition.', src: 'BL' });
e('v-wreck', 'car', 'Wyman\'s wreck', 'gellhorn', 10, 15, { d: 'At the end of the southbound road, to the left of the Dirt Merchants bike shop.', clash: 'One guide says Wyman\'s cars are only in the Ultimate Edition.', src: 'BL LM' });
e('v-pizza', 'car', 'Pizza delivery car', 'keylento', 20, -9, { d: 'In front of Cousin Carlo\'s, east of Coastal Auto Care.', src: 'BL' });

/* ───────────── Activities ───────────── */

e('x-jump', 'fun', 'Lower bridge stunt jump', 'keylento', -49, 12, { d: 'On the lower bridge between Abismo Key and Key Lento.', src: 'BL' });
e('x-meditate1', 'fun', 'Balcony meditation', 'keylento', 16, 12, { ch: 1, d: 'On Jason\'s balcony. Raises your Focus stat.', src: 'GS' });
e('x-meditate2', 'fun', 'Kalaga ascent meditation', 'kalaga', -4, -14, { d: 'The last spot on the climb up Mount Kalaga.', src: 'GS' });
e('x-jutting', 'fun', 'Jutting Cliff meditation', 'kalaga', 28, 48, { area: 1, d: 'North of Kalaga Reservoir.', src: 'BL' });
e('x-griffin', 'fun', 'Griffin Shooting Range', 'balsero', -9, -11, { d: 'A shooting range in north-west Vice City. There is an award for 18 gold medals.', src: 'GS' });
e('x-rodgers', 'fun', 'Rodgers Ranch & Shooting Range', 'gellhorn', 23, 6, { area: 1, d: 'Shoot targets and buy guns. The waiver costs $5.', src: 'GM' });
e('x-raceway', 'fun', 'Gellhorn International Raceway', 'raceway', 0, 0, { d: 'The biggest circuit in the state, with 11 races.', src: 'GM LC LE' });
e('x-boone', 'fun', 'Boone Speedway', 'hamlet', 22, 17, { d: 'Two races.', src: 'LC' });
e('x-ambrace', 'fun', 'Ambrosia Raceway Park', 'ambrosia', -10, 18, { area: 1, d: 'Two races.', src: 'GM LC LE' });
e('x-hoop', 'fun', 'Starfish Island hoop', 'starfish', 0, -3, { d: 'In the front garden of the north-middle mansion.', src: 'BL' });
e('x-dino', 'fun', 'Dino Golf', 'frogswater', 4, 2, { area: 1, d: 'Mini golf and batting cages.', src: 'PT' });
e('x-muscle', 'fun', 'Muscle Sands', 'ocean', 7, -3, { d: 'An outdoor gym on the sand.', src: 'GS' });

/* ───────────── Safehouses ───────────── */

e('h-jason', 'home', 'Jason\'s house', 'keylento', 15, 8, { ch: 1, d: 'Your first safehouse. Four repair projects improve it.', src: 'GB GS LC' });
e('h-starlet', 'home', 'Starlet Motel', 'gellhorn', 0, 15, { ch: 2, story: 1, d: 'The Chapter 2 safehouse, on the old highway in Port Gellhorn.', src: 'GM GB GS LC' });
e('h-yhotel', 'home', 'Y Hotel, room 701', 'washington', 0, 5, { ch: 4, story: 1, d: 'The Chapter 4 safehouse. Seventh floor, at the far end of the hall.', src: 'GM GB LC' });
e('h-lucia', 'home', 'Lucia\'s apartment', 'crosstown', 8, -2, { ch: 3, story: 1, area: 1, d: 'A safehouse in Crosstown.', src: 'LC' });
e('h-bayside', 'home', 'Bayside Apartments 201', 'bayside', -3, -3, { story: 1, area: 1, d: 'A Vice City safehouse.', src: 'LC' });
e('h-pegassi', 'home', 'Pegassi Residences', 'tequesta', 3, -9, { story: 1, area: 1, d: 'A property in Tequesta Retreat with space for three cars.', clash: 'One guide lists it as a garage, another as a safehouse.', src: 'GB LC' });
e('h-paradise', 'home', 'Paradise Garage', 'watson', 7, -3, { ch: 2, d: 'A garage for vehicles and stolen goods.', need: 'Ultimate Edition, plus the Daily Driver mission.', src: 'GM GB LE' });

/* ───────────── Services, transport, landmarks ───────────── */

e('r-vbh', 'service', 'Vice Beach Hospital', 'washington', -4, 22, { area: 1, d: 'A hospital on Penmarch Isle.', src: 'GM' });
e('r-southside', 'service', 'Southside Hospital', 'southside', 8, 5, { area: 1, d: 'A hospital in Southside.', src: 'GM' });
e('r-rockridge', 'service', 'Rockridge Hospital', 'rockridge', -3, -8, { area: 1, d: 'A hospital in Rockridge.', src: 'GM' });
e('r-belville', 'service', 'Belville Hospital', 'belville', -7, 9, { area: 1, d: 'Leonard County\'s hospital.', src: 'GM' });
e('r-vbpd', 'service', 'Vice Beach Police Department', 'ocean', 0, -3, { d: 'On Shorefront Avenue.', src: 'GM' });
e('r-gellhorn', 'service', 'Port Gellhorn police station', 'gellhorn', 9, 5, { area: 1, d: 'The Port Gellhorn station.', src: 'GM' });
e('r-ambrosia', 'service', 'Ambrosia Police Department', 'ambrosia', -5, 3, { area: 1, d: 'The Ambrosia station.', src: 'GM' });
e('r-hamlet', 'service', 'Hamlet Police Department', 'hamlet', 5, -7, { d: 'A magazine is hidden in the warehouse just north of it.', src: 'BL' });
e('r-saltonfire', 'service', 'Salton fire station', 'salton', 1, -7, { area: 1, d: 'City fire and rescue.', src: 'GM HN' });

e('q-vcia', 'travel', 'Vice City International', 'vcia', 0, 0, { d: 'The main airport.', src: 'GS LC SC' });
e('q-milezero', 'travel', 'Mile Zero Air Station', 'milezero', -3, -1, { d: 'A military airfield. Stay out unless you want the police.', src: 'GS LC' });
e('q-watson', 'travel', 'Watson Bay Airport', 'watson', 13, 10, { area: 1, d: 'A small airstrip near Grassrivers.', src: 'LE' });
e('q-wildhog', 'travel', 'Wild Hog Airfield', 'gellhornR', 10, 28, { area: 1, d: 'A rural airfield in Kelly County.', src: 'GS' });
e('q-brian', 'travel', 'Brian\'s Boat Works & Marina', 'keylento', 6, 16, { d: 'A boatyard close to Jason\'s house. The best place to get a boat early on.', src: 'GM GB GS LE' });

e('o-anchor', 'sight', 'The Rusty Anchor', 'keylento', -22, 9, { d: 'Key Lento\'s bar. Two cards are within a minute\'s walk.', src: 'LE BL' });
e('o-nine', 'sight', 'NINE1NINE', 'downtown', -1, -9, { area: 1, d: 'A Downtown nightclub. Rare cars sometimes park in its valet bays.', src: 'GB RS LE' });
e('o-vault', 'sight', 'The Vault', 'downtown', 6, -7, { area: 1, d: 'A Downtown nightclub with DJ sets.', src: 'GM' });
e('o-jack', 'sight', 'Jack of Hearts', 'crosstown', -2, -1, { d: 'A club on Miramar Drive. The studio upstairs holds a unique playlist.', src: 'GB GS LE' });
e('o-effluvia', 'sight', 'Effluvia', 'ocean', 0, -14, { area: 1, d: 'A rooftop bar.', src: 'GB LE' });
e('o-ocean', 'sight', 'Ocean View Hotel', 'ocean', 5, 1, { d: 'A beachfront landmark on Shore Drive.', src: 'GB LE' });
e('o-mall', 'sight', 'Evergreen Mall', 'waning', -4, -3, { area: 1, d: 'Clothes and shoe stores.', src: 'LC LE' });
e('o-megamundo', 'sight', 'Megamundo', 'downtown', 3, -1, { area: 1, d: 'A mall on Catalan Blvd.', src: 'GB LE' });
e('o-refinery', 'sight', 'Allied Crystal refinery', 'ambrosia', 14, 18, { area: 1, d: 'The sugar refinery that dominates Ambrosia.', src: 'LE' });
e('o-visitor', 'sight', 'Grassrivers Visitor Center', 'grassrivers', 18, -10, { area: 1, d: 'A starting point for the wetlands.', src: 'LE' });
e('o-rideout', 'sight', 'Rideout Customs', 'stockyard', -2, 3, { area: 1, d: 'A custom car shop.', src: 'LE' });
