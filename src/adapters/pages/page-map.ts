import type { Pin } from '../../domain/pins';
import { esc } from '../ui/dom';

const n = (value: number) => +value.toFixed(1);

/** public/leonida.webp: our own map from straight above, and the part of it the picture covers. */
const PICTURE = { x: -70, y: -110, w: 1030, h: 1300 };
/** How tall the frame may be for its width, so the map never towers over the text beside it. */
const SHAPE = { flattest: 0.85, tallest: 1.22 };
const CLOSEST = 190;

/** The part of the picture that holds these pins, with room around them. */
function frame(pins: readonly Pin[]) {
  if (!pins.length) return PICTURE;
  const [xs, ys] = [pins.map((p) => p.x), pins.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let w = Math.max(CLOSEST, (x1 - x0) * 1.25);
  let h = Math.max(CLOSEST * SHAPE.flattest, (y1 - y0) * 1.2);
  w = Math.min(PICTURE.w, Math.max(w, h / SHAPE.tallest));
  h = Math.min(PICTURE.h, Math.max(h, w * SHAPE.flattest));
  // Slide it back inside rather than showing anything past the edge.
  const within = (middle: number, size: number, start: number, length: number) =>
    Math.min(start + length - size, Math.max(start, middle - size / 2));
  return {
    x: within((x0 + x1) / 2, w, PICTURE.x, PICTURE.w),
    y: within((y0 + y1) / 2, h, PICTURE.y, PICTURE.h),
    w,
    h,
  };
}

/** The map with a page's pins on it. Big dots jump to their entry on the page, faint ones are only marked. */
export function drawMap(
  root: string,
  main: readonly Pin[],
  rest: readonly Pin[],
  label: string,
  color: string,
) {
  const { x, y, w, h } = frame(main.length ? main : rest);
  const unit = w / 100;
  const isInside = (p: Pin) => p.x > x && p.x < x + w && p.y > y && p.y < y + h;
  const faint = rest.filter(isInside).map((p) => `M${n(p.x)} ${n(p.y)}h0`).join(''); // prettier-ignore
  const dots = main.map(
    (p) =>
      `<a href="#${esc(p.id)}"><circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(unit * 1.5)}"><title>${esc(p.name)}</title></circle></a>`,
  );
  return `<svg class="map" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" style="aspect-ratio:${n(w)}/${n(h)}" role="img" aria-label="${esc(label)}">
<image href="${root}leonida.webp" x="${PICTURE.x}" y="${PICTURE.y}" width="${PICTURE.w}" height="${PICTURE.h}"/>
<path d="${faint}" stroke="${color}" stroke-opacity=".7" stroke-width="${n(unit * 1.1)}" stroke-linecap="round"/>
<g fill="${color}" stroke="#fff" stroke-width="${n(unit * 0.5)}">${dots.join('')}</g></svg>`;
}
