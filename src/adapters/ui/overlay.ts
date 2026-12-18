import { CATEGORIES } from '../../data/catalogue';
import { iconOf } from '../../data/kinds';
import { PLACES } from '../../data/places';
import { byKind, stack } from '../../domain/clustering';
import type { Vec2 } from '../../domain/geometry';
import type { Pin } from '../../domain/pins';
import type { Place } from '../../domain/places';
import type { Ui } from './context';
import { $, esc } from './dom';
import { PinLayer, pinRadius, pinSpacing, type PinMark } from './pin-layer';
import { titleOf } from './pin-row';
import { LIFT } from './pin-sprites';
import { viewKey } from './view-key';

type Box = [left: number, top: number, right: number, bottom: number];

interface Label {
  key: string;
  place: Place;
  element: HTMLButtonElement;
  width: number;
  height: number;
  /** Offset from its place, or null while hidden. */
  offset: Vec2 | null;
}

const REGROUP_PAUSE = 220;
const RELAYOUT_PAUSE = 260;
/** Names listed when pointing at several pins at once, or kinds when there are more. */
const TIP_LINES = 4;
/** The pin that stands for a group: your own if there is one, or else one of its most common kind. */
const faceOf = (pins: Pin[]): Pin =>
  pins.find((p) => p.cat === 'mine') ??
  byKind(byKind(pins, (p) => p.cat)[0][1], (p) => iconOf(p).icon)[0][1][0];
const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const moveTo = (element: HTMLElement, x: number, y: number) =>
  (element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`);

/** Pins, place names and markers that float above the map. */
export class Overlay {
  private readonly pinArea = $('#pins');
  private readonly labelLayer = $('#labels');
  private readonly pins = new PinLayer(this.pinArea);
  private readonly tip = document.createElement('div');
  private readonly tags: HTMLElement[] = [];
  private readonly labels: Label[];
  private pointer: Vec2 | null = null;
  private marks: { element: HTMLElement; at: Vec2 }[] = [];
  private named: PinMark[] = [];
  private grouping = '';
  private lastView = '';
  private groupedAt = 0;
  private laidOutAt = 0;
  private dirty = true;

  constructor(
    private readonly ui: Ui,
    private readonly isBusy: () => boolean,
    private readonly isAligning: () => boolean,
  ) {
    this.labels = Object.entries(PLACES as Record<string, Place>)
      .map(([key, place]): Label => {
        const element = document.createElement('button');
        element.className = `label t${place.tier}${place.water ? ' water' : ''}`;
        element.textContent = place.name;
        element.tabIndex = -1;
        element.onclick = () => ui.actions.openPlace(key);
        this.labelLayer.append(element);
        return { key, place, element, width: 0, height: 0, offset: null };
      })
      .sort((a, b) => a.place.tier - b.place.tier);
    this.tip.className = 'pintip';
    this.tip.hidden = true;
    this.labelLayer.append(this.tip);
    this.watchPointer();
    this.measure();
    void document.fonts?.ready.then(() => this.measure());
  }

  private measure() {
    for (const label of this.labels)
      [label.width, label.height] = [label.element.offsetWidth, label.element.offsetHeight];
    this.dirty = true;
  }
  setVisible(visible: boolean) {
    this.pinArea.style.visibility = this.labelLayer.style.visibility = visible ? '' : 'hidden';
    this.dirty = true;
  }
  setMarks(marks: { name: string; at: Vec2 }[]) {
    this.marks.forEach((m) => m.element.remove());
    this.marks = marks.map(({ name, at }) => {
      const element = document.createElement('div');
      element.className = 'mark';
      element.innerHTML = `<b>${esc(name)}</b>`;
      this.labelLayer.append(element);
      return { element, at };
    });
    this.dirty = true;
  }

  /** Works out which pins to show, and which would cover each other. */
  regroup() {
    const { guide, renderer, maps, layout, selected } = this.ui;
    const blocked = this.isAligning() || !maps.canPlacePins;
    const shown = blocked ? [] : guide.pins.filter((p) => p.id !== selected?.id && guide.isShown(p));
    // Your own pins and the written guide come first, so they're never hidden behind the rest.
    const rank = (p: Pin) => (p.cat === 'mine' ? 0 : p.imported ? 2 : 1);
    shown.sort((a, b) => rank(a) - rank(b));
    const onScreen = this.groundToScreen();
    const toMark = (x: number, y: number, items: Pin[], isSelected = false): PinMark => ({
      x, y, items, face: faceOf(items), isSelected, height: renderer.heightAt(x, y), isFound: items.every((p) => guide.isFound(p)), isTimed: items.some((p) => guide.isTimed(p)),
      left: 0, top: 0, isVisible: false, radius: 0,
    }); // prettier-ignore
    const marks = stack(shown, (p) => onScreen(guide.positionOf(p)), pinSpacing(renderer.pixel, layout.isPhone))
      .map(({ items }) => toMark(...guide.positionOf(items[0]), items)); // prettier-ignore
    if (selected && !blocked) marks.push(toMark(...guide.positionOf(selected), [selected], true));
    this.pins.setMarks(marks);
    this.dirty = true;
  }

  /**
   * How the ground lies on screen, in pixels, as if all of it were at the middle of the view. Sliding the map changes
   * nothing, so groups only change when it's zoomed, turned or tilted.
   */
  private groundToScreen(): (at: Vec2) => Vec2 {
    const { renderer } = this.ui;
    const { x, z } = renderer.goal;
    const step = renderer.pixel * 20;
    const [ax, ay] = renderer.project(x, z, 0, 0);
    const [bx, by] = renderer.project(x + step, z, 0, 0);
    const [cx, cy] = renderer.project(x, z + step, 0, 0);
    const [a, b, c, d] = [(bx - ax) / step, (by - ay) / step, (cx - ax) / step, (cy - ay) / step];
    return ([px, py]) => [px * a + py * c, px * b + py * d];
  }
  /** Changes whenever the pins need grouping again: every bit of zoom, turn or tilt that makes a difference. */
  private groupingKey() {
    const { pixel } = this.ui.renderer;
    const toScreen = this.groundToScreen();
    const [[ax, ay], [bx, by]] = [toScreen([pixel, 0]), toScreen([0, pixel])];
    const turn = Math.round((Math.atan2(ay - bx, ax + by) * 180) / Math.PI / 12);
    const tilt = Math.round(Math.abs(ax * by - ay * bx) * 8);
    return [Math.round(Math.log2(pixel) * 5), turn, tilt].join();
  }

  /* ── Pointing at pins ── */

  private watchPointer() {
    const stage = $('#stage');
    stage.addEventListener('pointermove', (e) => {
      const isFree = e.pointerType === 'mouse' && !e.buttons;
      this.pointer = isFree ? [e.clientX, e.clientY] : null;
      this.point();
    });
    stage.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.point();
    });
  }
  /** Highlights the pin under the mouse. Nothing on the map moves. */
  private point() {
    const { pins, pointer } = this;
    const canPoint = pointer && !this.isAligning() && this.pinArea.style.visibility !== 'hidden';
    const mark = canPoint ? pins.markAt(...pointer, false) : null;
    if (mark !== pins.hovered) {
      pins.hovered = mark;
      pins.repaint();
      $('#gl').classList.toggle('over', !!mark);
      this.tip.hidden = !mark;
      if (mark) this.tip.innerHTML = this.describe(mark);
    }
    if (mark) moveTo(this.tip, mark.left, mark.top - mark.radius * (1 + LIFT) - 8);
  }
  private describe({ items }: PinMark) {
    if (items.length === 1) return esc(titleOf(this.ui, items[0]));
    const title = `<strong>${items.length} pins here</strong>`;
    if (items.length <= TIP_LINES)
      return title + items.map((p) => `<br>${esc(titleOf(this.ui, p))}`).join('');
    const kinds = byKind(items, (p) => p.cat);
    const lines = kinds.slice(0, TIP_LINES).map(([cat, { length }]) => `<br>${length} × ${esc(length > 1 ? CATEGORIES[cat].name : CATEGORIES[cat].one)}`); // prettier-ignore
    const rest = items.length - kinds.slice(0, TIP_LINES).reduce((sum, [, { length }]) => sum + length, 0);
    return `${title}${lines.join('')}${rest ? `<br>and ${rest} more` : ''}`;
  }
  /** Opens the pin at a point on screen. Returns false if there isn't one. */
  openAt(x: number, y: number, isTouch: boolean) {
    const mark = this.pins.markAt(x, y, isTouch);
    if (!mark) return false;
    if (mark.items.length === 1) this.ui.actions.openPin(mark.items[0]);
    else this.zoomTo(mark.items);
    return true;
  }

  private zoomTo(pins: Pin[]) {
    const { guide, renderer, actions } = this.ui;
    const at = pins.map((p) => guide.positionOf(p));
    const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const span = Math.max(x1 - x0, (y1 - y0) * 1.35);
    const closest = renderer.minDistance;
    if (span < closest * 0.045 || renderer.goal.d < closest * 1.3) actions.openGroup(pins);
    else
      renderer.fly({
        x: (x0 + x1) / 2,
        z: (y0 + y1) / 2,
        d: Math.min(renderer.goal.d * 0.6, Math.max(closest, span * 3.1)),
      });
  }

  /** Runs after each frame. Cheap while nothing has changed. */
  update() {
    const { renderer, layout } = this.ui;
    const view = viewKey(renderer);
    if (view === this.lastView && !this.dirty) return false;
    this.lastView = view;
    const now = performance.now();
    const busy = this.isBusy();
    // Regroup at most a few times a second during a pinch.
    const grouping = this.groupingKey();
    if (grouping !== this.grouping && (!busy || now - this.groupedAt > REGROUP_PAUSE)) {
      this.grouping = grouping;
      this.groupedAt = now;
      this.regroup();
    }
    const relayout = this.dirty || !busy || now - this.laidOutAt > RELAYOUT_PAUSE;
    if (relayout) this.laidOutAt = now;
    this.dirty = false;

    this.pins.draw(
      (m) => renderer.project(m.x, m.y, 0.2, m.height),
      renderer.size,
      pinRadius(renderer.pixel, layout.isPhone),
    );
    this.point();
    if (relayout) this.layOutLabels();
    else this.followLabels();
    for (const mark of this.marks)
      moveTo(mark.element, ...(renderer.project(...mark.at, 0).slice(0, 2) as [number, number]));
    this.nameBuildings(relayout);
    return true;
  }

  /** Between layouts each name just follows the ground, keeping its side of the pin. */
  private followLabels() {
    for (const { element, key, offset } of this.labels) {
      if (!offset) continue;
      const [x, y] = this.ui.renderer.project(...this.ui.guide.positionOfPlace(key), 0);
      moveTo(element, x + offset[0], y + offset[1]);
    }
  }
  private layOutLabels() {
    const { renderer, guide, maps } = this.ui;
    const { pixel } = renderer;
    const [width, height] = renderer.size;
    const wanted = guide.settings.labels && maps.isDrawn;
    // From afar, names may cross the pins. Closer in there's room to keep clear of them.
    const taken: Box[] = pixel > 0.3 ? [] : this.pins.visible.map((m) => this.boxOf(m));
    const names: Box[] = [];
    for (const label of this.labels) {
      const { tier } = label.place;
      const inRange = tier === 1 ? pixel > 0.28 : tier === 2 ? pixel < 2.3 : pixel < 0.5;
      let offset: Vec2 | null = null;
      if (wanted && inRange) {
        const [x, y, ahead] = renderer.project(...guide.positionOfPlace(label.key), 0);
        if (ahead && x > -60 && x < width + 60 && y > -20 && y < height + 20)
          offset = this.findSpot(label, x, y, taken, names);
        if (offset) {
          const box: Box = [
            x + offset[0],
            y + offset[1],
            x + offset[0] + label.width,
            y + offset[1] + label.height,
          ];
          taken.push(box);
          names.push(box);
          moveTo(label.element, box[0], box[1]);
        }
      }
      label.offset = offset;
      label.element.style.visibility = offset ? 'visible' : 'hidden';
    }
  }
  private findSpot(
    { width: w, height: h, offset, place }: Label,
    x: number,
    y: number,
    taken: Box[],
    names: Box[],
  ) {
    const spots: Vec2[] = [[-w / 2, 7], [-w / 2, -h - 12], [17, -h / 2], [-w - 17, -h / 2], [-w / 2, 22], [-w / 2, -h - 30]]; // prettier-ignore
    const isFree = ([dx, dy]: Vec2, others: Box[]) =>
      !others.some((o) => overlaps([x + dx, y + dy, x + dx + w, y + dy + h], o));
    const stay = offset && spots.find((s) => s[0] === offset[0] && s[1] === offset[1]);
    if (stay && isFree(stay, taken)) return stay;
    const free = spots.find((s) => isFree(s, taken));
    // Regions and towns keep their names even when pins are in the way.
    return free ?? (place.tier < 3 ? spots.slice(0, 2).find((s) => isFree(s, names)) : undefined) ?? null;
  }

  private boxOf({ left, top, radius: r }: PinMark): Box {
    return [left - r, top - r * (1 + LIFT), left + r, top];
  }

  /** Names the nearest enterable buildings, skipping any name that would cover another. */
  private nameBuildings(relayout: boolean) {
    const { guide, renderer, layout } = this.ui;
    const on = guide.settings.inside && renderer.pixel < 0.09;
    if (on && !relayout) return this.followTags();
    const used: Box[] = [];
    const named: PinMark[] = [];
    const most = layout.isPhone ? 9 : 26;
    const singles = on ? this.pins.visible.filter((m) => m.items.length === 1) : [];
    for (const mark of [...singles].sort(
      (a, b) => Number(b.isSelected) - Number(a.isSelected) || b.top - a.top,
    )) {
      const box = this.boxOf(mark);
      const half = titleOf(this.ui, mark.items[0]).length * 3.9 + 10;
      const tag: Box = [mark.left - half, box[1] - 30, mark.left + half, box[1] - 4];
      if (named.length >= most || used.some((u) => overlaps(tag, u))) continue;
      named.push(mark);
      used.push(tag, box);
    }
    this.named = named;
    named.forEach((mark, i) => {
      this.tags[i] ??= this.createTag();
      this.tags[i].textContent = titleOf(this.ui, mark.items[0]);
    });
    this.tags.forEach((tag, i) => (tag.hidden = i >= named.length));
    this.followTags();
  }
  private followTags() {
    this.named.forEach((mark, i) => moveTo(this.tags[i], mark.left, this.boxOf(mark)[1] - 6));
  }
  private createTag() {
    const tag = document.createElement('div');
    tag.className = 'pintip';
    this.labelLayer.append(tag);
    return tag;
  }
}
