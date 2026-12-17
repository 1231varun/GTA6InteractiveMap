import { $, isFramed, onClick } from './dom';

/** Says hello to a guide page, which then hands its links to the app instead of following them. */
export const READER_HELLO = 'afterglow:reader';
const OUR_PAGES = 'a[href^="guides/"],a[href^="credits/"]';
const MAP_LINK = /^(#(pin|show)=[^\s"'<>]{1,120})?$/;

/** What a guide page can tell the app. Nothing in it is trusted. */
interface Note {
  page?: unknown;
  title?: unknown;
  scroll?: unknown;
  map?: unknown;
  open?: unknown;
  video?: unknown;
  name?: unknown;
  found?: unknown;
}
interface Wishes {
  open: (address: string) => void;
  close: () => void;
  /** Follows a link to the map. */
  follow: (hash: string) => void;
  play: (address: string, title: string) => void;
  onTitle: (title: string) => void;
  /** Marks a pin as found, or as not found after all. */
  toggleFound: (id: string) => void;
  found: () => string[];
  /** Told when the panel hides the whole map, and when it stops doing so. */
  onCover: (isCovered: boolean) => void;
}

/** Shows the guide pages in a panel over the map, so following a link never reloads the app. */
export class GuideReader {
  private readonly panel = $('#reader');
  private frame = $<HTMLIFrameElement>('iframe', this.panel);
  private readonly outside = $<HTMLAnchorElement>('a', this.panel);
  private readonly title = $('strong', this.panel);
  private cameFrom: HTMLElement | null = null;
  private loaded = '';
  private returnTo: number | undefined;
  /** How far down the open page someone has read. */
  scroll = 0;

  constructor(private readonly wishes: Wishes) {
    // Inside another site there are no pages to show.
    if (isFramed()) return;
    document.addEventListener('click', (e) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>(OUR_PAGES);
      const isPlain = !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
      if (!link || !isPlain || e.defaultPrevented) return;
      e.preventDefault();
      wishes.open(new URL(link.getAttribute('href')!, location.href).href);
    });
    onClick(this.panel, '[data-a="close"]', () => wishes.close());
    addEventListener('message', (e: MessageEvent<Note | null>) => {
      if (e.source === this.frame.contentWindow && this.isOpen && e.data) this.hear(e.data);
    });
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      e.stopImmediatePropagation();
      wishes.close();
    }, true); // prettier-ignore
  }

  get isOpen() {
    return !this.panel.hidden;
  }
  /** Opens a page, at the spot it was left if there is one. */
  show(address: string, title: string, scroll?: number) {
    this.outside.href = address;
    this.title.textContent = title;
    this.returnTo = scroll;
    this.scroll = scroll ?? 0;
    const wasOpen = this.isOpen;
    if (!wasOpen) {
      this.cameFrom = document.activeElement as HTMLElement | null;
      this.panel.hidden = false;
      document.body.classList.add('reading');
      this.wishes.onCover(this.panel.clientWidth >= innerWidth);
    }
    // The page someone just came from is still here, so going back to it is instant.
    if (this.loaded === address && scroll !== undefined) {
      this.showFound();
      this.scrollBack();
    } else this.load(address);
    if (!wasOpen) $('[data-a="close"]', this.panel).focus();
  }
  hide() {
    if (!this.isOpen) return;
    this.panel.hidden = true;
    document.body.classList.remove('reading');
    this.wishes.onCover(false);
    this.cameFrom?.focus?.();
  }

  /** Ticks off what's been found, on the page that's open. */
  showFound() {
    if (this.isOpen) this.frame.contentWindow?.postMessage({ found: this.wishes.found() }, '*');
  }

  private hear({ page, title, scroll, map, open, video, name, found }: Note) {
    const { wishes } = this;
    if (typeof scroll === 'number' && scroll >= 0) this.scroll = scroll;
    if (typeof title === 'string' && title) {
      this.title.textContent = title.slice(0, 80);
      wishes.onTitle(title.slice(0, 80));
    }
    if (typeof page === 'string') {
      if (/^https?:|^file:/.test(page)) this.outside.href = page;
      this.showFound();
      this.scrollBack();
    }
    if (typeof found === 'string') wishes.toggleFound(found);
    if (typeof video === 'string') wishes.play(video, typeof name === 'string' ? name.slice(0, 200) : '');
    if (typeof open === 'string' && this.isOurs(open)) wishes.open(open);
    if (typeof map !== 'string') return;
    if (map && MAP_LINK.test(map)) wishes.follow(map);
    else wishes.close();
  }
  private isOurs(address: string) {
    return ['guides/', 'credits/'].some((path) => address.startsWith(new URL(path, location.href).href));
  }
  private scrollBack() {
    if (this.returnTo !== undefined) this.frame.contentWindow?.postMessage({ scroll: this.returnTo }, '*');
    this.returnTo = undefined;
  }
  /** A fresh frame for every page, which keeps the frame's own steps out of the browser's history. */
  private load(address: string) {
    const frame = document.createElement('iframe');
    frame.title = this.frame.title;
    frame.addEventListener('load', () => frame.contentWindow?.postMessage(READER_HELLO, '*'));
    frame.src = address;
    this.frame.replaceWith(frame);
    this.frame = frame;
    this.loaded = address;
  }
}
