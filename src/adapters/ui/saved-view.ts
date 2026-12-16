import type { Guide } from '../../application/guide';
import type { MapRenderer } from '../../application/ports';
import { isFramed } from './dom';
import { isReading } from './guide-reader';

const PAUSE = 500;

/** Remembers where you were, in storage and in the address so it can be bookmarked. */
export class SavedView {
  private timer = 0;
  constructor(
    private readonly guide: Guide,
    private readonly renderer: MapRenderer,
  ) {
    addEventListener('hashchange', () => this.restore());
  }

  remember() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.write(), PAUSE);
  }
  private write() {
    const { x, z, d } = this.renderer.goal;
    const { settings, mapName } = this.guide;
    settings.view = [x, z, d, mapName];
    this.guide.save();
    // An open guide has its own step in the browser's history. Changing the address there would undo this on the way back.
    if (isFramed() || isReading()) return;
    const parts = [x, z, d].map((v) => v.toFixed(1));
    try {
      history.replaceState(
        null,
        '',
        `#${[...parts, ...(mapName ? [encodeURIComponent(mapName)] : [])].join(',')}`,
      );
    } catch {
      /* not allowed here */
    }
  }
  /** Returns false if there is nothing saved for the current map. */
  restore(snap = false) {
    const { settings, mapName } = this.guide;
    const { view } = settings;
    const [x, z, d, where = ''] = location.hash.slice(1).split(',');
    const fromAddress = [x, z, d].map(Number);
    const usable =
      [x, z, d].every(Boolean) && fromAddress.every(Number.isFinite) && decodeURIComponent(where) === mapName;
    const at = usable
      ? fromAddress
      : view && (view[3] || '') === mapName
        ? view.slice(0, 3).map(Number)
        : null;
    if (!at?.every(Number.isFinite)) return false;
    this.renderer[snap ? 'jump' : 'fly']({ x: at[0], z: at[1], d: at[2] });
    return true;
  }
}
