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

- **Measured** (`measured-scene.ts`): the state's real shape, read from `public/survey/`. This is what everyone normally sees. `survey-files.ts` fetches it, a worker prepares it (see below), `SurveyedLand` answers questions about it (how high, how far from a road), and `measured-guide.ts` puts the pins and doors on it. The guide pages use the same world, through `tools/guide-world.ts`. See [Data sources](data-sources.md#the-measured-land).
- **Drawn** (`drawn-scene.ts`): the invented landscape. It needs nothing but the code, so it steps in when the survey can't be loaded, for example when `dist/index.html` is opened as a file.

The survey marks all built-up ground the same, whether it's a lawn or a square, and all water the same, whether it's sea or a pond. `src/domain/greens.ts` works out the difference: lawn wherever buildings stand apart, paving between towers and around airport terminals, and darker, still water for ponds, rivers and canals. These are guesses from the layout, not measurements.

## Reading without leaving the map

The guide pages are plain HTML that works without scripts. Inside the app they open in a panel (`guide-reader.ts`), which holds them in a frame. A small script in each page waits for the app to say hello. From then on it hands links to the map, to other pages and to videos over to the app, tells it how far down someone has read, and shows a tick beside everything that can be marked as found. The app keeps what's been found; the page only shows it and passes on taps. Opened on their own, or inside another site, the pages behave like ordinary pages.

`domain/trail.ts` remembers the steps someone took: the bare map, pins, places and guide pages, with the view or the spot they had read to. `steps.ts` gives each of them an entry in the browser's history, so the buttons on screen, a phone's back button and a swipe all do the same thing. It's kept in the session storage too, because phones often reload a page after someone has been in another app.

`video-player.ts` plays a tutorial in a small window above everything else. Nothing is asked of YouTube before someone opens a video. It uses the ordinary player rather than the one without cookies, so someone who is signed in to YouTube in that browser is signed in here as well, where the browser allows it. YouTube has to be told which site is asking, or it refuses to play.

## Chapters

`domain/chapters.ts` answers one question: for a player in a given chapter, is something not open yet, open, to be done before the chapter ends, or gone? A pin or a task can have a chapter it opens in and one it closes with. `Guide` hides what's out of reach, and keeps a place on the map while a task there is still open. The Chapters tab (`chapter-tab.ts`) lists what closes with the player's chapter, the pin card says when a pin closes, and pins with a deadline carry an hourglass. Tasks have no pin of their own; their ticks are stored with the found pins, so they sync and back up the same way. The same list is a guide page (`chapter-page.ts`), with later chapters folded away.

A pin marked as a story spoiler stops being hidden once the player says they've reached the chapter it opens in.

## Loot

`domain/loot.ts` describes what a place pays: the whole take as a range of dollars, and a haul for each kind of loot there, such as weed or marked bills. Each figure carries the names of the different sites behind it, and that count is the confidence score: one site is a claim, two agree, three or more settle it. For a haul, "who says it's there" and "whose figures fit together" are kept apart, because guides agree far more often on what a place holds than on what it sold for.

`byLoot` ranks places for all loot, for one kind of it, or for any drug. A place with no figure for what's wanted falls back on its whole take, so a farm known for "a lot of weed" isn't lost at the bottom. `wantedBy` turns the words someone types into the kinds of loot they mean.

A pin gets its loot in `buildPins`. Places nobody wrote about one by one share what guides say of their kind, marked as typical, and the interface shows those as one row for the whole kind. The Loot tab (`loot-tab.ts`) is the ranking, with a switch to keep only what two or more sources agree on. The search box offers a kind of loot before the places that match, the list can be sorted by loot, and the pin card has a box with every figure and its sources. The same rankings are a guide page (`loot-page.ts`).

## The night view

A town lights itself: `TOWN` in `shaders.ts` works out how built-up and how lively a spot is, and every material adds that light. The ground adds lamps along the roads and neon at the foot of buildings, and hotels and bars get a coloured wash and a neon roofline.

From close by, street lamps, windows and headlights are separate lights. From far away they'd be far too many, so the ground shader takes over: it places points of light by how built-up each spot is and whether a road runs there, at a size that stays the same on screen.

## People

`domain/crowds.ts` decides where people are: on pavements, on the sand and in the water by the umbrellas, and around a dance floor outside each club and along the beaches. `people.ts` gives each one a body and a way to move. Walking, dancing and swimming happen in the vertex shader, so a crowd costs the rest of the page nothing. Sunbathers go home at night, and the dance floors fill up.

## Working offline

`tools/service-worker.js` runs in the visitor's browser and answers from the saved copy first. `tools/build-offline.ts` fills in its file list as the last step of a build, so it must run after everything else has been written. `src/adapters/offline` registers it and handles installing. The overview of the land is added once the page has fetched it anyway, so nobody downloads it twice, and the close-up tiles are left out. If saving fails, the site carries on as normal.

## Loading only what's near

The whole state is far too much for a phone's graphics card, so it arrives and leaves in tiles.

1. The page downloads the survey and hands it to a worker (`src/adapters/world/world-worker.ts`). Nothing heavy runs on the page itself, so the loading screen and the first touches stay smooth.
2. The worker plans everything (`prepare.ts`): first the ground, so the map can open, then buildings, roads, trees, traffic, street furniture and people. Each kind comes back as tiles of small whole numbers (`src/domain/tiles.ts`), which take about 90 MB for the whole state.
3. `TileLayer` (`src/adapters/three/tile-layer.ts`) puts a tile on the graphics card when it comes within a margin around the screen, a few for each frame, and takes it off again once it's well behind. The margin is larger for leaving than for arriving, so going back and forth costs nothing. Zoomed in, that's 30 to 40 MB.
4. Every kind of thing has a size below which it isn't worth a pixel (`things.ts`), and most have a simpler model for a distance. Haze hides where the drawing stops.

Close-up pictures of the ground follow the camera in the same way (`survey-ground.ts`), and the worker unpacks those too.

## Each frame

`picture.ts` draws the scene into a picture of its own with smooth edges, adds the glow, enlarges it to the screen's own pixels and sharpens it. While the map moves, `pace-keeper.ts` may use fewer dots to keep the pace, and goes back up when it can. Once the map rests it's drawn in full.

`sun-shadows.ts` draws what stands around the camera once more, as the sun or moon sees it. Every material checks that picture. It's only drawn again when the view has moved on or buildings have arrived.

The shaders skip whatever a spot doesn't need: a road never works out crops or cliffs. Measure before changing them. A look-up picture for random numbers, for example, turned out slower than working them out.
