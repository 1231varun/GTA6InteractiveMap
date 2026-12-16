import type { SurveySource } from '../../application/ports';
import { COVER_LAYERS, SURFACE_LAYERS, TILE, readBuildings, readLines, unpackLayers, type SurveyInfo } from '../../domain/survey-format'; // prettier-ignore
import type { Survey } from '../../domain/surveyed-land';

/** Reads the files written by tools/survey/build-survey.ts. */
export class SurveyFiles implements SurveySource {
  constructor(private readonly folder: string) {}

  async load(): Promise<Survey | null> {
    try {
      const info = (await (await fetch(`${this.folder}/survey.json`)).json()) as SurveyInfo;
      const [base, cover, relief, lines, buildings] = await Promise.all(
        ['base', 'cover', 'relief', 'lines', 'buildings'].map((name) => this.read(name)),
      );
      return {
        info,
        base: unpackLayers(base, SURFACE_LAYERS, info.base.width),
        cover: unpackLayers(cover, COVER_LAYERS, info.cover.width),
        relief: new Uint16Array(relief.buffer),
        lines: readLines(lines, info.corner),
        buildings: readBuildings(buildings, info.corner),
      };
    } catch (error) {
      console.warn("The measured land couldn't be read, so the drawn one is used instead.", error);
      return null;
    }
  }
  async tile(level: string, key: string) {
    try {
      return unpackLayers(await this.read(`${level}/${key}`), SURFACE_LAYERS, TILE);
    } catch {
      return null;
    }
  }
  private async read(name: string) {
    const response = await fetch(`${this.folder}/${name}.bin`);
    if (!response.ok || !response.body) throw new Error(`${name} is missing`);
    const open = response.body.pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(open).arrayBuffer());
  }
}
