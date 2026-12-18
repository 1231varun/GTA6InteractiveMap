import type { Projected } from '../../application/ports';
import { iconOf } from '../../data/kinds';
import { clamp } from '../../domain/geometry';
import type { Pin } from '../../domain/pins';
import { LIFT, PinSprites, SMALLEST, type PinLook } from './pin-sprites';

export interface PinMark {
  /** Position on the map. It never changes while the mark exists. */
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly items: Pin[];
  /** The one whose icon stands for all of them. */
  readonly face: Pin;
  readonly isSelected: boolean;
  readonly isFound: boolean;
  /** Something here closes with a chapter. */
  readonly isTimed: boolean;
  /** Where its tip is on screen, after the latest draw. */
  left: number;
  top: number;
  isVisible: boolean;
  /** Radius of its round part. Distant pins are smaller. */
  radius: number;
}

/** Radius from afar and from close by. The icon is readable at both. */
const SMALL = 9.5;
const LARGE = 12;
const TOUCH_REACH = 13;
const MOUSE_REACH = 4;

const toHalfPixel = (radius: number) => Math.round(radius * 2) / 2;
/** 0 from afar, 1 from close by. */
const closenessOf = (unitsPerPixel: number) => clamp(Math.log2(0.42 / unitsPerPixel) / 2.5, 0, 1);

/** A little bigger as you zoom in. */
export function pinRadius(unitsPerPixel: number, isPhone: boolean) {
  return (SMALL + (LARGE - SMALL) * closenessOf(unitsPerPixel)) * (isPhone ? 1.14 : 1);
}
/** Pins closer together than this many screen pixels become one. From afar there are so many that each needs room. */
export function pinSpacing(unitsPerPixel: number, isPhone: boolean) {
  return pinRadius(unitsPerPixel, isPhone) * (3 - 1.75 * closenessOf(unitsPerPixel));
}

/**
 * Every pin, drawn on one canvas. The canvas ignores the pointer, so pins can't
 * get between a hand and the map, and pointing at one only ever repaints it.
 */
export class PinLayer {
  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d')!;
  private readonly sprites = new PinSprites();
  private marks: PinMark[] = [];
  private order: PinMark[] = [];
  hovered: PinMark | null = null;

  constructor(parent: HTMLElement) {
    this.canvas.setAttribute('aria-hidden', 'true');
    parent.append(this.canvas);
  }

  get visible(): readonly PinMark[] {
    return this.order;
  }
  setMarks(marks: PinMark[]) {
    const { hovered } = this;
    this.marks = marks;
    this.hovered = (hovered && marks.find((m) => m.items[0] === hovered.items[0])) ?? null;
  }

  /** Works out where every pin is on screen and paints them, farthest first. */
  draw(project: (mark: PinMark) => Projected, [width, height]: readonly [number, number], radius: number) {
    const margin = radius * 3;
    for (const mark of this.marks) {
      const [left, top, isAhead, closeness] = project(mark);
      // Half pixels only, so a few sprites cover every size.
      mark.radius = toHalfPixel(Math.max(SMALLEST, radius * Math.min(1.1, closeness)));
      if (mark.isSelected) mark.radius = Math.max(mark.radius, LARGE);
      mark.left = left;
      mark.top = top;
      mark.isVisible =
        isAhead && left > -margin && left < width + margin && top > -margin && top < height + margin;
    }
    this.order = this.marks.filter((m) => m.isVisible).sort((a, b) => a.top - b.top);
    this.paint(width, height);
  }
  /** Paints again without moving anything. */
  repaint() {
    this.paint(this.canvas.clientWidth, this.canvas.clientHeight);
  }

  private paint(width: number, height: number) {
    const scale = Math.min(3, devicePixelRatio || 1);
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    if (this.canvas.width !== w || this.canvas.height !== h)
      Object.assign(this.canvas, { width: w, height: h }); // prettier-ignore
    else this.context.clearRect(0, 0, w, h);
    this.sprites.useScale(scale);
    const onTop: PinMark[] = [];
    for (const mark of this.order) {
      if (mark.isSelected || mark === this.hovered) onTop.push(mark);
      else this.stamp(mark, 'plain', scale);
    }
    for (const mark of onTop) this.stamp(mark, mark.isSelected ? 'selected' : 'hover', scale);
  }
  private stamp(
    { items, face, left, top, isFound, isTimed, radius }: PinMark,
    state: PinLook['state'],
    scale: number,
  ) {
    const { image, tipX, tipY } = this.sprites.get({
      category: face.cat,
      icon: iconOf(face),
      radius,
      found: isFound,
      timed: isTimed,
      count: items.length,
      state,
    });
    // Whole device pixels keep the icons crisp.
    this.context.drawImage(image, Math.round(left * scale) - tipX, Math.round(top * scale) - tipY);
  }

  /** The pin under a point. Fingers get more room than a mouse. */
  markAt(x: number, y: number, isTouch: boolean): PinMark | null {
    let best: PinMark | null = null;
    let nearest = Infinity;
    for (const mark of this.order) {
      // Measured to the line from the middle of the round part down to the tip.
      const { left, top, radius } = mark;
      const distance = Math.hypot(x - left, y - clamp(y, top - radius * LIFT, top - radius * 0.5));
      if (distance > radius + (isTouch ? TOUCH_REACH : MOUSE_REACH)) continue;
      // On a tie the later one wins, because it's drawn on top.
      if (distance <= nearest) [nearest, best] = [distance, mark];
    }
    return best;
  }
}
