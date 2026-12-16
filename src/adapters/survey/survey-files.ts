import type { SurveySource } from '../../application/ports';
import { COVER_LAYERS, SURFACE_LAYERS, TILE, readBuildings, readLines, unpackLayers, type SurveyInfo } from '../../domain/survey-format'; // prettier-ignore
import type { Survey } from '../../domain/surveyed-land';

/** What the whole state needs before anything can be drawn. The rest follows the camera. */
export const OVERVIEW = ['base', 'cover', 'relief', 'lines', 'buildings'] as const;
const TRY_AGAIN_AFTER = 1500;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Puts the overview together from its unpacked files. Shared by the app and the tool that writes the guide pages. */
export function readSurvey(info: SurveyInfo, files: readonly Uint8Array[]): Survey {
  const [base, cover, relief, lines, buildings] = files;
  return {
    info,
    base: unpackLayers(base, SURFACE_LAYERS, info.base.width),
    cover: unpackLayers(cover, COVER_LAYERS, info.cover.width),
    relief: new Uint16Array(relief.buffer),
    lines: readLines(lines, info.corner),
    buildings: readBuildings(buildings, info.corner),
  };
}

/** Reads the files written by tools/survey/build-survey.ts. */
export class SurveyFiles implements SurveySource {
  constructor(private readonly folder: string) {}

  async load(onProgress?: (share: number) => void): Promise<Survey | null> {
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
  async tile(level: string, key: string) {
    try {
      const file = await this.ask(`${level}/${key}.bin`);
      return unpackLayers(await this.unpack(file.body!), SURFACE_LAYERS, TILE);
    } catch {
      return null;
    }
  }

  private async fetchAll(onProgress?: (share: number) => void) {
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
    const unpacked = await Promise.all(files.map(({ body }) => this.unpack(counted(body!))));
    return readSurvey((await info.json()) as SurveyInfo, unpacked);
  }
  private async ask(name: string) {
    const response = await fetch(`${this.folder}/${name}`);
    if (!response.ok || !response.body) throw new Error(`${name} is missing`);
    return response;
  }
  private async unpack(body: ReadableStream<Uint8Array<ArrayBuffer>>) {
    const open = body.pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(open).arrayBuffer());
  }
}
