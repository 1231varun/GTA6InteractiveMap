import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { OVERVIEW, readSurvey } from '../src/adapters/survey/survey-files';
import type { SurveyInfo } from '../src/domain/survey-format';
import { buildSurveyedWorld } from '../src/surveyed-world';

const read = (name: string) => readFileSync(new URL(`../public/survey/${name}`, import.meta.url));

/** The same pins and places as the app, for the guide pages, so both always agree. */
export function buildGuideWorld() {
  const files = OVERVIEW.map((name) => Uint8Array.from(inflateSync(read(`${name}.bin`))));
  const info = JSON.parse(read('survey.json').toString()) as SurveyInfo;
  const { pins, places } = buildSurveyedWorld(readSurvey(info, files));
  return { pins, places };
}
