import type { FootprintReader } from '../../application/ports';
import type { Footprint } from '../../domain/footprints';
import type { Shade } from '../../domain/tiles';
import type { FootprintReply, FootprintRequest } from './footprint.worker';
import FootprintWorker from './footprint.worker?worker&inline';

/** Hands map tiles to a worker. It only starts once something asks. */
export class WorkerFootprintReader implements FootprintReader {
  private worker: Worker | null = null;
  private readonly waiting = new Map<number, (footprints: Footprint[]) => void>();
  private lastId = 0;

  read(url: string, shade: Shade): Promise<Footprint[]> {
    this.worker ??= this.start();
    const id = ++this.lastId;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      const request: FootprintRequest = { id, url: new URL(url, location.href).href, shade };
      this.worker!.postMessage(request);
    });
  }
  private start() {
    const worker = new FootprintWorker();
    worker.onmessage = ({ data: { id, footprints } }: MessageEvent<FootprintReply>) => {
      this.waiting.get(id)?.(footprints);
      this.waiting.delete(id);
    };
    worker.onerror = () => {
      for (const resolve of this.waiting.values()) resolve([]);
      this.waiting.clear();
    };
    return worker;
  }
}
