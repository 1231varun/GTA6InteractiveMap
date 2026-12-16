import { LANDFORM_PLAN } from '../../data/landform-plan';
import type { Vec2 } from '../../domain/geometry';
import type { Pin } from '../../domain/pins';
import { esc } from '../ui/dom';

const n = (value: number) => +value.toFixed(1);

/** A soft closed curve through the midpoints of the control points. */
function coast(points: readonly Vec2[]) {
  const middle = ([ax, ay]: Vec2, [bx, by]: Vec2) => `${n((ax + bx) / 2)} ${n((ay + by) / 2)}`;
  const last = points[points.length - 1];
  return `M${middle(last, points[0])}${points
    .map((p, i) => `Q${n(p[0])} ${n(p[1])} ${middle(p, points[(i + 1) % points.length])}`)
    .join('')}Z`;
}
const ellipse = ([x, y, rx, ry, turn]: readonly number[]) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${n((turn * 180) / Math.PI)} ${x} ${y})"/>`;

const WHOLE = { x: 50, y: -95, w: 790, h: 1270 };

/** The part of the map that holds these pins, with room around them. */
function frame(pins: readonly Pin[], closeUp: boolean) {
  if (!closeUp || !pins.length) return WHOLE;
  const [xs, ys] = [pins.map((p) => p.x), pins.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = Math.max(150, (x1 - x0) * 1.2, (y1 - y0) * 0.9);
  const h = Math.max(w * 0.75, (y1 - y0) * 1.25);
  return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
}

/** A small drawing of the state. Big dots jump to their entry on the page, faint ones are only marked. */
export function drawMap(
  main: readonly Pin[],
  rest: readonly Pin[],
  label: string,
  color: string,
  closeUp = false,
) {
  const { x, y, w, h } = frame([...main, ...rest], closeUp);
  const unit = w / 100;
  const faint = rest.map((p) => `M${n(p.x)} ${n(p.y)}h0`).join('');
  const dots = main.map(
    (p) =>
      `<a href="#${esc(p.id)}"><circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(unit * 1.3)}"><title>${esc(p.name)}</title></circle></a>`,
  );
  return `<svg class="map" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" role="img" aria-label="${esc(label)}">
<g fill="#5d7a4c"><path d="${coast(LANDFORM_PLAN.mainland)}"/>${LANDFORM_PLAN.islands.map(ellipse).join('')}</g>
<g fill="#1c4d66">${LANDFORM_PLAN.lakes.map(ellipse).join('')}</g>
<path d="${faint}" stroke="${color}" stroke-opacity=".45" stroke-width="${n(unit * 1.2)}" stroke-linecap="round"/>
<g fill="${color}" stroke="#11142b" stroke-width="${n(unit * 0.35)}">${dots.join('')}</g></svg>`;
}
