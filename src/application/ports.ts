import type { AlignmentPoint } from '../domain/alignment';
import type { Vec2 } from '../domain/geometry';
import type { SheetPlacement } from '../domain/frames';
import type { Progress } from '../domain/progress';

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
  /** Single kinds that are switched off inside a category that's on. */
  offKinds: Record<string, boolean>;
  hideFound: boolean;
  story: boolean;
  labels: boolean;
  /** The chapter the player is in. 0 until they say, and then nothing is hidden. */
  chapterNow: number;
  time: TimeOfDay;
  mode: ViewMode;
  style: MapStyle;
  inside: boolean;
  /** '' for the drawn map, otherwise the id of a user image. */
  base: string;
  maps: UserImage[];
  /** Where the camera was: x, y, distance, and the name of the map that was showing. */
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

/** Photos stored on this computer. Empty when there are none. */
export interface LocalFiles {
  load(): Promise<{ photos: PhotoPair[] }>;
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
  /** The id of the pin whose open building is at this point of the screen. */
  pickSite(sx: number, sy: number): string | null;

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
  /** Stops drawing while something else covers the map. */
  setPaused(on: boolean): void;
  showDrawn(): void;
  showImage(image: DecodedImage): SheetPlacement;

  start(beforeFrame: (seconds: number) => boolean, afterFrame: () => void): void;
}

export interface Notifier {
  /** With something to do about it, the message stays until it's answered. */
  notify(message: string, action?: { label: string; run: () => void }): void;
}

export interface Clock {
  now(): number;
}
