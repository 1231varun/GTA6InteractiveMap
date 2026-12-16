import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import type { CameraView, FingerSpread, Insets, Projected, ScreenPoint } from '../../application/ports';
import { angleBetween, clamp, type Vec2 } from '../../domain/geometry';
import type { Extent } from './image-layer';

/** How far the camera may travel, and what "show everything" means, for one base map. */
export interface Stage {
  limits: Extent;
  minDistance: number;
  /** Centre, centre when tilted, width and height to fit. */
  home: { x: number; y: number; tiltedY: number; width: number; height: number };
}

const FIELD_OF_VIEW = 35;
const HALF_VIEW = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
const MAX_DISTANCE = 3400;
const MAX_TILT = 1.38;
const KEYS = ['x', 'z', 'p', 'yaw', 'rise'] as const;

/** Where the camera is, where it's heading, and how screen points meet the ground. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 12000);
  readonly goal: CameraView = { x: 500, z: 545, d: 2250, p: 0, yaw: 0, rise: 0.04 };
  readonly view: CameraView & { lift: number } = { ...this.goal, lift: 0 };
  width = 1;
  height = 1;
  private readonly probe = new PerspectiveCamera();
  private readonly raycaster = new Raycaster();
  private readonly cursor = new Vector2();
  private readonly point = new Vector3();
  private insets: Insets = { l: 0, r: 0, t: 0, b: 0 };
  private readonly shownInsets: Insets = { l: 0, r: 0, t: 0, b: 0 };

  constructor(
    public stage: Stage,
    private readonly heightAt: (x: number, y: number) => number,
  ) {}

  /** Map units per screen pixel at the centre. */
  get pixel() {
    return (2 * this.view.d * HALF_VIEW) / this.height;
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.applyInsets();
  }
  setInsets(insets: Insets) {
    this.insets = insets;
  }
  snapInsets() {
    Object.assign(this.shownInsets, this.insets);
    this.applyInsets();
  }
  private applyInsets() {
    const { l, r, t, b } = this.shownInsets;
    this.camera.setViewOffset(this.width, this.height, (r - l) / 2, (b - t) / 2, this.width, this.height);
    this.camera.updateProjectionMatrix();
  }

  /** Eases towards the goal. Returns how much was left to do. */
  advance(seconds: number, held: boolean, instantly: boolean) {
    const { view, goal } = this;
    const k = instantly ? 1 : 1 - Math.exp(-seconds * 9);
    let left = 0;
    for (const key of KEYS) {
      const gap = goal[key] - view[key];
      view[key] += gap * k;
      left += Math.abs(gap) / (key === 'x' || key === 'z' ? view.d * 0.002 : 0.01);
    }
    const zoom = Math.log(goal.d / view.d);
    view.d *= Math.exp(zoom * k);
    left += Math.abs(zoom) * 200;
    for (const side of ['l', 'r', 't', 'b'] as const) {
      const gap = this.insets[side] - this.shownInsets[side];
      if (Math.abs(gap) > 0.3) {
        this.shownInsets[side] += gap * k;
        left += 1;
      } else this.shownInsets[side] = this.insets[side];
    }
    // Ride over hills gently. Following every bump makes the view bob while dragging.
    const reach = view.d * 0.12;
    const around = [[0, 0], [0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]]; // prettier-ignore
    const ground =
      around.reduce((sum, [a, b]) => sum + this.heightAt(view.x + a, view.z + b), 0) / around.length;
    view.lift += (ground * Math.min(1, view.p) - view.lift) * (held ? k * 0.18 : k * 0.5);
    this.camera.near = Math.max(0.1, view.d * 0.04);
    this.camera.far = view.d * 5 + 5000;
    this.applyInsets();
    this.pose(this.camera);
    return left;
  }

  private pose(camera: PerspectiveCamera) {
    const { x, z, d, p, yaw, lift } = this.view;
    const [sp, cp, sy, cy] = [Math.sin(p), Math.cos(p), Math.sin(yaw), Math.cos(yaw)];
    camera.position.set(x + d * sp * sy, lift + d * cp, z + d * sp * cy);
    camera.up.set(-sy * cp, sp, -cy * cp);
    camera.lookAt(x, lift, z);
    camera.updateMatrixWorld();
  }

  private ray(sx: number, sy: number) {
    this.probe.copy(this.camera, false);
    this.pose(this.probe);
    this.probe.projectionMatrixInverse.copy(this.camera.projectionMatrixInverse);
    this.cursor.set((sx / this.width) * 2 - 1, 1 - (sy / this.height) * 2);
    this.raycaster.setFromCamera(this.cursor, this.probe);
    return this.raycaster.ray;
  }
  groundAt(sx: number, sy: number): Vec2 {
    const { origin, direction } = this.ray(sx, sy);
    const reach = this.view.d * 4;
    const t = direction.y < -0.04 ? Math.min((this.view.lift - origin.y) / direction.y, reach) : reach;
    return [origin.x + direction.x * t, origin.z + direction.z * t];
  }
  project(x: number, y: number, height: number): Projected {
    const closeness = this.view.d / this.point.set(x, height, y).distanceTo(this.camera.position);
    const p = this.point.project(this.camera);
    return [((p.x + 1) / 2) * this.width, ((1 - p.y) / 2) * this.height, p.z < 1, closeness];
  }

  clampGoal() {
    const { goal, stage } = this;
    goal.d = clamp(goal.d, stage.minDistance, MAX_DISTANCE);
    goal.p = clamp(goal.p, 0, MAX_TILT);
    goal.x = clamp(goal.x, stage.limits.x0, stage.limits.x1);
    goal.z = clamp(goal.z, stage.limits.y0, stage.limits.y1);
  }
  fly(to: Partial<CameraView>) {
    if (to.yaw !== undefined) this.view.yaw = angleBetween(this.view.yaw, 0);
    Object.assign(this.goal, to);
    this.clampGoal();
  }
  jump(to: Partial<CameraView>) {
    this.fly(to);
    Object.assign(this.view, this.goal);
  }
  halt() {
    for (const key of ['x', 'z', 'd', 'yaw', 'p'] as const) this.goal[key] = this.view[key];
  }
  home() {
    const { l, r, t, b } = this.insets;
    const { x, y, tiltedY, width, height } = this.stage.home;
    const free = [Math.max(200, this.width - l - r), Math.max(200, this.height - t - b)];
    const d = (Math.max(height / free[1], width / free[0]) * this.height) / (2 * HALF_VIEW);
    this.fly({ x, z: this.goal.p > 0.3 ? tiltedY : y, d, yaw: 0 });
  }

  /** Zooms while keeping the ground under one screen point still. */
  zoomAt(factor: number, sx: number, sy: number) {
    const current = { ...this.view };
    Object.assign(this.view, this.goal);
    const before = this.groundAt(sx, sy);
    this.view.d = clamp(this.goal.d * factor, this.stage.minDistance, MAX_DISTANCE);
    const after = this.groundAt(sx, sy);
    Object.assign(this.goal, {
      d: this.view.d,
      x: this.goal.x + before[0] - after[0],
      z: this.goal.z + before[1] - after[1],
    });
    Object.assign(this.view, current);
    this.clampGoal();
  }

  grip(from: ScreenPoint, to: ScreenPoint, zoom: number, turn: number) {
    const { view, goal, stage } = this;
    // High on a tilted screen a tiny move covers miles, so take hold a little lower there.
    let lower = 0;
    for (let i = 0; i < 14 && this.ray(from.x, from.y + lower).direction.y > -0.24; i++)
      lower += this.height * 0.05;
    const before = this.groundAt(from.x, from.y + lower);
    view.d = clamp(view.d * zoom, stage.minDistance, MAX_DISTANCE);
    view.yaw += turn;
    const after = this.groundAt(to.x, to.y + lower);
    const limit = view.d * 0.7;
    goal.x = view.x + clamp(before[0] - after[0], -limit, limit);
    goal.z = view.z + clamp(before[1] - after[1], -limit, limit);
    goal.d = view.d;
    goal.yaw = view.yaw;
    this.clampGoal();
    view.x = goal.x;
    view.z = goal.z;
  }

  /** Reads two fingers as points on the ground. Null when either is too near the horizon. */
  spread(a0: ScreenPoint, b0: ScreenPoint, a1: ScreenPoint, b1: ScreenPoint): FingerSpread | null {
    const weight = 1 - clamp((this.view.p - 0.95) / 0.35, 0, 1);
    const points = [a0, b0, a1, b1];
    if (weight <= 0 || points.some((q) => this.ray(q.x, q.y).direction.y > -0.2)) return null;
    const [p, q, r, s] = points.map((v) => this.groundAt(v.x, v.y));
    const before = [q[0] - p[0], q[1] - p[1]];
    const after = [s[0] - r[0], s[1] - r[1]];
    const lengths = [Math.hypot(before[0], before[1]), Math.hypot(after[0], after[1])];
    if (Math.min(...lengths) < 1e-6) return null;
    const turn = angleBetween(Math.atan2(after[1], after[0]), Math.atan2(before[1], before[0]));
    return { turn, zoom: lengths[0] / lengths[1], weight };
  }
  tilt(by: number) {
    this.goal.p += by;
    this.clampGoal();
    this.view.p = this.goal.p;
  }
}
