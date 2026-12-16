/** Frames slower than this count against the quality. */
const SLOW = 0.027;
const PATIENCE = 18;
const TRIAL = 40;

/**
 * Lowers the quality when frames come too slowly, one step at a time. Browsers on battery often cap the
 * frame rate, and no amount of simplifying helps with that, so a step that gains nothing is taken back.
 */
export class PaceKeeper {
  private slow = 0;
  private sum = 0;
  private trial: { before: number; frames: number; sum: number; undo: () => void } | null = null;
  private hasGivenUp = false;

  /** lower takes one step down and returns how to undo it, or null when there's nothing left to lower. */
  constructor(private readonly lower: () => (() => void) | null) {}

  /** Call with the length of each frame, in seconds, while the view is moving. */
  note(elapsed: number) {
    // A long gap means the page was away, not slow.
    if (this.hasGivenUp || elapsed > 0.5) return;
    if (this.trial) {
      this.judge(elapsed);
      return;
    }
    if (elapsed > SLOW) {
      this.slow++;
      this.sum += elapsed;
    } else this.slow = Math.max(0, this.slow - 0.25);
    if (this.slow <= 0) this.sum = 0;
    if (this.slow < PATIENCE) return;
    const before = this.sum / Math.ceil(this.slow);
    [this.slow, this.sum] = [0, 0];
    const undo = this.lower();
    if (undo) this.trial = { before, frames: 0, sum: 0, undo };
    else this.hasGivenUp = true;
  }

  private judge(elapsed: number) {
    const trial = this.trial!;
    trial.frames++;
    trial.sum += elapsed;
    if (trial.frames < TRIAL) return;
    this.trial = null;
    if (trial.sum / trial.frames < trial.before * 0.92) return;
    trial.undo();
    this.hasGivenUp = true;
  }
}
