import type { Notifier } from '../../application/ports';
import { $ } from './dom';

const SHOWN_FOR = 3600;

export class Toast implements Notifier {
  private readonly element = $('#toast');
  private timer = 0;

  notify(message: string) {
    this.element.textContent = message;
    this.element.hidden = false;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.clear(), SHOWN_FOR);
  }
  clear() {
    this.element.hidden = true;
  }
}
