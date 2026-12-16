# Architecture

Afterglow uses a hexagonal (ports and adapters) structure. Dependencies only point inwards, and ESLint enforces it.

```
adapters  ──▶  application  ──▶  domain
(three.js, the page,    (use cases        (plain rules,
 storage, survey…)       and ports)        no libraries)
```

| Layer       | Folder            | What belongs there                                                                                            | May import          |
| ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------- | ------------------- |
| Domain      | `src/domain`      | Landform, projection, pins, clustering, progress merging, the survey                                          | Nothing else        |
| Application | `src/application` | `Guide` (pins, filters, progress), `BaseMaps` (which map is showing), `ports.ts`                              | Domain              |
| Adapters    | `src/adapters`    | `three` draws, `ui` is the page, plus `pages` (the guides), `storage`, `sync`, `images`, `survey` and `local` | Application, domain |
| Data        | `src/data`        | Places, guide entries, imported markers, roads, landform control points                                       | Domain types        |

`src/main.ts` is the only file that knows every layer. It creates each adapter and hands it to the use cases.

## Ports

All ports are in [`ports.ts`](../src/application/ports.ts). To swap something out, write a new adapter and change one line in `main.ts`.

| Port              | Today                |
| ----------------- | -------------------- |
| `MapRenderer`     | `ThreeMapRenderer`   |
| `StateRepository` | `LocalStorageState`  |
| `ProgressSync`    | `HostedPageSync`     |
| `ImageRepository` | `IndexedDbImages`    |
| `ImageDecoder`    | `CanvasImageDecoder` |
| `LocalFiles`      | `DevServerFiles`     |
| `SurveySource`    | `SurveyFiles`        |
| `Notifier`        | `Toast`              |

## Positions and frames

Pins are stored in game coordinates where those are known. A `MapFrame` turns them into positions on whichever base map is showing:

- **Scenic and Streets** use a plain scale on the measured land. On the drawn land they use a thin-plate spline, because it has its own shape.
- **Your own image** uses a transform worked out from the landmarks you tap.

A pin moved on one base map is saved in game coordinates, so it lands in the right place on the others.

## The countryside

Everything between the towns is generated, the same way on every visit:

- `landform.ts` lays the streams and decides where farmland, forest and swamp go. `fields.ts` holds the field pattern. The ground shader uses the same numbers, so hedges line up with fields.
- `countryside.ts` places farms, cabins, stilt houses, jetties and poles along the roads, clear of water and enterable places.
- `npm run data:roads` plans the roads, including the back roads, and saves them in `src/data/roads.json`.

## Two worlds

`main.ts` picks one of two worlds, and both are drawn through the same `MapScene`:

- **Measured** (`measured-scene.ts`): the state's real shape, read from `public/survey/`. This is what everyone normally sees. `survey-files.ts` reads it, `SurveyedLand` answers questions about it (how high, how far from a road), and `surveyed-world.ts` puts the pins, buildings and street life on it. The guide pages use the same world, through `tools/guide-world.ts`. See [Data sources](data-sources.md#the-measured-land).
- **Drawn** (`drawn-scene.ts`): the invented landscape. It needs nothing but the code, so it steps in when the survey can't be loaded, for example when `dist/index.html` is opened as a file.

## Reading without leaving the map

The guide pages are plain HTML that works without scripts. Inside the app they open in a panel (`guide-reader.ts`), which holds them in a frame. A small script in each page waits for the app to say hello, then hands any link to the map over to it. Opened on their own, or inside another site, the pages behave like ordinary pages.

## The night view

A town lights itself: `TOWN` in `shaders.ts` works out how built-up and how lively a spot is, and every material adds that light. The ground adds lamps along the roads and neon at the foot of buildings, and hotels and bars get a coloured wash and a neon roofline.

From close by, street lamps, windows and headlights are separate lights. From far away they'd be far too many, so the ground shader takes over: it places points of light by how built-up each spot is and whether a road runs there, at a size that stays the same on screen.

## People

`domain/crowds.ts` decides where people are: on pavements, on the sand and in the water by the umbrellas, and around a dance floor outside each club and along the beaches. `people.ts` gives each one a body and a way to move. Walking, dancing and swimming happen in the vertex shader, so a crowd costs the rest of the page nothing. Sunbathers go home at night, and the dance floors fill up.

## Working offline

`tools/service-worker.js` runs in the visitor's browser and answers from the saved copy first. `tools/build-offline.ts` fills in its file list as the last step of a build, so it must run after everything else has been written. `src/adapters/offline` registers it and handles installing. The overview of the land is added once the page has fetched it anyway, so nobody downloads it twice, and the close-up tiles are left out. If saving fails, the site carries on as normal.

## Drawing quickly

- Buildings and trees are instanced and split into chunks. Chunks off screen are skipped, and distant ones use simpler shapes.
- Roads and coastline are drawn in the ground shader from distance fields, so they stay sharp at any zoom.
- Phones get a lighter version (see `quality.ts`). If frames run slow, the renderer drops the glow effects first, then some sharpness.
- Pins are painted on one canvas, because thousands of page elements are slow. Each kind is drawn once and reused. Pointing at a pin only repaints it and never moves it. For keyboards and screen readers, the same pins are in the **List** tab and in search.
- The measured ground comes in three levels of detail, and only the part around the camera is loaded.
