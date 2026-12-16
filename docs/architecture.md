# Architecture

Afterglow uses a hexagonal (ports and adapters) structure. Dependencies only point inwards, and ESLint enforces it.

```
adapters  ──▶  application  ──▶  domain
(three.js, the page,    (use cases        (plain rules,
 storage, sync, tiles)   and ports)        no libraries)
```

| Layer       | Folder            | What belongs there                                                                                  | May import          |
| ----------- | ----------------- | --------------------------------------------------------------------------------------------------- | ------------------- |
| Domain      | `src/domain`      | Landform, projection, pins, clustering, progress merging, tile maths                                | Nothing else        |
| Application | `src/application` | `Guide` (pins, filters, progress), `BaseMaps` (which map is showing), `ports.ts`                    | Domain              |
| Adapters    | `src/adapters`    | `three` draws, `ui` is the page, plus `pages` (the guides), `storage`, `sync`, `images` and `tiles` | Application, domain |
| Data        | `src/data`        | Places, guide entries, imported markers, roads, landform control points                             | Domain types        |

`src/main.ts` is the only file that knows every layer. It creates each adapter and hands it to the use cases.

## Ports

All ports are in [`ports.ts`](../src/application/ports.ts). To swap something out, write a new adapter and change one line in `main.ts`.

| Port              | Today                   |
| ----------------- | ----------------------- |
| `MapRenderer`     | `ThreeMapRenderer`      |
| `StateRepository` | `LocalStorageState`     |
| `ProgressSync`    | `HostedPageSync`        |
| `ImageRepository` | `IndexedDbImages`       |
| `ImageDecoder`    | `CanvasImageDecoder`    |
| `LocalMapLibrary` | `DevServerMapLibrary`   |
| `FootprintReader` | `WorkerFootprintReader` |
| `Notifier`        | `Toast`                 |

## Positions and frames

Pins are stored in game coordinates where those are known. A `MapFrame` turns them into positions on whichever base map is showing:

- **Scenic and Streets** use a thin-plate spline, because the drawn map has its own shape.
- **Tiles** use a plain scale, because the tile grid is already in game units.
- **Your own image** uses a transform worked out from the landmarks you tap.

A pin moved on one base map is saved in game coordinates, so it lands in the right place on the others.

## The countryside

Everything between the towns is generated, the same way on every visit:

- `landform.ts` lays the streams and decides where farmland, forest and swamp go. `fields.ts` holds the field pattern. The ground shader uses the same numbers, so hedges line up with fields.
- `countryside.ts` places farms, cabins, stilt houses, jetties and poles along the roads, clear of water and enterable places.
- `npm run data:roads` plans the roads, including the back roads, and saves them in `src/data/roads.json`.

## Buildings on tiles

Tile maps are flat pictures, so the 3D view reads the buildings off them:

1. A worker picks out the grey each author uses for buildings (`src/data/tile-authors.ts`).
2. `footprints.ts` traces each shape into an outline.
3. `skyline.ts` guesses a height from its size and the part of town. The maps don't record real heights.
4. `tile-buildings.ts` raises the outline into a building.

## Working offline

`tools/service-worker.js` runs in the visitor's browser and answers from the saved copy first. `tools/build-offline.ts` fills in its file list as the last step of a build, so it must run after everything else has been written. `src/adapters/offline` registers it and handles installing. If saving fails, the site carries on as normal.

## Drawing quickly

- Buildings and trees are instanced and split into chunks. Chunks off screen are skipped, and distant ones use simpler shapes.
- Roads and coastline are drawn in the ground shader from distance fields, so they stay sharp at any zoom.
- Phones get a lighter version (see `quality.ts`). If frames run slow, the renderer drops the glow effects first, then some sharpness.
- Pins are painted on one canvas, because thousands of page elements are slow. Each kind is drawn once and reused. Pointing at a pin only repaints it and never moves it. For keyboards and screen readers, the same pins are in the **List** tab and in search.
- Map tiles are decoded off the main thread and handed to the graphics card two at a time.
- Tiles split into sharper ones until a tile pixel is no bigger than a screen pixel. When the view tilts, near ground stays sharp and distant ground stays cheap.
