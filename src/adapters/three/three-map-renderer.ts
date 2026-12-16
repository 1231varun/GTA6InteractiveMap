import { LinearSRGBColorSpace, Scene, WebGLRenderer } from 'three';
import type {
  CameraView,
  DecodedImage,
  Insets,
  MapRenderer,
  MapStyle,
  ScreenPoint,
  TimeOfDay,
} from '../../application/ports';
import type { Projection } from '../../domain/projection';
import { CameraRig, type Stage } from './camera-rig';
import { ImageLayer, type Extent } from './image-layer';
import { createDrawnScene, type DrawnWorld } from './drawn-scene';
import type { MapScene } from './map-scene';
import { createMaterials } from './materials';
import { createMeasuredScene, type MeasuredWorld } from './measured-scene';
import { PaceKeeper } from './pace-keeper';
import { Picture } from './picture';
import { BACKDROP, COLOR_KEYS, displayColor, lightFor } from './palette';
import type { Quality } from './quality';
import { createSky } from './sky';
import type { Sight } from './tile-layer';
import { applyLight, createUniforms, shaderHeader } from './uniforms';

/** Either the drawn world or the measured one, with what both need. */
export type World = { projection: Projection } & (
  ({ kind: 'drawn' } & DrawnWorld) | ({ kind: 'measured' } & Omit<MeasuredWorld, 'onSites'>)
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
const imageStage = ({ x0, x1, y0, y1 }: Extent): Stage => {
  const [x, y, margin] = [(x0 + x1) / 2, (y0 + y1) / 2, 60];
  return {
    limits: { x0: x0 - margin, x1: x1 + margin, y0: y0 - margin, y1: y1 + margin },
    minDistance: 6,
    home: { x, y, tiltedY: y, width: (x1 - x0) * 1.03, height: (y1 - y0) * 1.03 },
  };
};

const IDLE_FRAME = 0.045;

/** Draws everything with three.js. */
export class ThreeMapRenderer implements MapRenderer {
  readonly maxTexture: number;
  private readonly kind: World['kind'];
  private readonly landAt: (x: number, y: number) => number;
  /** Where the buildings you can look inside stand. */
  private sites: readonly { x: number; y: number; pin: string }[] = [];
  private readonly haze: Quality['haze'] | null;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly rig: CameraRig;
  private readonly uniforms;
  private readonly sky;
  private readonly own: MapScene;
  private readonly images: ImageLayer;
  private readonly picture: Picture;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  private base: 'drawn' | 'image' = 'drawn';
  private style: MapStyle = 'scenic';
  private time: TimeOfDay = 'dusk';
  private light = lightFor('scenic', 'dusk');
  private target = this.light;
  private fading = 0;
  private focus = 0;
  private isPaused = false;

  private beforeFrame: (seconds: number) => boolean = () => false;
  private afterFrame: () => void = () => {};
  private last = performance.now();
  private quietFrames = 0;
  private readonly pace: PaceKeeper;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    world: World,
    private readonly quality: Quality,
  ) {
    // Only what's needed later. The rest of the world is large, and phones are short of memory.
    this.kind = world.kind;
    this.landAt = world.kind === 'drawn' ? (x, y) => world.land.heightAt(x, y) : world.heightAt;
    this.haze = world.kind === 'drawn' ? null : quality.haze;
    if (world.kind === 'drawn') this.sites = world.sites.map(({ x, y, pin }) => ({ x, y, pin: pin.id }));
    this.renderer = new WebGLRenderer({
      canvas,
      // Edges are smoothed in a picture of our own, so the canvas itself can be plain.
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.startAgainWhenCardForgets();
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.maxTexture = this.renderer.capabilities.maxTextureSize;
    this.pace = new PaceKeeper(quality.movingShare);
    this.picture = new Picture(this.renderer, quality);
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
        : createMeasuredScene(
            {
              ...world,
              onSites: (sites) => (this.sites = sites.map(({ x, y, id }) => ({ x, y, pin: id }))),
            },
            quality,
            materials,
            this.uniforms,
            header,
            wake,
          );
    this.scene.add(this.sky, ...this.own.parts, this.own.trees);
    this.images = new ImageLayer(this.scene);
    this.applyLight();
  }

  /**
   * Phones can wipe the graphics card while the page is in the background. Most shapes only exist there, so
   * the page loads again, and opens at the same spot. A phone that does it straight away would do so forever.
   */
  private startAgainWhenCardForgets() {
    const started = performance.now();
    this.canvas.addEventListener('webglcontextrestored', () => {
      if (performance.now() - started > 20_000) location.reload();
    });
  }
  private get ownStage() {
    return this.kind === 'drawn' ? DRAWN : MEASURED;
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
    return this.base === 'drawn' ? this.landAt(x, y) : 0;
  }
  project(x: number, y: number, lift = 0.6, height = this.heightAt(x, y)) {
    return this.rig.project(x, y, height + lift);
  }
  groundAt(sx: number, sy: number) {
    return this.rig.groundAt(sx, sy);
  }
  pickSite(sx: number, sy: number): string | null {
    if (this.base !== 'drawn' || this.pixel > 0.14 || this.rig.view.rise < 0.5) return null;
    let best: string | null = null;
    let nearest = Math.min(30, 12 + 1.1 / this.pixel);
    for (const site of this.sites) {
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
  setPaused(on: boolean) {
    this.isPaused = on;
    this.wake();
  }
  showDrawn() {
    this.images.clear();
    this.useBase('drawn', this.ownStage);
  }
  showImage(image: DecodedImage) {
    const { placement, extent } = this.images.show(image);
    this.useBase('image', imageStage(extent));
    return placement;
  }
  private useBase(base: typeof this.base, stage: Stage) {
    this.base = base;
    this.rig.stage = stage;
    this.rig.clampGoal();
    const drawn = base === 'drawn';
    for (const part of this.own.parts) part.visible = drawn;
    this.useLight();
  }
  /** The plain street style is only for our own map. */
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
    const ratio = Math.min(devicePixelRatio || 1, this.quality.sharpness);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.picture.resize(Math.floor(width * ratio), Math.floor(height * ratio));
    this.rig.resize(width, height);
    this.wake();
  }

  private tick(time: number) {
    requestAnimationFrame((t) => this.tick(t));
    if (this.isPaused) return;
    const elapsed = (time - this.last) / 1000;
    const moving = this.quietFrames < 6;
    // While nothing moves, about 20 frames a second is plenty for the waves. People close by need a few more.
    const rest = this.rig.pixel < 0.02 ? IDLE_FRAME / 2 : IDLE_FRAME;
    if (!moving && this.fading <= 0 && elapsed < rest) return;
    this.last = time;
    const seconds = Math.min(0.06, elapsed);
    const still = this.reducedMotion.matches;
    const held = this.beforeFrame(seconds);
    const left = this.rig.advance(seconds, held, still);
    this.quietFrames = held || left > 0.5 ? 0 : this.quietFrames + 1;
    this.fade(still ? 1 : Math.min(1, seconds * 4.5), seconds);
    this.updateUniforms(still ? 0 : seconds);
    this.updateScene(still ? 0 : seconds);
    // Once the view rests there's time for every detail.
    this.picture.share = moving ? this.pace.share : 1;
    const isGraded = this.base === 'drawn' && this.style === 'scenic';
    this.picture.render(this.scene, this.rig.camera, { night: this.uniforms.uNight.value, isGraded });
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
    if (this.haze) u.uFogR.value.set(d * 1.4 + this.haze[0], d * 3.4 + this.haze[1]);
    else u.uFogR.value.set(d * 1.6 + 120, d * 3.6 + 1300);
    u.uFogK.value = Math.min(1, Math.max(0, (p - 0.25) / 0.6));
  }
  /** The part of the ground on screen, as far as the haze allows. */
  private sight(): Sight {
    const { rig, uniforms } = this;
    const { width: w, height: h, pixel } = rig;
    const far = uniforms.uFogR.value.y;
    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => rig.groundAt(x, y, far)); // prettier-ignore
    return {
      camera: rig.camera.position,
      corners,
      margin: Math.max(10, pixel * Math.min(w, h) * 0.35),
      pixel,
      distance: rig.view.d,
      far,
    };
  }
  private updateScene(seconds: number) {
    const { rig } = this;
    if (this.base !== 'drawn') return;
    const isScenic = this.style === 'scenic';
    this.own.update({
      renderer: this.renderer,
      camera: rig.camera,
      at: rig.view,
      pixel: rig.pixel,
      sight: this.sight(),
      isScenic,
      hasShadows: rig.pixel < 0.5 && rig.view.rise > 0.2,
      seconds,
    });
    if (!isScenic) return;
    this.sky.visible = rig.view.p > 0.7;
  }
}
