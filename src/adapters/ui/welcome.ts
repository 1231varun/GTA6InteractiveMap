import { $ } from './dom';

/** What this browser can do about installing the map as an app. */
export interface Installer {
  readonly canInstall: boolean;
  readonly advice: string;
  install(): Promise<void>;
}

const FADE = 450;
const LETTERING = '800 52px "Sofia Sans Extra Condensed"';
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

/**
 * A short splash while the map loads, which fades into it. Behind it is the
 * introduction: it opens from the About button, and takes over if the map can't
 * be drawn, so nobody (search engines included) is left with a blank page.
 */
export class Welcome {
  private readonly section = $('#welcome');
  private readonly close = $<HTMLButtonElement>('#welcome-close');
  private readonly progress = $<HTMLProgressElement>('#splash progress');
  private readonly problem = $('#welcome-problem');
  private readonly offline = $('#welcome-offline');
  private readonly installButton = $<HTMLButtonElement>('#welcome-install');
  private isSaved = false;

  /** Lets the splash paint in its own lettering before drawing the map keeps the page busy. */
  async appear() {
    // Tabs in the background don't paint at all, so never wait for long.
    await Promise.race([document.fonts.load(LETTERING).then(nextPaint), pause(250)]);
  }
  /** How much of the map has arrived, from 0 to 1. */
  showProgress(share: number) {
    this.progress.hidden = false;
    this.progress.value = share;
  }
  /** The map is ready. Let it paint once, then fade into it. */
  finish() {
    this.section.classList.add('leaving');
    setTimeout(() => {
      this.section.hidden = true;
      this.section.className = 'over';
    }, FADE);
    this.close.hidden = false;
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
    this.section.classList.remove('loading');
    this.problem.hidden = false;
    this.problem.textContent = message;
  }
  private hide() {
    this.section.hidden = true;
  }
}
