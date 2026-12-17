import { COVER_LAYERS, SURFACE_LAYERS, readBuildings, readLines, unpackLayers, type SurveyInfo } from '../../domain/survey-format'; // prettier-ignore
import { dryRoads } from '../../domain/dry-roads';
import type { Survey } from '../../domain/surveyed-land';

/** What the whole state needs before anything can be drawn. The rest follows the camera. */
export const OVERVIEW = ['base', 'cover', 'relief', 'lines', 'buildings'] as const;
const TRY_AGAIN_AFTER = 1500;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Puts the overview together from its unpacked files. */
export function readSurvey(info: SurveyInfo, files: readonly Uint8Array[]): Survey {
  const [packed, cover, relief, lines, buildings] = files;
  const base = unpackLayers(packed, SURFACE_LAYERS, info.base.width);
  dryRoads(base, info.base.width, info.base.cell);
  return {
    info,
    base,
    cover: unpackLayers(cover, COVER_LAYERS, info.cover.width),
    relief: new Uint16Array(relief.buffer),
    lines: readLines(lines, info.corner),
    buildings: readBuildings(buildings, info.corner),
  };
}

/** The overview as it's stored: what's in it, and the packed files in the order above. */
export interface PackedSurvey {
  info: SurveyInfo;
  files: ArrayBuffer[];
}

/** Fetches the files written by tools/survey/build-survey.ts. Unpacking them is the worker's job. */
export class SurveyFiles {
  constructor(private readonly folder: string) {}

  /** Null when the land can't be fetched, as in the single-file copy. Reports how much has arrived, from 0 to 1. */
  async overview(onProgress?: (share: number) => void): Promise<PackedSurvey | null> {
    try {
      return await this.fetchAll(onProgress);
    } catch (error) {
      // A phone's connection often drops for a moment. Without one at all, waiting is no use.
      if (location.protocol !== 'file:' && navigator.onLine) {
        await pause(TRY_AGAIN_AFTER);
        try {
          return await this.fetchAll(onProgress);
        } catch {
          /* give up below */
        }
      }
      console.warn("The measured land couldn't be read, so the drawn one is used instead.", error);
      return null;
    }
  }
  /** One sharper picture of the ground, or null if it can't be had. */
  async tile(level: string, key: string): Promise<ArrayBuffer | null> {
    try {
      return await (await this.ask(`${level}/${key}.bin`)).arrayBuffer();
    } catch {
      return null;
    }
  }

  private async fetchAll(onProgress?: (share: number) => void): Promise<PackedSurvey> {
    const [info, ...files] = await Promise.all(
      ['survey.json', ...OVERVIEW.map((name) => `${name}.bin`)].map((name) => this.ask(name)),
    );
    const total = files.reduce((sum, { headers }) => sum + Number(headers.get('Content-Length')), 0);
    let arrived = 0;
    const counted = (body: ReadableStream<Uint8Array<ArrayBuffer>>) =>
      body.pipeThrough(
        new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
          transform(chunk, out) {
            arrived += chunk.length;
            if (total) onProgress?.(Math.min(1, arrived / total));
            out.enqueue(chunk);
          },
        }),
      );
    const packed = await Promise.all(files.map(({ body }) => new Response(counted(body!)).arrayBuffer()));
    return { info: (await info.json()) as SurveyInfo, files: packed };
  }
  private async ask(name: string) {
    const response = await fetch(`${this.folder}/${name}`);
    if (!response.ok || !response.body) throw new Error(`${name} is missing`);
    return response;
  }
}
