import { expect, it } from 'vitest';
import { estimateHeights } from './survey-heights';
import { footingOf, type SurveyedBuilding } from './survey-sites';

type Extra = Partial<Pick<SurveyedBuilding, 'isLarge' | 'roof' | 'isOnTop' | 'isJoined'>>;
const block = (x: number, y: number, size = 2, extra: Extra = {}): SurveyedBuilding => ({
  ...footingOf([[x, y], [x + size, y], [x + size, y + size], [x, y + size]]), // prettier-ignore
  isLarge: true, roof: 'flat', ridge: 0, isOnTop: false, isJoined: false, ...extra,
}); // prettier-ignore

it('uses a known roof, lets it lift large neighbours, and keeps houses low', () => {
  const buildings = [block(0, 0), block(5, 0), block(5, 5, 0.8, { isLarge: false }), block(500, 500)];
  const [known, beside, house, remote] = estimateHeights(buildings, { roofs: [[1, 1, 180]], helipads: [] }, [], 0.0725); // prettier-ignore
  expect(known.height).toBe(180);
  expect(beside.height).toBeGreaterThan(40);
  expect(house.height).toBeLessThan(20);
  expect(remote.height).toBeLessThan(20);
});

it('is not misled by a water tower: the town around it stays low', () => {
  const buildings = [block(0, 0, 0.8), block(3, 0), block(0, 4)];
  const [tower, ...town] = estimateHeights(buildings, { roofs: [[0.4, 0.4, 69]], helipads: [] }, [], 0.0725);
  expect(tower.height).toBe(69);
  for (const { height } of town) expect(height).toBeLessThan(25);
});

it('makes a building with a helipad tall', () => {
  const [pad] = estimateHeights([block(0, 0)], { roofs: [], helipads: [[1, 1]] }, [], 0.0725);
  expect(pad.height).toBeGreaterThan(23);
  expect(pad.hasHelipad).toBe(true);
});

it('stands a box on the roof below it, and steps wings down from the main block', () => {
  const buildings = [block(0, 0, 4), block(4, 0, 2, { isJoined: true }), block(1, 1, 0.6, { isJoined: true, isOnTop: true })]; // prettier-ignore
  const [main, wing, top] = estimateHeights(buildings, { roofs: [[3, 3, 60]], helipads: [] }, [], 0.0725);
  expect(main).toMatchObject({ from: 0, height: 60 });
  expect(wing.height).toBeLessThan(60);
  expect(top.from).toBe(60);
  expect(top.height).toBeGreaterThan(62);
});

it('keeps the walls of a house with a pitched roof low', () => {
  const [house] = estimateHeights([block(0, 0, 0.9, { roof: 'gable' })], { roofs: [], helipads: [] }, [], 0.0725); // prettier-ignore
  expect(house.height).toBeLessThan(6.7);
});

it('keeps an arena low, even between skyscrapers', () => {
  const [arena] = estimateHeights([block(0, 0, 9)], { roofs: [[12, 4, 200], [-3, 4, 190]], helipads: [] }, [], 0.0725); // prettier-ignore
  expect(arena.height).toBeLessThanOrEqual(30);
});
