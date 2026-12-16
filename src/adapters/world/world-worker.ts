import { SURFACE_LAYERS, TILE, unpackLayers, type SurveyInfo } from '../../domain/survey-format';
import { buffersOf } from '../../domain/tiles';
import { readSurvey } from '../survey/survey-files';
import { prepareWorld, split, type Halves, type Wishes, type WorldPart } from './prepare';

/* Runs beside the page. It unpacks the survey, plans the world, and later unpacks close-up pictures of the ground. */

export type Order =
  | { do: 'prepare'; info: SurveyInfo; files: ArrayBuffer[]; wishes: Wishes }
  | { do: 'tile'; id: number; file: ArrayBuffer };
export type Reply =
  | WorldPart
  | { part: 'done'; seconds: number }
  | { part: 'failed'; message: string }
  | { part: 'tile'; id: number; halves: Halves | null };

const inflate = async (file: ArrayBuffer) =>
  new Uint8Array(await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); // prettier-ignore
const send = (reply: Reply) => postMessage(reply, { transfer: [...buffersOf(reply)] });

onmessage = async ({ data }: MessageEvent<Order>) => {
  if (data.do === 'tile') {
    const halves = await inflate(data.file).then((file) => split(unpackLayers(file, SURFACE_LAYERS, TILE), SURFACE_LAYERS), () => null); // prettier-ignore
    send({ part: 'tile', id: data.id, halves });
    return;
  }
  const started = performance.now();
  try {
    const survey = readSurvey(data.info, await Promise.all(data.files.map(inflate)));
    for (const part of prepareWorld(survey, data.wishes)) send(part);
    send({ part: 'done', seconds: (performance.now() - started) / 1000 });
  } catch (error) {
    send({ part: 'failed', message: String((error as Error).stack ?? error) });
  }
};
