/** Chrome and Edge let a page offer to install itself. Safari only does it from its own menu. */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone;
const isApplePhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // iPads say they're Macs, but no Mac has a touch screen.
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

export class InstallPrompt {
  private event: InstallEvent | null = null;

  constructor(onChange: () => void) {
    addEventListener('beforeinstallprompt', (e) => {
      // Shown from our own button instead of a banner over the map.
      e.preventDefault();
      this.event = e as InstallEvent;
      onChange();
    });
    addEventListener('appinstalled', () => {
      this.event = null;
      onChange();
    });
  }

  get canInstall() {
    return !!this.event;
  }
  /** What to tell people whose browser can't do it for them. */
  get advice() {
    if (isInstalled() || this.canInstall) return '';
    return isApplePhone() ? 'To add it to your home screen, tap Share, then Add to Home Screen.' : '';
  }
  async install() {
    const { event } = this;
    this.event = null;
    await event?.prompt();
  }
}
