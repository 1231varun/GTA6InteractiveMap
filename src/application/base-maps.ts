import { solveAlignment, type Alignment, type AlignmentPoint, type Landmark } from '../domain/alignment';
import type { Vec2 } from '../domain/geometry';
import { imageFrame, type SheetPlacement } from '../domain/frames';
import { Emitter } from './emitter';
import type { Guide } from './guide';
import { FLAT_VIEW } from './ports';
import type {
  Clock,
  ImageDecoder,
  ImageRepository,
  MapRenderer,
  MapStyle,
  Notifier,
  UserImage,
} from './ports';

export interface BaseMapOption {
  id: string;
  name: string;
  kind: 'drawn' | 'image';
}

interface Dependencies {
  guide: Guide;
  renderer: MapRenderer;
  images: ImageRepository;
  decoder: ImageDecoder;
  notifier: Notifier;
  clock: Clock;
  landmarks: Landmark[];
}

/** Switches between the two drawn styles and images the user loaded. */
export class BaseMaps {
  readonly events = new Emitter<'change' | 'align'>();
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
  /** False while an image is showing but not lined up yet. */
  get canPlacePins() {
    return !this.open || !!this.open.alignment;
  }
  get current() {
    const { base, style } = this.deps.guide.settings;
    return base || style;
  }
  get options(): BaseMapOption[] {
    return [
      { id: 'scenic', name: 'Scenic', kind: 'drawn' },
      { id: 'streets', name: 'Streets', kind: 'drawn' },
      ...this.deps.guide.settings.maps.map((m) => ({ id: m.id, name: m.name, kind: 'image' as const })),
    ];
  }

  async choose(id: string) {
    if (id === 'scenic' || id === 'streets') this.showDrawn(id);
    else await this.showSaved(id);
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
