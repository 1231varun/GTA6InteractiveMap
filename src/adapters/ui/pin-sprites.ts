import type { Icon } from '../../data/kinds';
import type { Category } from '../../domain/pins';
import { colorOf } from './icons';

export interface PinLook {
  category: Category;
  icon: Icon;
  /** Radius of the round part, in screen pixels. */
  radius: number;
  found: boolean;
  /** Something here closes with a chapter. */
  timed: boolean;
  /** How many pins share the spot. */
  count: number;
  state: 'plain' | 'hover' | 'selected';
}
export interface Sprite {
  image: HTMLCanvasElement;
  /** Where the tip of the drop is, in image pixels. */
  tipX: number;
  tipY: number;
}

/** Any smaller, and an icon would be no more than a smudge. No pin is. */
export const SMALLEST = 8.5;
const INK = '#0e0d1d';
const FOUND = '#716a96';
const TICK = '#2f9e68';
const HOURGLASS = '#ffc24b';
const ACCENT = '#fff5c9';
/** The round part sits this far above the tip, so the sides meet it without a kink. */
export const LIFT = Math.SQRT2;

const paths = new Map<string, Path2D>();
const pathOf = ({ icon }: Icon) => {
  const known = paths.get(icon) ?? new Path2D(icon);
  paths.set(icon, known);
  return known;
};

function drop(radius: number) {
  const path = new Path2D();
  path.moveTo(0, 0);
  path.arc(0, -radius * LIFT, radius, Math.PI * 0.75, Math.PI * 0.25);
  path.closePath();
  return path;
}

/** Draws each kind of pin once and reuses the picture, which is what keeps thousands of them quick. */
export class PinSprites {
  private readonly sprites = new Map<string, Sprite>();
  private scale = 1;

  useScale(scale: number) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.sprites.clear();
  }
  get(look: PinLook): Sprite {
    const badge = Math.min(look.count, 100);
    const key = [
      look.category,
      look.icon.icon,
      look.radius,
      look.found,
      look.timed,
      look.state,
      badge,
    ].join();
    const known = this.sprites.get(key);
    if (known) return known;
    const sprite = this.paint({ ...look, count: badge });
    this.sprites.set(key, sprite);
    return sprite;
  }

  private paint({ category, icon, radius: r, found, timed, count, state }: PinLook): Sprite {
    const margin = 9;
    const width = r * 2 + margin * 2;
    const height = r * (1 + LIFT) + margin * 2;
    const image = document.createElement('canvas');
    image.width = Math.ceil(width * this.scale);
    image.height = Math.ceil(height * this.scale);
    const tipX = Math.round((width / 2) * this.scale);
    const tipY = Math.round((height - margin) * this.scale);
    const g = image.getContext('2d')!;
    g.setTransform(this.scale, 0, 0, this.scale, tipX, tipY);
    g.lineJoin = 'round';

    const shape = drop(r);
    if (state === 'selected') {
      g.strokeStyle = ACCENT;
      g.lineWidth = 9;
      g.stroke(shape);
    }
    // A dark outer line keeps the white one visible on pale ground.
    g.shadowColor = '#0008';
    g.shadowBlur = 3 * this.scale;
    g.shadowOffsetY = this.scale;
    g.strokeStyle = '#0e0d1db0';
    g.lineWidth = state === 'plain' ? 3.4 : 5.4;
    g.stroke(shape);
    g.shadowColor = 'transparent';
    g.strokeStyle = '#fff';
    g.lineWidth = state === 'plain' ? 2 : 4;
    g.stroke(shape);
    g.fillStyle = found ? FOUND : colorOf(category);
    g.fill(shape);

    // Small icons fill more of the drop, with bolder lines, so they still read.
    const size = r * (r < 10.5 ? 1.5 : 1.36);
    g.save();
    g.translate(0, -r * LIFT);
    g.scale(size / 24, size / 24);
    g.translate(-12, -12);
    g.fillStyle = g.strokeStyle = found ? '#fff' : INK;
    g.lineWidth = r < 10.5 ? 2.7 : 2.3;
    g.lineCap = 'round';
    if (icon.line) g.stroke(pathOf(icon));
    else g.fill(pathOf(icon));
    g.restore();
    if (timed) this.paintHourglass(g, r);
    if (count > 1) this.paintCount(g, count, r, found);
    else if (found) this.paintTick(g, r);
    return { image, tipX, tipY };
  }
  /** An amber hourglass on the other shoulder, for what won't wait. */
  private paintHourglass(g: CanvasRenderingContext2D, r: number) {
    const [x, y] = [-r * 0.8, -r * (LIFT + 0.72)];
    g.beginPath();
    g.arc(x, y, 6.5, 0, Math.PI * 2);
    g.fillStyle = HOURGLASS;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(x - 2.8, y - 3.4);
    g.lineTo(x + 2.8, y - 3.4);
    g.lineTo(x - 2.8, y + 3.4);
    g.lineTo(x + 2.8, y + 3.4);
    g.closePath();
    g.fill();
  }
  /** The same green tick as in the guides. */
  private paintTick(g: CanvasRenderingContext2D, r: number) {
    const [x, y] = [r * 0.8, -r * (LIFT + 0.72)];
    g.beginPath();
    g.arc(x, y, 6.5, 0, Math.PI * 2);
    g.fillStyle = TICK;
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 1.9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - 2.9, y + 0.2);
    g.lineTo(x - 0.8, y + 2.3);
    g.lineTo(x + 3, y - 2);
    g.stroke();
  }
  private paintCount(g: CanvasRenderingContext2D, count: number, r: number, found: boolean) {
    const text = count > 99 ? '99+' : String(count);
    g.font = "700 10px 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const half = Math.max(6.5, g.measureText(text).width / 2 + 3.5);
    const x = Math.min(r * 0.8, r + 8 - half);
    const y = -r * (LIFT + 0.72) - (r < 10.5 ? 2 : 0);
    g.beginPath();
    g.roundRect(x - half, y - 6.5, half * 2, 13, 6.5);
    g.fillStyle = found ? TICK : INK;
    g.fill();
    g.fillStyle = '#f7f2ff';
    g.fillText(text, x, y + 0.5);
  }
}
