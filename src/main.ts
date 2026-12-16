import '@fontsource/sofia-sans-extra-condensed/latin-600.css';
import '@fontsource/sofia-sans-extra-condensed/latin-800.css';
import './adapters/ui/style.css';
import { CanvasImageDecoder } from './adapters/images/canvas-image-decoder';
import { InstallPrompt } from './adapters/offline/install-prompt';
import { OfflineCopy } from './adapters/offline/offline-copy';
import { IndexedDbImages } from './adapters/storage/indexed-db-images';
import { LocalStorageState } from './adapters/storage/local-storage-state';
import { HostedPageSync } from './adapters/sync/hosted-page-sync';
import { SurveyFiles } from './adapters/survey/survey-files';
import { detectQuality } from './adapters/three/quality';
import { ThreeMapRenderer, type World } from './adapters/three/three-map-renderer';
import { DevServerMapLibrary } from './adapters/tiles/local-map-library';
import { WorkerFootprintReader } from './adapters/tiles/worker-footprint-reader';
import { App } from './adapters/ui/app';
import { $ } from './adapters/ui/dom';
import { Toast } from './adapters/ui/toast';
import { Welcome } from './adapters/ui/welcome';
import { BaseMaps } from './application/base-maps';
import { Guide } from './application/guide';
import type { MapRenderer } from './application/ports';
import { LANDMARKS } from './data/landmarks';
import { PHOTO_SPOTS } from './data/photo-spots';
import { REGIONS } from './data/regions';
import { BUILDING_SHADES } from './data/tile-authors';
import type { Pin } from './domain/pins';
import { buildSurveyedWorld } from './surveyed-world';
import { buildWorldWithInteriors, categoryNames, places, projection } from './guide-data';

/* The one place that knows every layer. Everything is created here and handed its dependencies. */

async function start() {
  const welcome = new Welcome();
  // Browsers offer this early, so listen before the slow part starts.
  const installer: InstallPrompt = new InstallPrompt(() => welcome.refreshInstall(installer));
  await welcome.appear();
  const quality = detectQuality();
  const library = new DevServerMapLibrary(BUILDING_SHADES);
  const { tileSets, photos, hasSurvey } = await library.load();
  const source = new SurveyFiles('local-map/survey');
  const survey = hasSurvey ? await source.load() : null;
  const measured = survey && buildSurveyedWorld(survey);
  const drawn = measured ? null : buildWorldWithInteriors(quality.fieldDetail);
  const world: World = measured
    ? { kind: 'measured', ...measured, source, footprints: new WorkerFootprintReader() }
    : { kind: 'drawn', ...drawn!, places, projection, footprints: new WorkerFootprintReader() };

  const photoPins = PHOTO_SPOTS.flatMap(({ id, name, place, game, info }): Pin[] => {
    const pair = photos.find((p) => p.id === id);
    if (!pair) return [];
    const [x, y] = world.land.ashore(...world.projection.toMap(game));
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
    pins: [...(measured ?? drawn!).pins, ...photoPins],
    places: measured?.places ?? places,
    regions: REGIONS,
    categoryNames,
    projection,
    drawnFrame: measured?.projection,
    repository: new LocalStorageState(),
    sync: new HostedPageSync(),
    clock,
  });
  const maps = new BaseMaps({
    guide,
    renderer,
    images: new IndexedDbImages(),
    decoder: new CanvasImageDecoder(),
    library,
    notifier: toast,
    clock,
    landmarks: LANDMARKS,
  });
  maps.setTileSets(tileSets);

  await new App(guide, maps, renderer, toast).start();
  welcome.finish();
  void new OfflineCopy(toast, () => welcome.showSaved(installer)).start();
  if (import.meta.env.DEV) Object.assign(window, { afterglow: { guide, maps, renderer } });
}

void start();
