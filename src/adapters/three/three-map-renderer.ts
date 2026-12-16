import { LinearSRGBColorSpace, Scene, WebGLRenderer } from 'three';
import type {
  CameraView,
  DecodedImage,
  FootprintReader,
  Insets,
  MapRenderer,
  MapStyle,
  ScreenPoint,
  TimeOfDay,
} from '../../application/ports';
import type { Pin } from '../../domain/pins';
import type { Projection } from '../../domain/projection';
import { guessHeight } from '../../domain/skyline';
import type { TileAddress, TileSet } from '../../domain/tiles';
import { CameraGroundView } from './camera-ground-view';
import { CameraRig, type Stage } from './camera-rig';
import { Finish } from './finish';
import { ImageLayer, type Extent } from './image-layer';
import { createDrawnScene, type DrawnWorld } from './drawn-scene';
import type { MapScene } from './map-scene';
import { createMaterials } from './materials';
import { createMeasuredScene, type MeasuredWorld } from './measured-scene';
import { PaceKeeper } from './pace-keeper';
import { BACKDROP, COLOR_KEYS, displayColor, lightFor } from './palette';
import type { Quality } from './quality';
import { createSky } from './sky';
import { TileBuildings } from './tile-buildings';
import { TileLayer } from './tile-layer';
import { applyLight, createUniforms, shaderHeader } from './uniforms';

/** Either the drawn world or the measured one, with what both need. */
export type World = { footprints: FootprintReader; projection: Projection } & (
  ({ kind: 'drawn' } & DrawnWorld) | ({ kind: 'measured' } & MeasuredWorld)
);

const DRAWN: Stage = {
  limits: { x0: 40, x1: 930, y0: -110, y1: 1230 },
  minDistance: 12,
  home: { x: 500, y: 545, tiltedY: 620, width: 840, height: 1350 },
};
const MEASURED: Stage = {
  limits: { x0: 60, x1: 970, y0: -130, y1: 1180 },
  minDistance: 4,
  home: { x: 512, y: 525, tiltedY: 560, width: 880, height: 1310 },
};
/** The part of the tile grid that holds the state. */
const TILES: Stage = {
  limits: { x0: -100, x1: 1050, y0: -120, y1: 1230 },
  minDistance: 12,
  home: { x: 500, y: 545, tiltedY: 545, width: 1000, height: 1290 },
};
const imageStage = ({ x0, x1, y0, y1 }: Extent): Stage => {
  const [x, y, margin] = [(x0 + x1) / 2, (y0 + y1) / 2, 60];
  return {
    limits: { x0: x0 - margin, x1: x1 + margin, y0: y0 - margin, y1: y1 + margin },
    minDistance: 6,
    home: { x, y, tiltedY: y, width: (x1 - x0) * 1.03, height: (y1 - y0) * 1.03 },
  };
};

/** How much of the tiles' own colour is left when they're softened. */
const SOFT_COLOR = 0.38;
const IDLE_FRAME = 0.045;

/** Draws everything with three.js. */
export class ThreeMapRenderer implements MapRenderer {
  readonly maxTexture: number;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly rig: CameraRig;
  private readonly uniforms;
  private readonly sky;
  private readonly own: MapScene;
  private readonly images: ImageLayer;
  private readonly tiles: TileLayer;
  private readonly tileBuildings: TileBuildings;
  private readonly groundView = new CameraGroundView();
  private finish: Finish | null = null;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  private base: 'drawn' | 'image' | 'tiles' = 'drawn';
  private style: MapStyle = 'scenic';
  private time: TimeOfDay = 'dusk';
  private light = lightFor('scenic', 'dusk');
  private target = this.light;
  private fading = 0;
  private focus = 0;

  private beforeFrame: (seconds: number) => boolean = () => false;
  private afterFrame: () => void = () => {};
  private last = performance.now();
  private quietFrames = 0;
  private readonly pace = new PaceKeeper(() => this.lowerQuality());
  private sharpness: number;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly world: World,
    quality: Quality,
  ) {
    const { land, projection, footprints } = world;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      stencil: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.maxTexture = this.renderer.capabilities.maxTextureSize;
    this.sharpness = quality.sharpness;
    this.rig = new CameraRig(this.ownStage, (x, y) => this.heightAt(x, y));
    const drawn = world.kind === 'drawn' ? world : null;
    this.uniforms = createUniforms(drawn?.land);
    const header = shaderHeader(quality, drawn?.land.grid.cell ?? 1);
    const materials = createMaterials(this.uniforms, header);
    this.sky = createSky(this.uniforms, header);
    const wake = () => this.wake();
    this.own =
      world.kind === 'drawn'
        ? createDrawnScene(world, quality, materials)
        : createMeasuredScene(world, quality, materials, this.uniforms, header, wake);
    this.scene.add(this.sky, ...this.own.parts, this.own.trees);
    this.images = new ImageLayer(this.scene);
    this.tiles = new TileLayer(this.scene, this.uniforms, header, wake);
    this.tileBuildings = new TileBuildings(
      this.scene,
      this.uniforms,
      header,
      footprints,
      (area, game, roll) => guessHeight(area, projection.toMap(game), land.builtAreas, roll),
      wake,
    );
    if (quality.high) this.finish = new Finish(this.renderer, this.scene, this.rig.camera);
    this.applyLight();
  }

  private get ownStage() {
    return this.world.kind === 'drawn' ? DRAWN : MEASURED;
  }

  /* ── Reading the view ── */

  get view(): Readonly<CameraView> {
    return this.rig.view;
  }
  get goal(): Readonly<CameraView> {
    return this.rig.goal;
  }
  get size() {
    return [this.rig.width, this.rig.height] as const;
  }
  get pixel() {
    return this.rig.pixel;
  }
  get minDistance() {
    return this.rig.stage.minDistance;
  }
  heightAt(x: number, y: number) {
    return this.base === 'drawn' ? this.world.land.heightAt(x, y) : 0;
  }
  project(x: number, y: number, lift = 0.6, height = this.heightAt(x, y)) {
    return this.rig.project(x, y, height + lift);
  }
  groundAt(sx: number, sy: number) {
    return this.rig.groundAt(sx, sy);
  }
  pickSite(sx: number, sy: number): Pin | null {
    if (this.base !== 'drawn' || this.pixel > 0.14 || this.rig.view.rise < 0.5) return null;
    let best: Pin | null = null;
    let nearest = Math.min(30, 12 + 1.1 / this.pixel);
    for (const site of this.world.sites) {
      const [x, y, visible] = this.project(site.x, site.y, 0.75);
      const distance = visible ? Math.hypot(x - sx, y - sy) : Infinity;
      if (distance < nearest) [nearest, best] = [distance, site.pin];
    }
    return best;
  }

  /* ── Moving the view ── */

  wake() {
    this.quietFrames = 0;
  }
  fly(to: Partial<CameraView>) {
    this.rig.fly(to);
    this.wake();
  }
  jump(to: Partial<CameraView>) {
    this.rig.jump(to);
    this.wake();
  }
  home() {
    this.rig.home();
    this.wake();
  }
  zoomAt(factor: number, sx = this.rig.width / 2, sy = this.rig.height / 2) {
    this.rig.zoomAt(factor, sx, sy);
    this.wake();
  }
  grip(from: ScreenPoint, to: ScreenPoint, zoom = 1, turn = 0) {
    this.rig.grip(from, to, zoom, turn);
    this.wake();
  }
  spread(a0: ScreenPoint, b0: ScreenPoint, a1: ScreenPoint, b1: ScreenPoint) {
    return this.rig.spread(a0, b0, a1, b1);
  }
  tilt(by: number) {
    this.rig.tilt(by);
    this.wake();
  }
  halt() {
    this.rig.halt();
    this.wake();
  }
  setInsets(insets: Insets) {
    this.rig.setInsets(insets);
    this.wake();
  }

  /* ── What is drawn ── */

  setTime(time: TimeOfDay) {
    this.time = time;
    this.fadeLight();
  }
  setStyle(style: MapStyle) {
    if (style === this.style) return;
    this.style = style;
    const scenic = style === 'scenic';
    this.own.setStyle(scenic);
    this.useLight();
  }
  setFocus(on: boolean) {
    this.focus = on ? 1 : 0;
    this.wake();
  }
  setSoft(on: boolean) {
    this.tiles.setColor(on ? SOFT_COLOR : 1);
    this.wake();
  }
  showDrawn() {
    this.images.clear();
    this.clearTiles();
    this.useBase('drawn', this.ownStage);
  }
  showImage(image: DecodedImage) {
    this.clearTiles();
    const { placement, extent } = this.images.show(image);
    this.useBase('image', imageStage(extent));
    return placement;
  }
  showTiles(set: TileSet, url: (tile: TileAddress) => string) {
    this.images.clear();
    this.tiles.show(set, url);
    this.tileBuildings.show(set, url);
    this.useBase('tiles', TILES);
  }
  private clearTiles() {
    this.tiles.clear();
    this.tileBuildings.clear();
  }
  private useBase(base: typeof this.base, stage: Stage) {
    this.base = base;
    this.rig.stage = stage;
    this.rig.clampGoal();
    const drawn = base === 'drawn';
    for (const part of this.own.parts) part.visible = drawn;
    this.useLight();
  }
  /** Tiles are always lit like the scenic map. The plain street style is only for our own. */
  private get lightStyle(): MapStyle {
    return this.base === 'drawn' ? this.style : 'scenic';
  }
  private useLight() {
    const scenic = this.lightStyle === 'scenic';
    this.uniforms.uPlain.value = scenic ? 0 : 1;
    this.own.trees.visible = scenic && this.base === 'drawn';
    this.sky.visible = scenic && this.base !== 'image';
    this.light = this.target = lightFor(this.lightStyle, this.time);
    this.fading = 0;
    this.applyLight();
    this.wake();
  }

  private fadeLight() {
    this.light = {
      colors: Object.fromEntries(
        COLOR_KEYS.map((k) => [k, this.light.colors[k].clone()]),
      ) as typeof this.light.colors,
      direction: this.light.direction.clone(),
      night: this.light.night,
    };
    this.target = lightFor(this.lightStyle, this.time);
    this.fading = 1.6;
    this.wake();
  }
  private applyLight() {
    applyLight(this.uniforms, this.light);
    this.renderer.setClearColor(this.base === 'drawn' ? this.light.colors.fog : displayColor(BACKDROP), 1);
  }

  /* ── The frame loop ── */

  start(beforeFrame: (seconds: number) => boolean, afterFrame: () => void) {
    this.beforeFrame = beforeFrame;
    this.afterFrame = afterFrame;
    this.resize();
    this.rig.snapInsets();
    addEventListener('resize', () => this.resize());
    requestAnimationFrame((t) => this.tick(t));
  }
  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.sharpness));
    this.renderer.setSize(width, height, false);
    this.finish?.resize(width, height);
    this.rig.resize(width, height);
    this.wake();
  }

  private tick(time: number) {
    requestAnimationFrame((t) => this.tick(t));
    const elapsed = (time - this.last) / 1000;
    const moving = this.quietFrames < 6;
    // While nothing moves, about 20 frames a second is plenty for the waves.
    if (!moving && this.fading <= 0 && elapsed < IDLE_FRAME) return;
    this.last = time;
    const seconds = Math.min(0.06, elapsed);
    const still = this.reducedMotion.matches;
    const held = this.beforeFrame(seconds);
    const left = this.rig.advance(seconds, held, still);
    this.quietFrames = held || left > 0.5 ? 0 : this.quietFrames + 1;
    this.fade(still ? 1 : Math.min(1, seconds * 4.5), seconds);
    this.updateUniforms(still ? 0 : seconds);
    this.updateScene(still ? 0 : seconds);
    if (this.finish && this.base === 'drawn' && this.style === 'scenic')
      this.finish.render(this.uniforms.uNight.value);
    else this.renderer.render(this.scene, this.rig.camera);
    if (moving && this.quietFrames === 0) this.pace.note(elapsed);
    this.afterFrame();
  }

  private fade(amount: number, seconds: number) {
    if (this.fading <= 0) return;
    this.fading -= seconds;
    for (const key of COLOR_KEYS) this.light.colors[key].lerp(this.target.colors[key], amount);
    this.light.direction.lerp(this.target.direction, amount);
    this.light.night += (this.target.night - this.light.night) * amount;
    this.applyLight();
  }
  private updateUniforms(seconds: number) {
    const { uniforms: u, rig } = this;
    const { d, p, rise } = rig.view;
    u.uT.value += seconds;
    u.uFocus.value += (this.focus - u.uFocus.value) * Math.min(1, 0.1 + seconds * 8);
    u.uRise.value = rise;
    u.uPx.value = rig.pixel;
    u.uD.value = d;
    u.uFogR.value.set(d * 1.6 + 120, d * 3.6 + 1300);
    u.uFogK.value = Math.min(1, Math.max(0, (p - 0.25) / 0.6));
  }
  private updateScene(seconds: number) {
    const { rig } = this;
    if (this.base === 'tiles') {
      const { rise, p } = rig.view;
      this.groundView.look(rig.camera, rig.height * this.renderer.getPixelRatio());
      this.tiles.update(this.groundView, Math.min(1, rise) * Math.min(1, p * 2), seconds);
      this.tileBuildings.update(this.groundView, rise > 0.06, seconds);
      this.sky.visible = p > 0.7;
      return;
    }
    if (this.base !== 'drawn') return;
    const isScenic = this.style === 'scenic';
    this.own.update({
      renderer: this.renderer,
      camera: rig.camera,
      at: rig.view,
      pixel: rig.pixel,
      isScenic,
      hasShadows: rig.pixel < 0.5 && rig.view.rise > 0.2,
      seconds,
    });
    if (!isScenic) return;
    this.sky.visible = rig.view.p > 0.7;
  }

  /** Gives up some polish first, then some sharpness. */
  private lowerQuality() {
    const { finish, sharpness } = this;
    if (finish) this.finish = null;
    else if (sharpness > 1) this.sharpness = Math.max(1, sharpness * 0.8);
    else return null;
    this.resize();
    return () => {
      [this.finish, this.sharpness] = [finish, sharpness];
      this.resize();
    };
  }
}
