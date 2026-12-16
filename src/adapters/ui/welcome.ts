import { $ } from './dom';

/** What this browser can do about installing the map as an app. */
export interface Installer {
  readonly canInstall: boolean;
  readonly advice: string;
  install(): Promise<void>;
}

/**
 * The introduction. It covers the page while the map loads, and stays up if the
 * map can't be drawn, so nobody (search engines included) is left with a blank page.
 */
export class Welcome {
  private readonly section = $('#welcome');
  private readonly close = $<HTMLButtonElement>('#welcome-close');
  private readonly status = $('#welcome-status');
  private readonly offline = $('#welcome-offline');
  private readonly installButton = $<HTMLButtonElement>('#welcome-install');
  private isSaved = false;

  /** The map is ready: step aside, and come back only when asked. */
  finish() {
    this.status.hidden = true;
    this.close.hidden = false;
    this.section.classList.add('over');
    this.hide();
    this.close.addEventListener('click', () => this.hide());
    this.section.addEventListener('click', (e) => e.target === this.section && this.hide());
    this.section.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      this.hide();
    });
    $('#about').addEventListener('click', () => {
      this.section.hidden = false;
      this.close.focus();
    });
  }
  /** Says once the map works offline, and how to put it on the home screen. */
  showSaved(installer: Installer) {
    this.isSaved = true;
    this.installButton.onclick = () => void installer.install().then(() => this.refreshInstall(installer));
    this.refreshInstall(installer);
  }
  refreshInstall(installer: Installer) {
    if (!this.isSaved) return;
    this.offline.hidden = false;
    this.offline.textContent = ['Saved on this device, so it opens without internet.', installer.advice]
      .filter(Boolean)
      .join(' ');
    this.installButton.hidden = !installer.canInstall;
  }
  fail(message: string) {
    this.status.textContent = message;
  }
  private hide() {
    this.section.hidden = true;
  }
}
