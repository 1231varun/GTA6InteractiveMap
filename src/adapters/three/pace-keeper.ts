/** Shares of the sharpest picture to draw at, from best to worst. */
const STEPS = [1, 0.9, 0.8, 0.71, 0.63, 0.56, 0.5] as const;
/** Seconds a frame may take before it counts as slow. A little more than one sixtieth. */
const SLOW = 0.0205;
const SMOOTH = 0.018;
/** Slow frames in a row before something is done, frames to judge it by, and good ones before trying for more. */
const PATIENCE = 10;
const TRIAL = 24;
const CONTENT = 150;
/** How long to leave alone what didn't work, in frames. */
const REST = 900;

/**
 * Keeps the map moving smoothly by drawing at less than full sharpness when the device can't keep up, and goes back
 * up when it can. Browsers that save power may cap the frame rate, and no amount of simplifying helps with that, so
 * a step that gains nothing is taken back.
 */
export class PaceKeeper {
  private step: number;
  private average = 1 / 60;
  private slow = 0;
  private smooth = 0;
  private resting = 0;
  private trial: { from: number; before: number; frames: number; sum: number } | null = null;

  constructor(start: number) {
    this.step = Math.max(0, STEPS.findIndex((s) => s <= start)); // prettier-ignore
  }
  /** How sharply to draw while moving. */
  get share() {
    return STEPS[this.step];
  }

  /** Call with the length of each frame, in seconds, while the view is moving. */
  note(elapsed: number) {
    // A long gap means the page was away, not slow.
    if (elapsed > 0.4) return;
    this.average += (elapsed - this.average) * 0.3;
    if (this.resting > 0) this.resting--;
    if (this.trial) {
      this.judge(elapsed);
      return;
    }
    this.slow = elapsed > SLOW ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    this.smooth = elapsed < SMOOTH ? this.smooth + 1 : Math.max(0, this.smooth - 6);
    if (this.slow >= PATIENCE && !this.resting && this.step < STEPS.length - 1) this.move(1);
    else if (this.smooth >= CONTENT && !this.resting && this.step > 0) this.move(-1);
  }

  private move(by: number) {
    this.trial = { from: this.step, before: this.average, frames: 0, sum: 0 };
    this.step += by;
    this.slow = this.smooth = 0;
  }
  private judge(elapsed: number) {
    const trial = this.trial!;
    trial.frames++;
    trial.sum += elapsed;
    if (trial.frames < TRIAL) return;
    this.trial = null;
    const now = trial.sum / trial.frames;
    const wentDown = this.step > trial.from;
    // Less sharp has to be faster, and sharper mustn't be slower.
    if (wentDown ? now < trial.before * 0.94 : now < SLOW) return;
    this.step = trial.from;
    this.resting = REST;
  }
}
