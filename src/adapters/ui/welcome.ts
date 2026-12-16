import { $ } from './dom';

/** What this browser can do about installing the map as an app. */
export interface Installer {
  readonly canInstall: boolean;
  readonly advice: string;
  install(): Promise<void>;
}

const FADE = 700;
/** Shown one at a time while the map loads. */
const TIPS = [
  'Tap a pin for steps, codes and video guides.',
  'Switch to Night and zoom into Vice Beach.',
  'Search for a car, gun or shop to jump straight to it.',
  'Tick things off as you find them. Your progress stays on this device.',
  'Press 3D to see the city rise up from the map.',
  'Looking for a party? Try the beach after dark.',
  'Use the filters to show only what you still need.',
];
const NEXT_TIP = 3200;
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
  private readonly share = $('#splash .meter b');
  private readonly status = $('#splash [role=status]');
  private tips = 0;
  private readonly problem = $('#welcome-problem');
  private readonly offline = $('#welcome-offline');
  private readonly installButton = $<HTMLButtonElement>('#welcome-install');
  private isSaved = false;

  /** Lets the splash paint in its own lettering before drawing the map keeps the page busy. */
  async appear() {
    this.showTips();
    // Tabs in the background don't paint at all, so never wait for long.
    await Promise.race([document.fonts.load(LETTERING).then(nextPaint), pause(250)]);
  }
  /** How much of the map has arrived, from 0 to 1. */
  showProgress(share: number) {
    this.progress.value = share;
    this.share.textContent = `${Math.round(share * 100)}%`;
    // Building takes a moment longer, and keeps the page too busy to say anything new.
    if (share === 1) this.status.textContent = 'Switching on the neon…';
  }
  /** The map is ready. Let it paint once, then fade into it. */
  finish() {
    clearInterval(this.tips);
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
    clearInterval(this.tips);
    this.section.classList.remove('loading');
    this.problem.hidden = false;
    this.problem.textContent = message;
  }
  private showTips() {
    const tip = $('#splash .tip');
    let i = Math.floor(Math.random() * TIPS.length);
    const show = () => (tip.textContent = TIPS[i++ % TIPS.length]);
    show();
    this.tips = window.setInterval(show, NEXT_TIP);
  }
  private hide() {
    this.section.hidden = true;
  }
}
