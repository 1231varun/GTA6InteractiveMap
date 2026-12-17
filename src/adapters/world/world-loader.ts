import type { SurveyInfo } from '../../domain/survey-format';
import type { SurveyFiles } from '../survey/survey-files';
import type { GroundPlan, Halves, Wishes, WorldPart } from './prepare';
import type { Order, Reply } from './world-worker';
import WorldWorker from './world-worker?worker&inline';

/** The measured world, arriving piece by piece from the worker that prepares it. */
export class WorldStream {
  private readonly listeners: ((part: WorldPart) => void)[] = [];
  /** Parts that came before anyone was listening. */
  private readonly early: WorldPart[] = [];
  private readonly waiting = new Map<number, (halves: Halves | null) => void>();
  private count = 0;

  private constructor(
    private readonly worker: Worker,
    private readonly files: SurveyFiles,
    private readonly levels: SurveyInfo['levels'],
    readonly ground: GroundPlan,
  ) {
    worker.onmessage = ({ data }: MessageEvent<Reply>) => this.receive(data);
  }

  /** Downloads the land and waits until the ground can be drawn. Null when there's no land to show. */
  static async open(
    files: SurveyFiles,
    wishes: Wishes,
    onProgress: (share: number) => void,
  ): Promise<WorldStream | null> {
    const packed = await files.overview(onProgress);
    if (!packed) return null;
    const { levels } = packed.info;
    const worker = new WorldWorker();
    try {
      const ground = await new Promise<GroundPlan>((resolve, reject) => {
        worker.onerror = (e) => reject(new Error(e.message));
        worker.onmessage = ({ data }: MessageEvent<Reply>) => {
          if (data.part === 'ground') resolve(data);
          if (data.part === 'failed') reject(new Error(data.message));
        };
        const order: Order = { do: 'prepare', ...packed, wishes };
        worker.postMessage(order, packed.files);
      });
      return new WorldStream(worker, files, levels, ground);
    } catch (error) {
      worker.terminate();
      console.warn("The measured land couldn't be prepared, so the drawn one is used instead.", error);
      return null;
    }
  }

  onPart(listener: (part: WorldPart) => void) {
    this.listeners.push(listener);
    for (const part of this.early.splice(0)) listener(part);
  }
  /** One sharper picture of the ground, unpacked by the worker. */
  async tile(level: string, key: string): Promise<Halves | null> {
    const file = await this.files.tile(level, key);
    if (!file) return null;
    return new Promise((resolve) => {
      const id = this.count++;
      this.waiting.set(id, resolve);
      const cell = this.levels.find((l) => l.name === level)?.cell ?? 1;
      const order: Order = { do: 'tile', id, file, cell };
      this.worker.postMessage(order, [file]);
    });
  }

  private receive(reply: Reply) {
    if (reply.part === 'tile') {
      this.waiting.get(reply.id)?.(reply.halves);
      this.waiting.delete(reply.id);
    } else if (reply.part === 'failed') console.warn('Part of the world is missing.', reply.message);
    else if (reply.part === 'done') {
      if (import.meta.env.DEV) console.info(`World ready after ${reply.seconds.toFixed(1)} s`);
    } else if (this.listeners.length) for (const listener of this.listeners) listener(reply);
    else this.early.push(reply);
  }
}
