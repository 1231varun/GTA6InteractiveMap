import type { AlignmentPoint } from '../domain/alignment';
import type { Survey } from '../domain/surveyed-land';
import type { Vec2 } from '../domain/geometry';
import type { Footprint } from '../domain/footprints';
import type { SheetPlacement } from '../domain/frames';
import type { Pin } from '../domain/pins';
import type { Progress } from '../domain/progress';
import type { Shade, TileAddress, TileSet } from '../domain/tiles';

/* What the application needs from the outside world. Adapters implement these. */

export type TimeOfDay = 'day' | 'dusk' | 'night';
export type MapStyle = 'scenic' | 'streets';
export type ViewMode = '2d' | '3d';

export interface UserImage {
  id: string;
  name: string;
  w: number;
  h: number;
  pts: AlignmentPoint[];
}

export interface Settings {
  off: Record<string, boolean>;
  offIn: Record<string, boolean>;
  hideFound: boolean;
  story: boolean;
  labels: boolean;
  chapter: number;
  time: TimeOfDay;
  mode: ViewMode;
  style: MapStyle;
  inside: boolean;
  /** '' for the drawn map, 'tiles:<id>' for a tile set, otherwise the id of a user image. */
  base: string;
  /** The tile map to go back to after the app itself had to leave it. '' when there's none. */
  returnTo: string;
  maps: UserImage[];
  /** Show other people's additions on top of a tile set. */
  patches: boolean;
  /** Mute the tiles' colours so the pins stand out. */
  soft: boolean;
  view: [number, number, number, string] | null;
}

export interface StateRepository {
  load(): { settings: Partial<Settings>; progress: Progress };
  save(settings: Settings, progress: Progress): void;
}

export interface ProgressSync {
  /** Connects if it can. Calls back with each copy that arrives from another device. */
  start(onRemote: (remote: Progress) => Progress | null): Promise<void>;
  push(progress: Progress): void;
  readonly active: boolean;
}

export interface ImageRepository {
  save(id: string, file: Blob): Promise<void>;
  load(id: string): Promise<Blob | undefined>;
  remove(id: string): Promise<void>;
}

export interface ImagePiece {
  source: HTMLCanvasElement;
  /** Position and size as a share of the whole image. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DecodedImage {
  w: number;
  h: number;
  pieces: ImagePiece[];
  shrunk: boolean;
}

export interface ImageDecoder {
  decode(file: Blob, maxTexture: number): Promise<DecodedImage>;
}

export interface PhotoPair {
  id: string;
  photos: { label: string; url: string }[];
}

/** Map tiles and photos stored on this computer. Empty when there are none. */
export interface LocalMapLibrary {
  load(): Promise<{ tileSets: TileSet[]; photos: PhotoPair[]; hasSurvey: boolean }>;
  tileUrl(set: TileSet, tile: TileAddress, withPatches: boolean): string;
}

/** The measured land, when it's available. */
export interface SurveySource {
  load(): Promise<Survey | null>;
  /** One sharper picture of the ground, or null if it can't be had. */
  tile(level: string, key: string): Promise<Uint8Array | null>;
}

/** Finds the buildings drawn on a map tile. */
export interface FootprintReader {
  read(url: string, shade: Shade): Promise<Footprint[]>;
}

export interface CameraView {
  x: number;
  z: number;
  /** Distance from the ground. */
  d: number;
  /** Tilt from straight down, in radians. */
  p: number;
  yaw: number;
  /** 0 flat, 1 full-height buildings. */
  rise: number;
}

/** Straight down, facing north. */
export const FLAT_VIEW = { p: 0, yaw: 0, rise: 0.04 } as const satisfies Partial<CameraView>;

export interface Insets {
  l: number;
  r: number;
  t: number;
  b: number;
}

export interface FingerSpread {
  turn: number;
  zoom: number;
  weight: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Where a spot on the map is on screen. */
export type Projected = [
  x: number,
  y: number,
  isAhead: boolean,
  /** 1 at the middle of the view, less for spots further from the camera. */
  closeness: number,
];

/** Draws the map. The interface and use cases only ever see this. */
export interface MapRenderer {
  readonly view: Readonly<CameraView>;
  readonly goal: Readonly<CameraView>;
  readonly size: readonly [number, number];
  /** Map units per screen pixel at the centre. */
  readonly pixel: number;
  readonly minDistance: number;
  readonly maxTexture: number;
  heightAt(x: number, y: number): number;
  project(x: number, y: number, lift?: number, height?: number): Projected;
  groundAt(sx: number, sy: number): Vec2;
  pickSite(sx: number, sy: number): Pin | null;

  fly(to: Partial<CameraView>): void;
  jump(to: Partial<CameraView>): void;
  home(): void;
  zoomAt(factor: number, sx?: number, sy?: number): void;
  /** Moves, zooms and turns in one step so the ground stays under the fingers. */
  grip(from: ScreenPoint, to: ScreenPoint, zoom?: number, turn?: number): void;
  spread(a0: ScreenPoint, b0: ScreenPoint, a1: ScreenPoint, b1: ScreenPoint): FingerSpread | null;
  tilt(by: number): void;
  halt(): void;
  wake(): void;

  setInsets(insets: Insets): void;
  setTime(time: TimeOfDay): void;
  setStyle(style: MapStyle): void;
  setFocus(on: boolean): void;
  setSoft(on: boolean): void;
  showDrawn(): void;
  showImage(image: DecodedImage): SheetPlacement;
  showTiles(set: TileSet, url: (tile: TileAddress) => string): void;

  start(beforeFrame: (seconds: number) => boolean, afterFrame: () => void): void;
}

export interface Notifier {
  notify(message: string): void;
}

export interface Clock {
  now(): number;
}
