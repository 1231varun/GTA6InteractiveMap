import { $, onClick } from './dom';
import type { Layout } from './layout';

type Handlers = Record<string, (element: HTMLElement) => void>;

/** The sliding card. Content is HTML; buttons name their action in data-a. */
export class CardShell {
  readonly element = $('#card');
  constructor(private readonly layout: Layout) {}

  get isOpen() {
    return !this.element.hidden;
  }
  show(html: string, handlers: Handlers, keepScroll = false) {
    const top = this.element.scrollTop;
    this.element.innerHTML = html;
    this.element.hidden = false;
    this.element.scrollTop = keepScroll ? top : 0;
    for (const [action, act] of Object.entries(handlers)) onClick(this.element, `[data-a="${action}"]`, act);
    this.layout.update();
  }
  hide() {
    this.element.hidden = true;
    this.layout.update();
  }
  field<T extends HTMLElement = HTMLElement>(action: string) {
    return $<T>(`[data-a="${action}"]`, this.element);
  }
}

export const closeButton = '<button class="icon" data-a="close" aria-label="Close">×</button>';
