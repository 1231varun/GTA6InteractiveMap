import type { Notifier } from '../../application/ports';

const CHECK_EVERY = 60 * 60 * 1000;

/** The published site only. While developing, a saved copy would hide every change. */
const isPublished = () =>
  import.meta.env.PROD && isSecureContext && location.hostname !== 'localhost' && window.top === window;
const wantsToSaveData = () =>
  !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

/** Keeps a copy of the site on this device, and says when it's ready or has changed. */
export class OfflineCopy {
  private checkedAt = Date.now();

  constructor(
    private readonly notifier: Notifier,
    private readonly onReady: () => void,
  ) {}

  async start() {
    if (!isPublished() || !('serviceWorker' in navigator)) return;
    const { serviceWorker } = navigator;
    const hadCopy = !!serviceWorker.controller;
    if (!hadCopy && wantsToSaveData()) return;
    try {
      const registration = await serviceWorker.register('sw.js', { updateViaCache: 'none' });
      serviceWorker.addEventListener('controllerchange', () => {
        if (hadCopy)
          this.notifier.notify('A new version of Afterglow is ready.', { label: 'Reload', run: () => location.reload() }); // prettier-ignore
      });
      await serviceWorker.ready;
      this.onReady();
      if (!hadCopy) this.notifier.notify('Saved. The map now opens without internet too');
      // An app on the home screen can stay open for days, so look again whenever it comes back.
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || Date.now() - this.checkedAt < CHECK_EVERY) return;
        this.checkedAt = Date.now();
        registration.update().catch(() => undefined);
      });
    } catch (error) {
      // Saving is a bonus. The map works without it.
      console.warn('The offline copy could not be saved.', error);
    }
  }
}
