import type { Object3D, PerspectiveCamera, WebGLRenderer } from 'three';
import type { Sight } from './tile-layer';

/** What's needed to draw one frame of our own map. */
export interface SceneFrame {
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  /** Where the camera is looking, from how far and how steeply. */
  at: { x: number; z: number; d: number; p: number };
  /** Map units per screen pixel there. */
  pixel: number;
  /** What can be seen of the ground. */
  sight: Sight;
  isScenic: boolean;
  hasShadows: boolean;
  seconds: number;
}

/** Our own map: land, buildings and traffic. The renderer doesn't mind which land it shows. */
export interface MapScene {
  /** Everything to show or hide as one. */
  readonly parts: Object3D[];
  /** Trees only belong to the scenic style. */
  readonly trees: Object3D;
  setStyle(isScenic: boolean): void;
  update(frame: SceneFrame): void;
}
