# Afterglow: GTA 6 interactive map and guide

An unofficial field guide and 2D/3D interactive map for exploring Leonida in GTA 6.

**Live site:** <https://1231varun.github.io/GTA6InteractiveMap/>

- 5,381 searchable pins, nearly all with an explanation, directions, rewards, sources and progress tracking
- Its own icon for every kind of place, from barbers to Pay 'n' Spray, and filters for each of them
- Links to YouTube tutorials, many of them opening at the exact moment a pin is shown
- An original map in two styles: **Scenic**, with realistic water, light and traffic, and **Streets**, a clean road map
- 3D cities, with more than 700 places you can walk into
- Your own map images as extra layers
- [Guide pages](https://1231varun.github.io/GTA6InteractiveMap/guides/) for every category, which open in a panel beside the map
- Works offline after the first visit, and can be added to a phone's home screen

## Run it

You need Node 22 or newer.

```bash
npm ci
npm run dev
```

Then open <http://localhost:5173>.

| Command               | What it does                                        |
| --------------------- | --------------------------------------------------- |
| `npm run build`       | Builds the app into one file, plus the guide pages  |
| `npm run preview`     | Serves that build, with the local survey            |
| `npm run check`       | Formatting, lint, types, tests and data checks      |
| `npm run data:roads`  | Plans the road network again after the land changes |
| `npm run data:import` | Rebuilds the imported markers from downloaded files |

## Controls

| Action        | Mouse or touch                                                                    | Keyboard    |
| ------------- | --------------------------------------------------------------------------------- | ----------- |
| Move          | Drag, or flick to glide                                                           | Arrow keys  |
| Zoom          | Scroll, pinch or double-click. Double-tap and drag zooms with one finger          | `+` and `-` |
| Zoom out fast | Tap with two fingers                                                              |             |
| Turn          | Right-drag sideways, twist two fingers, or drag the compass. Tap it to face north |             |
| Tilt (3D)     | Right-drag up or down, or slide two fingers up or down                            |             |
| 2D or 3D      | The buttons below the map                                                         | `2` and `3` |
| Next map      | The **Map** menu                                                                  | `M`         |
| Search        |                                                                                   | `/`         |
| Whole state   | The frame button                                                                  | `0`         |

## How far to trust it

- The drawn map is a schematic. Imported positions are bent to fit it, so they're right relative to each other but not exact. On the measured land and your own images, positions use game coordinates.
- Facts come from fan guides and GTAVIMap, read in December 2026. Nothing was checked in the game.
- Enterable buildings are picked by kind of place, because no official list exists.

## Packages

- Use `npm ci`, not `npm install`. It installs exactly the versions in the lockfile.
- Packages can't run scripts while they install (see `.npmrc`).
- Every version is exact and was at least two weeks old when chosen. To add or update one by hand, keep to that: `npm install <package> --before=<date two weeks ago>`.
- Each push checks signatures and known vulnerabilities before anything is published.

## Publishing

Every push to `main` runs the checks, then updates the site on GitHub Pages. To turn this on once, go to **Settings → Pages** in the GitHub repo and set **Source** to **GitHub Actions**.

### The offline copy

- After the first visit, the site keeps a copy of itself (about 8 MB, or 2 MB to download) on the visitor's device. `npm run build` writes the list of files and their fingerprints to `dist/sw.js`.
- An update is only used once every file matches its fingerprint, so nobody gets a mix of old and new. Visitors are then asked to reload.
- It's switched off on `localhost`, so it never hides your changes while you work.

### Being found by search engines

- The guide pages and `sitemap.xml` are made from the same data as the map each time the site is built. Their titles and introductions are in `src/data/guide-topics.ts`.
- If the facts change, update the date in `src/data/site.ts`. If the site moves, change the address there and in `index.html`.
- Entries marked as story spoilers are never put on a guide page.
- To prove to Google that the site is yours, put the file it gives you in `public/`.

The site is public. The local survey and photos are never part of it, and progress is saved in each visitor's own browser.

## Learn more

- [Architecture](docs/architecture.md): how the code is organised, and why
- [Data sources](docs/data-sources.md): where everything comes from, and how the land is measured

## Credits

- **[three.js](https://threejs.org/)** by mrdoob and the three.js authors (MIT) draws the map.
- **[Sofia Sans Extra Condensed](https://github.com/lettersoup/Sofia-Sans)** by The Sofia Sans Project Authors (SIL Open Font License 1.1) is the lettering.
- **[GTAVIMap](https://jeanropke.github.io/GTAVIMap/)** by jeanropke collected the names and positions behind most of the pins, and allows that data to be reused.
- **[Open GTA 6 Map](https://github.com/fbritoferreira/gta6)** by fbritoferreira and **[GTA VI Landmarks Data](https://map.gtadb.org/)** by GTADB (both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) supplied about 200 more positions. They're rounded here, and the text is our own.
- **[gta6map](https://github.com/gta6map/gta6map.github.io)** and its contributors (public domain) inspired the pins.
- The written entries are based on facts from the fan guides listed on the [credits page](https://1231varun.github.io/GTA6InteractiveMap/credits/), which also has the licences in full.

When you add something made by someone else, add it to `src/data/credits.ts`. If it ships to visitors, add its licence to `tools/licences.ts` too.

Afterglow is a fan project with no connection to Rockstar Games or Take-Two. Grand Theft Auto and its place and item names belong to their owners.
