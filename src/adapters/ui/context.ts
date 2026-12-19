import type { BaseMaps } from '../../application/base-maps';
import type { Guide } from '../../application/guide';
import type { MapRenderer, TimeOfDay, ViewMode } from '../../application/ports';
import type { Vec2 } from '../../domain/geometry';
import type { Wanted } from '../../domain/loot';
import type { Pin } from '../../domain/pins';
import type { CardShell } from './card-shell';
import type { Layout } from './layout';
import type { Toast } from './toast';

/** What one part of the interface can ask of the rest. */
export interface Actions {
  openPin(pin: Pin, fly?: boolean): void;
  openPlace(key: string): void;
  openGroup(pins: Pin[]): void;
  openAlignment(): void;
  openBackup(): void;
  closeCard(): void;
  /** Moves the map so everything that's showing fits. */
  fitShown(): void;
  /** Ranks the places with one kind of loot, and shows only those on the map. */
  openLoot(wanted: Wanted): void;
  setMode(mode: ViewMode, keepView?: boolean): void;
  setTime(time: TimeOfDay): void;
  setInside(on: boolean): void;
  /** Waits for a tap on the map. */
  askForSpot(message: string, then: (at: Vec2) => void): void;
}

export interface Ui {
  guide: Guide;
  maps: BaseMaps;
  renderer: MapRenderer;
  toast: Toast;
  layout: Layout;
  card: CardShell;
  actions: Actions;
  selected: Pin | null;
}
