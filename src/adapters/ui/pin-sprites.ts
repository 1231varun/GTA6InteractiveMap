import { CATEGORIES } from '../../data/catalogue';
import type { Category } from '../../domain/pins';
import { colorOf } from './icons';

export interface PinLook {
  category: Category;
  /** Radius of the round part, in screen pixels. */
  radius: number;
  found: boolean;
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

/** Below this the drop is too small for an icon to be more than a smudge. */
export const ICON_RADIUS = 8.5;
/** And below this a number would cover the icon. */
const COUNT_RADIUS = 10.5;
const INK = '#11142b';
const FOUND = '#6b6f94';
const ACCENT = '#ffb84d';
/** The round part sits this far above the tip, so the sides meet it without a kink. */
export const LIFT = Math.SQRT2;

const icons = new Map<Category, Path2D>();
const iconOf = (category: Category) => {
  const known = icons.get(category) ?? new Path2D(CATEGORIES[category].icon);
  icons.set(category, known);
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
    const badge = look.count > 1 && look.radius >= COUNT_RADIUS ? Math.min(look.count, 100) : 1;
    const key = [look.category, look.radius, look.found, look.state, badge].join();
    const known = this.sprites.get(key);
    if (known) return known;
    const sprite = this.paint({ ...look, count: badge });
    this.sprites.set(key, sprite);
    return sprite;
  }

  private paint({ category, radius: r, found, count, state }: PinLook): Sprite {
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
    g.strokeStyle = '#11142bb0';
    g.lineWidth = state === 'plain' ? 3.4 : 5.4;
    g.stroke(shape);
    g.shadowColor = 'transparent';
    g.strokeStyle = '#fff';
    g.lineWidth = state === 'plain' ? 2 : 4;
    g.stroke(shape);
    g.fillStyle = found ? FOUND : colorOf(category);
    g.fill(shape);

    if (r >= ICON_RADIUS) {
      const { line } = CATEGORIES[category];
      g.save();
      g.translate(0, -r * LIFT);
      g.scale((r * 1.36) / 24, (r * 1.36) / 24);
      g.translate(-12, -12);
      g.fillStyle = g.strokeStyle = found ? '#fff' : INK;
      g.lineWidth = 2.3;
      g.lineCap = 'round';
      if (line) g.stroke(iconOf(category));
      else g.fill(iconOf(category));
      g.restore();
    }
    if (count > 1) this.paintCount(g, count, r);
    return { image, tipX, tipY };
  }
  private paintCount(g: CanvasRenderingContext2D, count: number, r: number) {
    const text = count > 99 ? '99+' : String(count);
    g.font = "700 10px 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const half = Math.max(6.5, g.measureText(text).width / 2 + 3.5);
    const x = Math.min(r * 0.8, r + 8 - half);
    const y = -r * (LIFT + 0.72);
    g.beginPath();
    g.roundRect(x - half, y - 6.5, half * 2, 13, 6.5);
    g.fillStyle = INK;
    g.fill();
    g.fillStyle = '#fff5e6';
    g.fillText(text, x, y + 0.5);
  }
}
