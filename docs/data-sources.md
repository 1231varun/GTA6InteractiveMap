# Data sources

## The drawn map

This is the spare map, shown only when the [measured land](#the-measured-land) can't be loaded. The coastline, terrain, roads, buildings and icons are original to this project. It's a schematic, not a copy of the game's map. Farms, streams, back roads and other country scenery are made up to fill the land, so they don't mark real places in the game. Place names and their rough layout come from published guides.

## Pins

- **Guide entries** (`src/data/entries.ts`) are written for this project from published guides. Each lists its sources, and notes where guides disagree.
- **Imported markers** (`src/data/markers.json`) come from [GTAVIMap](https://jeanropke.github.io/GTAVIMap/) by jeanropke, whose site allows reuse of the data it collected, subject to the rights of the game's owners. Only names, categories, positions and door codes are used.

- **Details** (`src/data/details.json`) hold what newer guides say about a pin or a kind of pin, in our own words: what it is, the steps, what you need, what you get, and where guides disagree. Every entry points to the pages it's based on and to YouTube tutorials. `details.ts` unpacks it and explains the short names.
- **Corrections** (`src/data/corrections.ts`) list entries that turned out to be duplicates, wrong or in the wrong place, and give every written entry its real coordinates. On 17 December 2026 all pins were compared with GTAVIMap and, as a second opinion, Open GTA 6 Map (CC BY 4.0). About nine in ten have the same kind of thing within 45 m in both. Most of the rest are random events that only one of them lists. Ten pins are marked as approximate, because neither gives the spot.
- **Chapters** (`src/data/chapters.json`) say when things can be done: the mission that closes each of the five chapters, what closes with it, what opens in it, and what guides say can always wait. It was put together on 18 December 2026 from about twenty published "missables" guides, in our own words, and every entry names its pages. Where only one guide says something, or guides disagree, the entry is marked as unsure. Four sites couldn't be read, so they aren't used. Things that only exist inside one mission are kept apart from free roam, and no guide lists random events by chapter. `chapters.ts` unpacks it.
- **Loot** (`src/data/loot.json`) says what each place pays and how sure that is. On 19 December 2026, 449 pages on 72 sites were read one by one, and what each page says about each place was written down apart from the others: the take on the game's map card, what whole runs made, the cash in safes, and each kind of goods. A figure's confidence is the number of different sites whose figures fit together, within a tenth. Figures that don't fit are kept as a note and left out of the range. A site that only repeats another, credits another for its figures or puts other guides together counts with its source or not at all, and one site that says its pages are written by AI from other outlets isn't counted. 250 places have loot of their own from 260 pages on 44 sites: for 131 of them two or more sites agree on the whole take, for 83 only one site gives it, and for 36 guides name the goods without a total. Kinds of place that guides describe with one figure for all, such as towable ATMs, carry that figure as typical. The old "what you get" sentences were then checked against the same pages, and every figure no page supports was taken out. Seven sites refused to be read, so they aren't used. `loot.ts` unpacks it.
- **The check** (`npm run data:check`) puts every pin on the real land, and fails if one has no coordinates or lies out at sea.
- **Stations and landmarks** (`src/data/stations.ts`, `landmark-sites.ts`, `airbase.ts`, `runways.ts`) place police stations, towers, the air base and so on. Police stations, hospitals and runways were measured for this project. The rest come from [GTADB](https://map.gtadb.org/) (CC BY 4.0).

A few rules keep this honest:

- Facts are reworded, never copied. A check against the source pages found no shared run of words longer than a short direction.
- Positions are only used from sources that allow it. LibertyCity.net doesn't, so nothing is placed from its map.
- IGN doesn't let tools read its pages, so pins link to a search of its guide instead of claiming it as a source.
- Every video was confirmed to exist, with the title and channel shown. Nobody has watched them all, so a few may cover a pin only briefly.

Nothing has been checked in the game itself.

## Local photos

If a `photos/` folder sits in the project root, the dev and preview servers add its pictures to a few landmark pins. The names are the ones used by [gta6map](https://github.com/gta6map/gta6map.github.io):

```
photos/<landmark id>,ig.jpg     in the game
photos/<landmark id>,irl.jpg    real life
```

The folder is in `.gitignore` and never goes into a build, because the pictures belong to their owners.

## The measured land

The Scenic and Streets maps use the state's real shape, so every pin with game coordinates sits exactly where it does in the game. The measurements are in `public/survey/` and are part of the published site.

`tools/survey/` makes that folder in two steps. The first fetches two levels of a map kept in a [PMTiles](https://github.com/protomaps/PMTiles) file (macOS only). Describe it in `tiles/<id>.json`:

```json
{
  "name": "Source",
  "archive": "https://example.com/map.pmtiles",
  "top": [8, 127, 127],
  "levels": 9
}
```

`top` is the tile that shows the whole square (level, column, row). The second reads them, works out what each colour means, and stores only measurements: distances to the shore, roads, driveways and buildings, road and railway lines, the outline and roof shape of every building, and the hills. No picture is kept.

```
npx tsx tools/survey/get-tiles.ts <id> 6 <coarse folder>
npx tsx tools/survey/get-tiles.ts <id> 7 <fine folder>
node --max-old-space-size=16000 --import tsx tools/survey/build-survey.ts <coarse folder> <fine folder> <marker folder>
```

It takes about twelve minutes. Add `--buildings` or `--hills` to redo only those.

- **Hills** (`hills.ts`): the source is shaded as if lit from the north-west, so how light the ground is drawn gives its slope. That, the height of each marker and the level of the sea are solved together. Half the markers held back as a test came out within 1.4 m, and within 6 m in the mountains.
- **Roads** (`strokes.ts`): each road's true centre is found by looking for both edges along the way, then smoothed into a curve. Its edges are drawn from that curve wherever they agree with the source.
- **Signs** (`signs.ts`): helipads, police stations and hospitals are read from the small signs on their roofs.

Two things the survey got wrong are put right while the map loads, so the files don't have to be built again: roads taken for water (`src/domain/dry-roads.ts`), and jetties and posts taken for land (`platforms.ts`). Things the game's map shows on the sea floor, such as the Freighter Wreck, are listed under `OPEN_WATER` in `landmark-sites.ts` and left out. Ships, stilt houses and old bridges look like any other building in the survey, and are told apart by their shape and the water around them (`at-sea.ts`).

Heights are known for a few hundred roofs, where a marker stands on top. Other buildings get an estimate from those around them.

The shapes were measured from the game's own map, which belongs to Rockstar Games and Take-Two, using the tiles of [GTAVIMap](https://jeanropke.github.io/GTAVIMap/). Publishing them was a deliberate choice by the owner of this repository. If a rights holder objects, revert the commit that added `public/survey/`, and the site goes back to the drawn map. The old files stay in the repository's history until that's rewritten.

The `tiles/` folder, with any pictures of the game's map, stays in `.gitignore` and never goes into a build.
