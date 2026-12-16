# Data sources

## The drawn map

The coastline, terrain, roads, buildings and icons are original to this project. It's a schematic, not a copy of the game's map. Farms, streams, back roads and other country scenery are made up to fill the land, so they don't mark real places in the game. Place names and their rough layout come from published guides.

## Pins

- **Guide entries** (`src/data/entries.ts`) are written for this project from published guides. Each lists its sources, and notes where guides disagree.
- **Imported markers** (`src/data/markers.json`) come from [GTAVIMap](https://jeanropke.github.io/GTAVIMap/) by jeanropke, whose site allows reuse of the data it collected, subject to the rights of the game's owners. Only names, categories, positions and door codes are used.

Nothing has been checked in the game itself.

## Local tiles and photos

If a `tiles/` or `photos/` folder sits in the project root, the dev and preview servers offer it in the **Map** menu. The format is the one used by [gta6map](https://github.com/gta6map/gta6map.github.io):

```
tiles/<author>,<version>/<level>/<level>,<row>,<column>.jpg
photos/<landmark id>,ig.jpg     in the game
photos/<landmark id>,irl.jpg    real life
```

The drawings other fans added on top, such as `rickrick,2`, are off at first. Turn them on with **Add other fans' drawings** in the **Map** menu. Building heights in the 3D view are guesses, because the maps only show outlines.

A map kept in one [PMTiles](https://github.com/protomaps/PMTiles) file on the web works too. Describe it in `tiles/<id>.json`, and the dev server fetches only the pieces on screen:

```json
{
  "name": "Real map",
  "archive": "https://example.com/map.pmtiles",
  "top": [8, 127, 127],
  "levels": 9,
  "corner": [-15872, 13312],
  "size": 24576,
  "pixels": 256,
  "credit": "Who owns the picture, shown on the map"
}
```

`top` is the tile that shows the whole square (level, column, row). `corner` and `size` say which part of the game world it covers, starting from the north-west. Pins with exact game coordinates land exactly on a map like this. The rest are marked as a rough position.

These folders are in `.gitignore` and never go into a build. They hold fan-made maps from before the game came out, plus screenshots. That project describes its tiles as public domain, but the underlying game artwork belongs to its owners. Decide for yourself before you publish them anywhere.

## The measured land

If a `survey/` folder sits in the project root, the Scenic and Streets maps use the state's real shape instead of Afterglow's invented one. Every pin with game coordinates then sits exactly where it does in the game.

`tools/survey/` makes that folder in two steps. The first fetches two levels of a map described in `tiles/<id>.json` (macOS only). The second reads them, works out what each colour means, and stores only measurements: distances to the shore, roads, driveways and buildings, road and railway lines, the outline and roof shape of every building, and hill heights taken from the markers. No picture is kept.

```
npx tsx tools/survey/get-tiles.ts <id> 6 <coarse folder>
npx tsx tools/survey/get-tiles.ts <id> 7 <fine folder>
node --max-old-space-size=16000 --import tsx tools/survey/build-survey.ts <coarse folder> <fine folder> <marker folder>
```

It takes about ten minutes. Add `--buildings` to read only the buildings again.

Heights are known for a few hundred roofs, where a marker stands on top. Other buildings get an estimate from those around them.

Like `tiles/`, the folder is in `.gitignore` and never goes into a build, because the shapes were measured from the game's own map. Decide for yourself before you publish it.
