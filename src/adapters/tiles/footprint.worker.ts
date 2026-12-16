import { readFootprints, type Footprint } from '../../domain/footprints';
import type { Shade } from '../../domain/tiles';

export interface FootprintRequest {
  id: number;
  url: string;
  shade: Shade;
}
export interface FootprintReply {
  id: number;
  footprints: Footprint[];
}

/** Reads buildings off a map tile away from the main thread, so the map never stutters. */
self.onmessage = async ({ data: { id, url, shade } }: MessageEvent<FootprintRequest>) => {
  let footprints: Footprint[] = [];
  try {
    const response = await fetch(url);
    const bitmap = response.ok ? await createImageBitmap(await response.blob()) : null;
    if (bitmap) {
      const { width, height } = bitmap;
      const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
      context.drawImage(bitmap, 0, 0);
      footprints = readFootprints(context.getImageData(0, 0, width, height).data, width, shade);
    }
  } catch {
    /* a missing tile simply has no buildings */
  }
  self.postMessage({ id, footprints } satisfies FootprintReply);
};
