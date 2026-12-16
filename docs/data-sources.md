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

These folders are in `.gitignore` and never go into a build. They hold fan-made maps from before the game came out, plus screenshots. That project describes its tiles as public domain, but the underlying game artwork belongs to its owners. Decide for yourself before you publish them anywhere.
