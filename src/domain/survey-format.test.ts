import { expect, it } from 'vitest';
import { packLayers, readBuildings, readLines, unpackLayers, writeBuildings, writeLines, type SurveyBuilding, type SurveyLine } from './survey-format'; // prettier-ignore

it('stores layers of cells and gives back exactly the same', () => {
  const data = Uint8Array.from({ length: 12 * 7 * 3 }, (_, i) => (i * 37 + (i >> 3) * 11) % 256);
  expect(unpackLayers(packLayers(data, 3, 12), 3, 12)).toEqual(data);
});

it('stores roads and buildings to within a footstep', () => {
  const corner = [-11264, 10240] as const;
  const road: SurveyLine = { kind: 'main', width: 12.3, points: [[-300.5, 41], [2200, -7000.5]], halves: [6, 6.3], gaps: [0, 1.5] }; // prettier-ignore
  const [back, rail] = readLines(writeLines([road, { ...road, kind: 'rail' }], corner), corner);
  expect([back.kind, back.width, rail.kind]).toEqual(['main', 12.3, 'rail']);
  back.points.forEach((p, i) => {
    expect(Math.abs(p[0] - road.points[i][0])).toBeLessThan(0.03);
    expect(Math.abs(p[1] - road.points[i][1])).toBeLessThan(0.03);
  });
  expect(back.halves[1]).toBeCloseTo(6.3);
  expect(back.gaps).toEqual([0, 1.5]);
  const building: SurveyBuilding = { isLarge: true, roof: 'hip', ridge: (137 * Math.PI) / 180, isOnTop: true, isJoined: true, outline: [[0, 0], [10.5, 0], [10.5, -21]] }; // prettier-ignore
  const [first, second] = readBuildings(writeBuildings([building, { ...building, roof: 'flat', ridge: 0, isOnTop: false, isJoined: false, isLarge: false }], corner), corner); // prettier-ignore
  expect(first).toMatchObject({ isLarge: true, roof: 'hip', isOnTop: true, isJoined: true });
  expect(first.ridge).toBeCloseTo(building.ridge, 5);
  expect(second).toMatchObject({ isLarge: false, roof: 'flat', ridge: 0, isOnTop: false, isJoined: false });
});
