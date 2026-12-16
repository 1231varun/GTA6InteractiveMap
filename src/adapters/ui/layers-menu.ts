import type { BaseMapOption } from '../../application/base-maps';
import type { Ui } from './context';
import { $, esc, onClick } from './dom';

const swatch = ({ id, kind }: BaseMapOption) => `<i class="${kind === 'drawn' ? id : 'mine'}"></i>`;

/** Switches between map styles and the user's own images. */
export class LayersMenu {
  private readonly button = $('#layersbtn');
  private readonly menu = $('#layersmenu');

  constructor(private readonly ui: Ui) {
    this.button.addEventListener('click', () => this.toggle(!!this.menu.hidden));
    addEventListener('pointerdown', (e) => {
      if (!this.menu.hidden && !$('#layers').contains(e.target as Node)) this.toggle(false);
    });
    this.bindFiles();
    ui.maps.events.on('change', () => this.render());
    this.render();
  }

  private toggle(open: boolean) {
    this.menu.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
  }
  private render() {
    const { maps, actions } = this.ui;
    const options = maps.options.map(
      (o) =>
        `<button class="style" role="radio" data-base="${esc(o.id)}" aria-checked="${o.id === maps.current}">${swatch(o)}<span>${esc(o.name)}</span></button>`,
    );
    this.menu.innerHTML = `${options.join('')}
      ${maps.image ? '<button class="wide" data-do="align">Line up this image</button>' : ''}
      <button class="wide" data-do="add">Add my own map image</button>`;
    onClick(this.menu, '[data-base]', ({ dataset }) => {
      this.toggle(false);
      void maps.choose(dataset.base!);
    });
    onClick(this.menu, '[data-do=add]', () => $('#mapfile').click());
    onClick(this.menu, '[data-do=align]', () => {
      this.toggle(false);
      actions.openAlignment();
    });
  }
  private bindFiles() {
    const { maps } = this.ui;
    const input = $<HTMLInputElement>('#mapfile');
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      this.toggle(false);
      if (file) void maps.add(file);
    });
    addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      document.body.classList.add('drop');
    });
    addEventListener('dragleave', (e) => !e.relatedTarget && document.body.classList.remove('drop'));
    addEventListener('drop', (e) => {
      e.preventDefault();
      document.body.classList.remove('drop');
      const file = e.dataTransfer?.files[0];
      if (file) void maps.add(file);
    });
  }
}
