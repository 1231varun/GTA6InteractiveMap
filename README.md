# Afterglow

An unofficial field guide and 2D/3D map for exploring Leonida in GTA 6.

**Live site:** <https://1231varun.github.io/GTA6InteractiveMap/>

- 5,165 searchable pins, with steps, codes, sources and progress tracking
- An original map in two styles: **Scenic**, with realistic water, light and traffic, and **Streets**, a clean road map
- 3D cities, with 703 places you can walk into
- Your own map images, or map tiles kept on this computer, as extra layers
- Works on phones, offline, and as a single file

## Run it

You need Node 22 or newer.

```bash
npm ci
npm run dev
```

Then open <http://localhost:5173>.

| Command               | What it does                                        |
| --------------------- | --------------------------------------------------- |
| `npm run build`       | Builds one self-contained file, `dist/index.html`   |
| `npm run preview`     | Serves that build, with local tiles                 |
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

- The drawn map is a schematic. Imported positions are bent to fit it, so they're right relative to each other but not exact. On tiles and your own images, positions use game coordinates.
- Facts come from fan guides and GTAVIMap, read in December 2026. Nothing was checked in the game.
- Enterable buildings are picked by kind of place, because no official list exists.

## Packages

- Use `npm ci`, not `npm install`. It installs exactly the versions in the lockfile.
- Packages can't run scripts while they install (see `.npmrc`).
- Every version is exact and was at least two weeks old when chosen. To add or update one by hand, keep to that: `npm install <package> --before=<date two weeks ago>`.
- Each push checks signatures and known vulnerabilities before anything is published.

## Publishing

Every push to `main` runs the checks, then updates the site on GitHub Pages. To turn this on once, go to **Settings → Pages** in the GitHub repo and set **Source** to **GitHub Actions**.

The site is public. Local tiles and photos are never part of it, and progress is saved in each visitor's own browser.

## Learn more

- [Architecture](docs/architecture.md): how the code is organised, and why
- [Data sources](docs/data-sources.md): where everything comes from, and how local tiles work

Afterglow is a fan project with no connection to Rockstar Games or Take-Two. Place and item names belong to their owners.
