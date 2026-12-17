import { describe, expect, it } from 'vitest';
import { boxAround, hullOutline, isDeckOnly, liftOf, shipOf } from './at-sea';
import type { Vec2 } from './geometry';
import { footingOf } from './survey-sites';
import type { SurveyedLand } from './surveyed-land';

/** Water everywhere east of x = 0, at one map unit to the metre. */
const land = { scale: 1, shoreAt: (x: number) => -x } as unknown as SurveyedLand;
const box = (x: number, y: number, length: number, width: number) =>
  footingOf([[x - length / 2, y - width / 2], [x + length / 2, y - width / 2], [x + length / 2, y + width / 2], [x - length / 2, y + width / 2]]); // prettier-ignore

describe('what stands in the sea', () => {
  it('measures a shape that lies at an angle', () => {
    const turn = 0.7;
    const turned = ([u, v]: Vec2): Vec2 => [u * Math.cos(turn) - v * Math.sin(turn), u * Math.sin(turn) + v * Math.cos(turn)]; // prettier-ignore
    const { length, width } = boxAround(([[-50, -10], [50, -10], [50, 10], [-50, 10]] as Vec2[]).map(turned)); // prettier-ignore
    expect(length).toBeCloseTo(100, -1);
    expect(width).toBeCloseTo(20, -1);
  });

  it('knows a ship by its shape and the water around it, and where its bow is', () => {
    const hull = { x: 400, y: 0, length: 150, width: 26, turn: Math.PI };
    const found = shipOf(land, [footingOf(hullOutline(hull))])!;
    expect(found.length).toBeCloseTo(150, -1);
    expect(Math.cos(found.turn)).toBeLessThan(-0.95);
    expect(shipOf(land, [box(-400, 0, 150, 26)]), 'a warehouse on land').toBeNull();
    expect(shipOf(land, [box(400, 0, 90, 60)]), 'a wide building').toBeNull();
  });

  it('puts houses in the water on posts, and tells them from old bridges', () => {
    expect(liftOf(land, box(300, 0, 20, 16))).toBeGreaterThan(3);
    expect(liftOf(land, box(-300, 0, 20, 16))).toBe(0);
    expect(isDeckOnly(land, [box(300, 0, 20, 16)])).toBe(false);
    expect(isDeckOnly(land, [box(300, 0, 60, 9), box(360, 0, 60, 9)])).toBe(true);
    expect(isDeckOnly(land, [box(-300, 0, 120, 9)]), 'a long shed on land').toBe(false);
  });
});
