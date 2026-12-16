import { solveAlignment, type Alignment, type AlignmentPoint, type Landmark } from '../domain/alignment';
import type { Vec2 } from '../domain/geometry';
import { imageFrame, scaledFrame, type SheetPlacement } from '../domain/frames';
import type { TileSet } from '../domain/tiles';
import { Emitter } from './emitter';
import type { Guide } from './guide';
import { FLAT_VIEW } from './ports';
import type {
  Clock,
  ImageDecoder,
  ImageRepository,
  LocalMapLibrary,
  MapRenderer,
  MapStyle,
  Notifier,
  UserImage,
} from './ports';

export const TILE_PREFIX = 'tiles:';
/** The middle of the state, in game units and on screen, and the scale that fits it in view. */
const STATE_CENTRE: Vec2 = [-3800, 500];
const SCENE_CENTRE: Vec2 = [500, 545];
export const TILE_SCALE = 0.0725;

export interface BaseMapOption {
  id: string;
  name: string;
  kind: 'drawn' | 'tiles' | 'image';
  preview?: string;
}

interface Dependencies {
  guide: Guide;
  renderer: MapRenderer;
  images: ImageRepository;
  decoder: ImageDecoder;
  library: LocalMapLibrary;
  notifier: Notifier;
  clock: Clock;
  landmarks: Landmark[];
}

/** Switches between the drawn map, tile sets on this computer and images the user loaded. */
export class BaseMaps {
  readonly events = new Emitter<'change' | 'align'>();
  private tileSets: TileSet[] = [];
  private open: { image: UserImage; sheet: SheetPlacement; alignment: Alignment | null } | null = null;

  constructor(private readonly deps: Dependencies) {}

  get landmarks() {
    return this.deps.landmarks;
  }
  get image() {
    return this.open;
  }
  get isDrawn() {
    return this.deps.guide.settings.base === '';
  }
  /** A user's own image stays flat. Everything else can be tilted. */
  get canTilt() {
    return this.isDrawn || this.tileSet !== undefined;
  }
  /** Whether the tile set on show has other people's additions to switch on. */
  get hasPatches() {
    return !!this.tileSet?.patches.size;
  }
  /** Fan maps have names drawn on them already. */
  get needsNames() {
    return this.isDrawn || !!this.tileSet?.isGameMap;
  }
  /** Fan maps can be glaring, so their colours can be turned down. */
  get canSoften() {
    return !!this.tileSet && !this.tileSet.isGameMap;
  }
  /** Who owns the picture on show, if it isn't ours. */
  get credit() {
    return this.tileSet?.credit ?? '';
  }
  private get tileSet() {
    const { base } = this.deps.guide.settings;
    return this.tileSets.find((s) => TILE_PREFIX + s.id === base);
  }
  /** False while an image is showing but not lined up yet. */
  get canPlacePins() {
    return !this.open || !!this.open.alignment;
  }
  get current() {
    const { base, style } = this.deps.guide.settings;
    return base || style;
  }
  get options(): BaseMapOption[] {
    const { library, guide } = this.deps;
    return [
      { id: 'scenic', name: 'Scenic', kind: 'drawn' },
      { id: 'streets', name: 'Streets', kind: 'drawn' },
      ...this.tileSets.map((set) => ({
        id: TILE_PREFIX + set.id,
        name: set.name,
        kind: 'tiles' as const,
        preview: library.tileUrl(set, { z: 0, x: 0, y: 0 }, false),
      })),
      ...guide.settings.maps.map((m) => ({ id: m.id, name: m.name, kind: 'image' as const })),
    ];
  }

  setTileSets(sets: TileSet[]) {
    this.tileSets = sets;
    this.events.emit('change');
  }

  async choose(id: string) {
    this.deps.guide.settings.returnTo = '';
    if (id === 'scenic' || id === 'streets') this.showDrawn(id);
    else if (id.startsWith(TILE_PREFIX)) this.showTiles(id);
    else await this.showSaved(id);
  }
  /** Shows the drawn map for a while, remembering which tiles to come back to. */
  stepAside() {
    const { settings } = this.deps.guide;
    const returnTo = this.tileSet ? settings.base : '';
    this.showDrawn();
    this.deps.guide.set({ returnTo });
  }
  /** Goes back to the tiles the app had to leave, if they're here. */
  async comeBack() {
    const { returnTo } = this.deps.guide.settings;
    if (this.tileSets.some((s) => TILE_PREFIX + s.id === returnTo)) await this.choose(returnTo);
  }
  async next() {
    const ids = this.options.map((o) => o.id);
    await this.choose(ids[(ids.indexOf(this.current) + 1) % ids.length]);
  }

  showDrawn(style: MapStyle = this.deps.guide.settings.style) {
    const { guide, renderer } = this.deps;
    const wasFlat = !this.isDrawn;
    const keepPlace = this.holdPlace();
    this.open = null;
    guide.set({ base: '', style });
    renderer.setStyle(style);
    if (wasFlat) renderer.showDrawn();
    guide.useFrame(null);
    if (wasFlat) keepPlace();
    this.events.emit('change');
  }

  /** Notes where the user is looking, and returns a way to go back there on the next map. */
  private holdPlace() {
    const { guide, renderer } = this.deps;
    if (!this.canPlacePins) return () => renderer.home();
    const { x, z, d } = renderer.goal;
    const game = guide.gameAt([x, z]);
    return () => {
      const [nx, nz] = guide.mapAt(game);
      renderer.jump({ x: nx, z: nz, d });
    };
  }

  private showTiles(id: string) {
    const { guide, renderer, notifier } = this.deps;
    const set = this.tileSets.find((s) => TILE_PREFIX + s.id === id);
    if (!set) {
      this.showDrawn();
      // They may only be missing for a moment, so don't forget the choice.
      guide.set({ returnTo: id });
      notifier.notify("Your map tiles aren't available right now");
      return;
    }
    const isNew = guide.settings.base !== id;
    const keepPlace = this.holdPlace();
    this.open = null;
    guide.set({ base: id, inside: false });
    renderer.setFocus(false);
    this.drawTiles(set);
    guide.useFrame(tileFrame);
    if (isNew) keepPlace();
    this.events.emit('change');
  }

  private drawTiles(set: TileSet) {
    const { guide, renderer, library } = this.deps;
    const { patches, soft } = guide.settings;
    renderer.setSoft(soft && !set.isGameMap);
    renderer.showTiles(set, (tile) => library.tileUrl(set, tile, patches));
  }

  setPatches(patches: boolean) {
    this.deps.guide.set({ patches });
    if (this.tileSet) this.drawTiles(this.tileSet);
    this.events.emit('change');
  }
  setSoft(soft: boolean) {
    this.deps.guide.set({ soft });
    this.deps.renderer.setSoft(soft);
    this.events.emit('change');
  }

  async add(file: File) {
    const { guide, images, notifier, clock } = this.deps;
    const name = (file.name || 'My map').replace(/\.[^.]+$/, '').slice(0, 40);
    notifier.notify('Opening your map image…');
    const draft: UserImage = { id: `map-${clock.now().toString(36)}`, name, w: 0, h: 0, pts: [] };
    let shrunk: boolean;
    try {
      shrunk = await this.show(file, draft);
    } catch (error) {
      const isPdf = error instanceof Error && error.message === 'pdf';
      notifier.notify(
        isPdf
          ? "That's a PDF. Open it in Preview, export it as PNG or JPEG, then load that"
          : "That image couldn't be opened. Try a PNG or JPEG",
      );
      return;
    }
    // The same file loaded twice keeps its earlier line-up.
    const known = guide.settings.maps.find((m) => m.name === name && m.w === draft.w && m.h === draft.h);
    const image = known ?? draft;
    if (known) this.open!.image = known;
    else guide.settings.maps.push(draft);
    guide.set({ base: image.id });
    try {
      await images.save(image.id, file);
    } catch {
      notifier.notify("This browser can't store the image, so you'll need to load it again next time");
    }
    this.realign();
    if (shrunk) notifier.notify('That image is very large, so it was scaled down a little');
    if (!this.open?.alignment) this.events.emit('align');
  }

  private async showSaved(id: string) {
    const { guide, images, notifier } = this.deps;
    const image = guide.settings.maps.find((m) => m.id === id);
    if (!image) return this.showDrawn();
    try {
      const file = await images.load(id);
      if (!file) throw new Error('missing');
      await this.show(file, image);
    } catch {
      this.showDrawn();
      notifier.notify(`Load "${image.name}" again. This browser no longer has the image`);
      return;
    }
    guide.set({ base: id });
    this.realign();
    if (!this.open?.alignment) this.events.emit('align');
  }

  private async show(file: Blob, image: UserImage) {
    const { decoder, renderer, guide } = this.deps;
    const decoded = await decoder.decode(file, renderer.maxTexture);
    if (image.w !== decoded.w || image.h !== decoded.h) image.pts = [];
    Object.assign(image, { w: decoded.w, h: decoded.h });
    guide.set({ mode: '2d', inside: false });
    renderer.setFocus(false);
    renderer.fly(FLAT_VIEW);
    this.open = { image, sheet: renderer.showImage(decoded), alignment: null };
    renderer.home();
    return decoded.shrunk;
  }

  /* ── Lining up an image ── */

  setPoint(landmark: Landmark, at: Vec2): boolean {
    if (!this.open) return false;
    const { image, sheet } = this.open;
    const u = (at[0] - sheet.x) / sheet.unitsPerPixel;
    const v = (at[1] - sheet.y) / sheet.unitsPerPixel;
    if (u < 0 || v < 0 || u > image.w || v > image.h) return false;
    const point: AlignmentPoint = { n: landmark.name, X: landmark.game[0], Y: landmark.game[1], u, v };
    image.pts = [...image.pts.filter((p) => p.n !== landmark.name), point];
    this.realign();
    return true;
  }
  removePoint(name: string) {
    if (!this.open) return;
    this.open.image.pts = this.open.image.pts.filter((p) => p.n !== name);
    this.realign();
  }
  /** Where a clicked point sits in the scene. */
  sceneOf({ u, v }: AlignmentPoint): Vec2 {
    const { sheet } = this.open!;
    return [sheet.x + u * sheet.unitsPerPixel, sheet.y + v * sheet.unitsPerPixel];
  }
  /** Where the current line-up expects a landmark, if there is one. */
  expect(landmark: Landmark): Vec2 | null {
    if (!this.open?.alignment) return null;
    return imageFrame(this.open.alignment.matrix, this.open.sheet).toMap(landmark.game);
  }
  rename(name: string) {
    if (!this.open) return;
    this.open.image.name = name.trim() || 'My map';
    this.deps.guide.save();
    this.events.emit('change');
  }
  async removeImage() {
    if (!this.open) return;
    const { id } = this.open.image;
    this.deps.guide.settings.maps = this.deps.guide.settings.maps.filter((m) => m.id !== id);
    this.showDrawn();
    await this.deps.images.remove(id).catch(() => undefined);
    this.deps.notifier.notify('Image removed from Afterglow. Your file is untouched');
  }
  private realign() {
    const { open } = this;
    if (!open) return;
    open.alignment = solveAlignment(open.image.pts, Math.max(open.image.w, open.image.h));
    this.deps.guide.save();
    this.deps.guide.useFrame(open.alignment ? imageFrame(open.alignment.matrix, open.sheet) : null);
    this.events.emit('change');
  }
}

export const tileFrame = scaledFrame(STATE_CENTRE, SCENE_CENTRE, TILE_SCALE);
