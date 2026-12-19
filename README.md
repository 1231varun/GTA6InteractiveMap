# Afterglow: GTA 6 interactive map and guide

An unofficial field guide and 2D/3D interactive map for exploring Leonida in GTA 6.

**Live site:** <https://1231varun.github.io/GTA6InteractiveMap/>

<p align="center">
  <a href="https://1231varun.github.io/GTA6InteractiveMap/"><img src="public/screenshots/night-map.jpg" width="31%" alt="Vice City at night in 3D, with neon-lit buildings, traffic and pins"></a>
  <a href="https://1231varun.github.io/GTA6InteractiveMap/#pin=g-cockroach"><img src="public/screenshots/pin-details.jpg" width="31%" alt="An open pin, with steps for getting a hidden gun"></a>
  <a href="https://1231varun.github.io/GTA6InteractiveMap/guides/safe-codes/"><img src="public/screenshots/safe-codes-guide.jpg" width="31%" alt="The guide to safe codes, with every safe marked on a map"></a>
</p>

- More than 5,300 searchable pins, nearly all with an explanation, directions, rewards, sources and progress tracking
- Its own icon for every kind of place, from barbers to Pay 'n' Spray, and filters for each of them
- YouTube tutorials that play in a small window over the map or the guide, many of them from the exact moment a pin is shown
- Back and forward between the map and the guides, with each guide open where you left it
- Ticks for what you've found, on the map and beside every entry in the guides
- A chapter view: what to do before each of the five chapters ends, what opens in it, and what can wait
- A loot view: the best-paying places for cash, jewelry and each drug, biggest first, with a score for how many sources agree on each figure
- The state in its real shape, true to scale, in two styles: **Scenic**, with realistic water, light and traffic, and **Streets**, a clean road map
- 3D cities, with nearly 700 places you can walk into
- Your own map images as extra layers
- Streets, beaches and clubs full of people, and a Vice City night with neon, parties and lit-up streets
- [Guide pages](https://1231varun.github.io/GTA6InteractiveMap/guides/) for every category, and one for each of the 900 or so best-documented finds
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
| `npm run preview`     | Serves that build                                   |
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

- Positions use game coordinates, so a pin sits where it does in the game. Some written entries only had a description to go by, and are marked as approximate.
- The land was measured from pictures of the game's map. Half of the heights tested were within 1.4 m. Most building heights are estimates.
- If the land can't be loaded, a simpler, invented map takes its place, and pins are bent to fit it.
- Facts come from fan guides and GTAVIMap, read in December 2026. Nothing was checked in the game.
- Enterable buildings are picked by kind of place, because no official list exists.

## Packages

- Use `npm ci`, not `npm install`. It installs exactly the versions in the lockfile.
- Packages can't run scripts while they install (see `.npmrc`).
- Every version is exact and was at least two weeks old when chosen. To add or update one by hand, keep to that: `npm install <package> --before=<date two weeks ago>`.
- Each push checks signatures and known vulnerabilities before anything is published.

## Publishing

Every push to `main` runs the checks, then updates the site on GitHub Pages. To turn this on once, go to **Settings → Pages** in the GitHub repo and set **Source** to **GitHub Actions**.

### The map's data

`public/survey/` holds the land: about 7 MB for the whole state, which everyone downloads, and 4,700 close-up tiles (131 MB) that are only fetched where someone looks. GitHub Pages asks sites to stay under 1 GB in size and about 100 GB of traffic a month.

Every new version of these files stays in the repository's history, so build them again only when something has really changed.

### The offline copy

- After the first visit, the site keeps a copy of itself (about 16 MB) on the visitor's device. The close-up tiles aren't part of it, so the land is less sharp without internet. `npm run build` writes the list of files and their fingerprints to `dist/sw.js`.
- An update is only used once every file matches its fingerprint, so nobody gets a mix of old and new. Visitors are then asked to reload.
- It's switched off on `localhost`, so it never hides your changes while you work.

The pictures in `public/screenshots/` are shown above, and by Android when someone installs the app. The icons in `public/icons/` are all made from `icon.svg`, and the same drawing is in `index.html` as `#badge`.

### Being found by search engines

- The guide pages and `sitemap.xml` are made from the same data as the map each time the site is built. Their titles and introductions are in `src/data/guide-topics.ts`.
- A find gets a page of its own when it has a name, steps, and at least 200 letters said about it and nothing else (`entry-pages.ts`). Thin pages would hurt the good ones, so don't lower that just to have more.
- Google reads only the first 2 MB of a page. The app is bigger than that, so the build puts it after all the words (`tools/words-first.ts`).
- `llms.txt` and an `index.md` beside each guide hold the same facts as plain text, for AI assistants. `robots.txt` only counts at the top of a domain, which belongs to another repository, so there's none here and every crawler is welcome.
- After each publish, the workflow tells Bing and other [IndexNow](https://www.indexnow.org/) search engines about the pages, if the guides changed lately. The file named after the key in `public/` proves the site is yours. The key isn't a secret.
- If the facts change, update the date in `src/data/site.ts`. If the site moves, change the address there and in `index.html`.
- Entries marked as story spoilers are never put on a guide page.
- To prove to Google that the site is yours, put the file it gives you in `public/`.

The site is public, and so is everything in `public/`. Local photos are never part of it, and progress is saved in each visitor's own browser.

## Learn more

- [Architecture](docs/architecture.md): how the code is organised, and why
- [Data sources](docs/data-sources.md): where everything comes from, and how the land is measured

## Credits

- **[three.js](https://threejs.org/)** by mrdoob and the three.js authors (MIT) draws the map.
- **[Sofia Sans Extra Condensed](https://github.com/lettersoup/Sofia-Sans)** by The Sofia Sans Project Authors (SIL Open Font License 1.1) is the lettering.
- **[GTAVIMap](https://jeanropke.github.io/GTAVIMap/)** by jeanropke collected the names and positions behind most of the pins, and allows that data to be reused. The shape of the land was measured from its tiles of the game's map.
- **[Open GTA 6 Map](https://github.com/fbritoferreira/gta6)** by fbritoferreira and **[GTA VI Landmarks Data](https://map.gtadb.org/)** by GTADB (both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) supplied about 200 more positions. They're rounded here, and the text is our own.
- **[gta6map](https://github.com/gta6map/gta6map.github.io)** and its contributors (public domain) inspired the pins.
- The written entries are based on facts from the fan guides listed on the [credits page](https://1231varun.github.io/GTA6InteractiveMap/credits/), which also has the licences in full.

When you add something made by someone else, add it to `src/data/credits.ts`. If it ships to visitors, add its licence to `tools/licences.ts` too.

Afterglow is a fan project with no connection to Rockstar Games or Take-Two. Grand Theft Auto, its map and its place and item names belong to their owners.
