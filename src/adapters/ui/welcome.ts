import { $ } from './dom';

/**
 * The introduction. It covers the page while the map loads, and stays up if the
 * map can't be drawn, so nobody (search engines included) is left with a blank page.
 */
export class Welcome {
  private readonly section = $('#welcome');
  private readonly close = $<HTMLButtonElement>('#welcome-close');
  private readonly status = $('#welcome-status');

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
  fail(message: string) {
    this.status.textContent = message;
  }
  private hide() {
    this.section.hidden = true;
  }
}
