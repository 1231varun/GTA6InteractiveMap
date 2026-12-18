import '@fontsource/sofia-sans-extra-condensed/latin-600.css';
import '@fontsource/sofia-sans-extra-condensed/latin-800.css';
import './adapters/ui/style.css';
import { CanvasImageDecoder } from './adapters/images/canvas-image-decoder';
import { DevServerFiles } from './adapters/local/local-files';
import { InstallPrompt } from './adapters/offline/install-prompt';
import { OfflineCopy } from './adapters/offline/offline-copy';
import { IndexedDbImages } from './adapters/storage/indexed-db-images';
import { LocalStorageState } from './adapters/storage/local-storage-state';
import { HostedPageSync } from './adapters/sync/hosted-page-sync';
import { SurveyFiles } from './adapters/survey/survey-files';
import { WorldStream } from './adapters/world/world-loader';
import { boatsFor } from './adapters/three/movers';
import { detectQuality } from './adapters/three/quality';
import { ThreeMapRenderer, type World } from './adapters/three/three-map-renderer';
import { App } from './adapters/ui/app';
import { $ } from './adapters/ui/dom';
import { Toast } from './adapters/ui/toast';
import { Welcome } from './adapters/ui/welcome';
import { BaseMaps } from './application/base-maps';
import { Guide } from './application/guide';
import type { MapRenderer, PhotoPair } from './application/ports';
import { LANDMARKS } from './data/landmarks';
import { PHOTO_SPOTS } from './data/photo-spots';
import { REGIONS } from './data/regions';
import type { Vec2 } from './domain/geometry';
import type { Pin } from './domain/pins';
import { heightOn } from './domain/ground-grid';
import { buildMeasuredGuide } from './measured-guide';
import { TASKS } from './data/chapters';
import { buildWorldWithInteriors, categoryNames, places, projection } from './guide-data';

/* The one place that knows every layer. Everything is created here and handed its dependencies. */

/** Landmark photos kept on this computer, as pins. */
function pinPhotos(photos: readonly PhotoPair[], at: (game: Vec2) => Vec2): Pin[] {
  return PHOTO_SPOTS.flatMap(({ id, name, place, game, info }): Pin[] => {
    const pair = photos.find((p) => p.id === id);
    if (!pair) return [];
    const [x, y] = at(game);
    return [
      {
        id: `photo-${id}`,
        cat: 'sight',
        name,
        x,
        y,
        place,
        game,
        description: info,
        steps: [],
        sources: [],
        photos: pair.photos,
      },
    ];
  });
}

async function start() {
  const welcome = new Welcome();
  // Browsers offer this early, so listen before the slow part starts.
  const installer: InstallPrompt = new InstallPrompt(() => welcome.refreshInstall(installer));
  await welcome.appear();
  const quality = detectQuality();
  const guidePlan = buildMeasuredGuide();
  const [{ photos }, stream] = await Promise.all([
    new DevServerFiles('local-map').load(),
    WorldStream.open(
      new SurveyFiles('survey'),
      {
        doors: guidePlan.doors,
        trees: quality.trees,
        boats: boatsFor(quality.cars * 2.6),
        isLight: !quality.high,
      },
      (share) => welcome.showProgress(share),
    ),
  ]);
  const drawn = stream ? null : buildWorldWithInteriors(quality.fieldDetail);
  const plan = drawn
    ? { pins: drawn.pins, places, projection }
    : { pins: guidePlan.pins, places: guidePlan.places, projection: guidePlan.projection };
  const world: World = drawn
    ? { kind: 'drawn', ...drawn, places, projection }
    : { kind: 'measured', stream: stream!, heightAt: (x, y) => heightOn(stream!.ground.grid, x, y), projection: plan.projection }; // prettier-ignore

  const photoPins = pinPhotos(photos, (game) => {
    const [x, y] = plan.projection.toMap(game);
    return drawn ? drawn.land.ashore(x, y) : [x, y];
  });
  let renderer: MapRenderer;
  try {
    renderer = new ThreeMapRenderer($<HTMLCanvasElement>('#gl'), world, quality);
  } catch (error) {
    welcome.fail(
      'The map itself needs 3D graphics, which are switched off in this browser. Turn on hardware acceleration in its settings and reload, or read the guides below.',
    );
    console.warn('The map could not start.', error);
    return;
  }

  const toast = new Toast();
  const clock = { now: () => Date.now() };
  const guide = new Guide({
    pins: [...plan.pins, ...photoPins],
    tasks: TASKS,
    places: plan.places,
    regions: REGIONS,
    categoryNames,
    projection,
    drawnFrame: drawn ? undefined : plan.projection,
    repository: new LocalStorageState(),
    sync: new HostedPageSync(),
    clock,
  });
  const maps = new BaseMaps({
    guide,
    renderer,
    images: new IndexedDbImages(),
    decoder: new CanvasImageDecoder(),
    notifier: toast,
    clock,
    landmarks: LANDMARKS,
  });

  await new App(guide, maps, renderer, toast).start();
  welcome.finish();
  void new OfflineCopy(toast, () => welcome.showSaved(installer)).start();
  if (import.meta.env.DEV) Object.assign(window, { afterglow: { guide, maps, renderer } });
}

void start();
