import type { BaseMapOption } from '../../application/base-maps';
import type { Ui } from './context';
import { $, each, esc, onClick } from './dom';

const swatch = ({ id, kind, preview }: BaseMapOption) =>
  kind === 'tiles' && preview
    ? `<i style="background-image:url('${esc(preview)}');background-size:165%;background-position:8% 42%"></i>`
    : `<i class="${kind === 'drawn' ? id : 'mine'}"></i>`;

/** Copies opened on this computer, where the user's tiles exist but can't be reached. */
const isLocalCopy = () => /^(file:|.*\/\/(localhost|127\.0\.0\.1)[:/])/.test(location.href);
const NO_TILES = `<p class="note wide">Your own map tiles aren't in this copy. Start the app with <code>npm run dev</code>, then <a href="http://localhost:5173/">open it here</a>.</p>`;

/** Switches between map styles, tiles on this computer and the user's own images. */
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
    const { maps, actions, guide } = this.ui;
    const { soft, patches } = guide.settings;
    const tick = (key: string, on: boolean, text: string) =>
      `<label class="wide"><input type="checkbox" data-tick="${key}" ${on ? 'checked' : ''}>${text}</label>`;
    const onTiles = maps.canTilt && !maps.isDrawn;
    const options = maps.options.map(
      (o) =>
        `<button class="style" role="radio" data-base="${esc(o.id)}" aria-checked="${o.id === maps.current}">${swatch(o)}<span>${esc(o.name)}</span></button>`,
    );
    this.menu.innerHTML = `${options.join('')}
      ${isLocalCopy() && !maps.options.some((o) => o.kind === 'tiles') ? NO_TILES : ''}
      ${onTiles ? tick('soft', soft, 'Softer colours') : ''}
      ${maps.hasPatches ? tick('patches', patches, "Add other fans' drawings") : ''}
      ${maps.image ? '<button class="wide" data-do="align">Line up this image</button>' : ''}
      <button class="wide" data-do="add">Add my own map image</button>`;
    onClick(this.menu, '[data-base]', ({ dataset }) => {
      this.toggle(false);
      void maps.choose(dataset.base!);
    });
    each(this.menu, '[data-tick]', (box) =>
      box.addEventListener('change', () => {
        const { checked } = box as HTMLInputElement;
        if (box.dataset.tick === 'soft') maps.setSoft(checked);
        else maps.setPatches(checked);
      }),
    );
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
