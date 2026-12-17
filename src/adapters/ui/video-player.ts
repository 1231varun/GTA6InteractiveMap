import { $, isFramed, onClick } from './dom';

const WATCH = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})(?:&t=(\d+)s)?$/;
const EDGE = 8;

/**
 * YouTube's own player for a video. From this address it knows people who are signed in to YouTube in the same browser,
 * so their Premium and watch history work here too. Safari and some others keep that from it.
 */
export function playerAddress(watchAddress: string) {
  const [, id, start] = WATCH.exec(watchAddress) ?? [];
  if (!id) return null;
  return `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0${start ? `&start=${start}` : ''}`;
}

/** A small window that plays a video over the map or a guide. It stays open while someone moves between them. */
export class VideoPlayer {
  private readonly box = $('#player');
  private readonly title = $('strong', this.box);
  private readonly outside = $<HTMLAnchorElement>('a', this.box);
  private readonly screen = $('.screen', this.box);

  constructor(private readonly onProblem: (message: string) => void) {
    // Inside another site YouTube may be blocked, so there the links open as usual.
    if (isFramed()) return;
    document.addEventListener('click', (e) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>('a.video');
      const isPlain = !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
      if (link && isPlain && this.play(link.href, link.dataset.title ?? '')) e.preventDefault();
    });
    onClick(this.box, '[data-a="close"]', () => this.close());
    onClick(this.box, '[data-a="size"]', () => {
      const isLarge = this.box.classList.toggle('large');
      $('[data-a="size"]', this.box).setAttribute('aria-pressed', String(isLarge));
      this.keepInside();
    });
    this.bindDragging();
    addEventListener('resize', () => this.keepInside());
  }

  /** Returns false for anything that isn't a YouTube video. */
  play(watchAddress: string, title: string) {
    const address = playerAddress(watchAddress);
    if (!address) return false;
    if (!navigator.onLine) {
      this.onProblem('Videos need the internet');
      return true;
    }
    const frame = document.createElement('iframe');
    frame.title = title || 'Video';
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    // YouTube refuses to play without knowing which site is asking. It gets the site's name, not the page.
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = address;
    this.screen.replaceChildren(frame);
    this.title.textContent = title;
    this.outside.href = watchAddress;
    this.box.hidden = false;
    this.keepInside();
    return true;
  }
  close() {
    this.box.hidden = true;
    // Taking the frame away is what stops the sound.
    this.screen.replaceChildren();
  }

  /** The title bar moves the window, so it never has to cover what someone is reading. */
  private bindDragging() {
    const bar = $('header', this.box);
    let grip: { id: number; x: number; y: number } | null = null;
    bar.addEventListener('pointerdown', (e) => {
      if (e.button || (e.target as Element).closest('a,button')) return;
      const { left, top } = this.box.getBoundingClientRect();
      grip = { id: e.pointerId, x: e.clientX - left, y: e.clientY - top };
      bar.setPointerCapture(e.pointerId);
      this.box.classList.add('dragging');
    });
    bar.addEventListener('pointermove', (e) => {
      if (grip?.id === e.pointerId) this.moveTo(e.clientX - grip.x, e.clientY - grip.y);
    });
    for (const type of ['pointerup', 'pointercancel'] as const)
      bar.addEventListener(type, () => {
        grip = null;
        this.box.classList.remove('dragging');
      });
  }
  private moveTo(x: number, y: number) {
    const { offsetWidth: width, offsetHeight: height, style } = this.box;
    style.left = `${Math.max(EDGE, Math.min(innerWidth - width - EDGE, x))}px`;
    style.top = `${Math.max(EDGE, Math.min(innerHeight - height - EDGE, y))}px`;
    style.right = style.bottom = 'auto';
  }
  /** Only matters once it has been moved. Until then the stylesheet places it. */
  private keepInside() {
    if (this.box.hidden || !this.box.style.left) return;
    const { left, top } = this.box.getBoundingClientRect();
    this.moveTo(left, top);
  }
}
