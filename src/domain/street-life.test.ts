import { describe, expect, it } from 'vitest';
import { planStreetLife } from './street-life';
import { seasideTown } from './street-life.fixture';

describe('street life', () => {
  const { land, frame } = seasideTown();
  const { lamps, parked, moored, umbrellas, planes } = planStreetLife(land);
  const game = (f: { x: number; y: number }) => frame.toGame([f.x, f.y]);

  it('lights the road from beside it', () => {
    expect(lamps.length).toBeGreaterThan(12);
    for (const lamp of lamps) expect(Math.abs(game(lamp)[1] - 400)).toBeGreaterThan(3.9);
  });

  it('parks cars by the kerb and along the edges of the car park, not in the middle of the road', () => {
    const inLot = parked.filter((f) => game(f)[1] < 310);
    expect(inLot.length).toBeGreaterThan(10);
    for (const car of parked) expect(Math.abs(game(car)[1] - 400)).toBeGreaterThan(2);
  });

  it('ties boats up by the pier and opens umbrellas on the sand', () => {
    expect(moored.length).toBeGreaterThan(3);
    for (const boat of moored) expect(game(boat)[0]).toBeGreaterThan(904);
    expect(umbrellas.length).toBeGreaterThan(10);
    for (const u of umbrellas) {
      expect(game(u)[0]).toBeGreaterThan(838);
      expect(game(u)[0]).toBeLessThan(895);
    }
    expect(planes).toEqual([]);
  });
});
