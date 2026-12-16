import { $, isFramed, onClick } from './dom';

/** Says hello to a guide page, which then hands its links to the map over instead of following them. */
export const READER_HELLO = 'afterglow:reader';
const OUR_PAGES = 'a[href^="guides/"],a[href^="credits/"]';
const MAP_LINK = /^(#(pin|show)=[^\s"'<>]{1,120})?$/;

/** Whether the browser's current step is an open guide. */
export const isReading = () => !!(history.state as { reading?: boolean } | null)?.reading;

/** Opens the guide pages in a panel over the map, so following a link never reloads the app. */
export class GuideReader {
  private readonly panel = $('#reader');
  private frame = $<HTMLIFrameElement>('iframe', this.panel);
  private readonly outside = $<HTMLAnchorElement>('a', this.panel);
  private readonly title = $('strong', this.panel);
  private cameFrom: HTMLElement | null = null;

  constructor(
    private readonly follow: (hash: string) => void,
    /** Told when the panel hides the whole map, and when it stops doing so. */
    private readonly onCover: (isCovered: boolean) => void,
  ) {
    // Inside another site there are no pages to show.
    if (isFramed()) return;
    document.addEventListener('click', (e) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>(OUR_PAGES);
      const isPlain = !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
      if (!link || !isPlain || e.defaultPrevented) return;
      e.preventDefault();
      this.open(link.getAttribute('href')!);
    });
    onClick(this.panel, 'button', () => this.close());
    addEventListener(
      'message',
      (e: MessageEvent<{ map?: unknown; page?: unknown; title?: unknown } | null>) => {
        if (e.source !== this.frame.contentWindow || !this.isOpen || !e.data) return;
        const { map, page, title } = e.data;
        if (typeof title === 'string') this.title.textContent = title.slice(0, 80);
        if (typeof page === 'string' && /^https?:|^file:/.test(page)) this.outside.href = page;
        if (typeof map !== 'string') return;
        this.close();
        if (map && MAP_LINK.test(map)) this.follow(map);
      },
    );
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      e.stopImmediatePropagation();
      this.close();
    }, true); // prettier-ignore
    // The back button closes the panel, as people expect on a phone.
    addEventListener('popstate', () => this.isOpen && this.hide());
  }

  get isOpen() {
    return !this.panel.hidden;
  }
  open(href: string) {
    const address = new URL(href, location.href).href;
    this.outside.href = address;
    // Replacing keeps the frame's own steps out of the browser's history.
    if (this.isOpen) {
      this.frame.contentWindow?.location.replace(address);
      return;
    }
    this.load(address);
    this.cameFrom = document.activeElement as HTMLElement | null;
    this.panel.hidden = false;
    document.body.classList.add('reading');
    this.onCover(this.panel.clientWidth >= innerWidth);
    history.pushState({ reading: true }, '');
    $('button', this.panel).focus();
  }
  close() {
    if (!this.isOpen) return;
    if (isReading()) history.back();
    this.hide();
  }
  /** A fresh frame every time, so a page that was read before doesn't keep its memory or its history. */
  private load(address: string) {
    const frame = document.createElement('iframe');
    frame.title = this.frame.title;
    frame.addEventListener('load', () => frame.contentWindow?.postMessage(READER_HELLO, '*'));
    frame.src = address;
    this.frame.replaceWith(frame);
    this.frame = frame;
  }
  private hide() {
    this.panel.hidden = true;
    document.body.classList.remove('reading');
    this.onCover(false);
    this.cameFrom?.focus?.();
  }
}
