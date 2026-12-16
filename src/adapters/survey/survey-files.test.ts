import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { inflateSync } from 'node:zlib';
import { SurveyFiles, readSurvey } from './survey-files';

const root = new URL('../../../public/', import.meta.url);
/** Files that fail, and how many times. */
let failures: Map<string, number>;
beforeEach(() => {
  failures = new Map();
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('location', { protocol: 'https:' });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', async (path: string) => {
    const left = failures.get(path) ?? 0;
    if (left) {
      failures.set(path, left - 1);
      throw new TypeError('The connection dropped');
    }
    if (!existsSync(new URL(path, root))) return new Response('', { status: 404 });
    const data = readFileSync(new URL(path, root));
    return new Response(data, { headers: { 'Content-Length': `${data.length}` } });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('reads the published land and says how far along it is', async () => {
  const shares: number[] = [];
  const packed = await new SurveyFiles('survey').overview((share) => shares.push(share));
  const survey = readSurvey(packed!.info, packed!.files.map((f) => Uint8Array.from(inflateSync(new Uint8Array(f))))); // prettier-ignore
  expect(survey.buildings.length).toBeGreaterThan(10_000);
  expect(survey.lines.length).toBeGreaterThan(1000);
  expect(shares).toEqual([...shares].sort((a, b) => a - b));
  expect(shares.at(-1)).toBe(1);
  const { name, tiles } = survey.info.levels[0];
  expect(await new SurveyFiles('survey').tile(name, tiles[0])).not.toBeNull();
  expect(await new SurveyFiles('survey').tile(name, '-1,-1')).toBeNull();
});

it('tries again when the connection drops, and only once', async () => {
  const load = async (times: number) => {
    failures.set('survey/base.bin', times);
    const survey = new SurveyFiles('survey').overview();
    await vi.advanceTimersByTimeAsync(5000);
    return survey;
  };
  expect(await load(1)).not.toBeNull();
  expect(await load(2)).toBeNull();
  vi.stubGlobal('navigator', { onLine: false });
  expect(await load(1)).toBeNull();
});
