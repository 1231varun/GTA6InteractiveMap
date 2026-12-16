import type { Notifier } from '../../application/ports';
import { $ } from './dom';

const SHOWN_FOR = 3600;
type Action = NonNullable<Parameters<Notifier['notify']>[1]>;

export class Toast implements Notifier {
  private readonly element = $('#toast');
  private readonly text = $('span', this.element);
  private readonly button = $<HTMLButtonElement>('.act', this.element);
  private readonly later = $<HTMLButtonElement>('.later', this.element);
  private timer = 0;
  /** A message that asks for something. Others only cover it for a moment. */
  private waiting: { message: string; action: Action } | null = null;

  constructor() {
    this.button.addEventListener('click', () => {
      const { waiting } = this;
      this.dismiss();
      waiting?.action.run();
    });
    this.later.addEventListener('click', () => this.dismiss());
  }

  notify(message: string, action?: Action) {
    if (action) this.waiting = { message, action };
    this.show(message, action);
    clearTimeout(this.timer);
    if (!action) this.timer = window.setTimeout(() => this.clear(), SHOWN_FOR);
  }
  clear() {
    clearTimeout(this.timer);
    if (this.waiting) this.show(this.waiting.message, this.waiting.action);
    else this.element.hidden = true;
  }
  private dismiss() {
    this.waiting = null;
    this.clear();
  }
  private show(message: string, action?: Action) {
    this.text.textContent = message;
    this.button.textContent = action?.label ?? '';
    this.button.hidden = this.later.hidden = !action;
    this.element.hidden = false;
  }
}
