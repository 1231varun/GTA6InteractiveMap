import { describe, expect, it } from 'vitest';
import { PARTY_ROOM, isInTheWay, planCrowds } from './crowds';
import { planStreetLife } from './street-life';
import { seasideTown } from './street-life.fixture';

describe('crowds', () => {
  const { land, frame } = seasideTown();
  const { umbrellas } = planStreetLife(land);
  const plan = planCrowds(land, umbrellas, [frame.toMap([400, 560])]);
  const { people, parties, huts } = plan;
  const doing = (act: string) => people.filter((p) => p.act === act);
  const game = (f: { x: number; y: number }) => frame.toGame([f.x, f.y]);

  it('keeps walkers on the pavement for the whole of their walk', () => {
    expect(doing('walk').length).toBeGreaterThan(20);
    for (const { x, y, turn, reach = 0 } of doing('walk'))
      for (const t of [-reach, 0, reach])
        expect(land.roadAt(x + Math.cos(turn) * t, y - Math.sin(turn) * t)).toBeGreaterThan(0);
  });

  it('puts swimmers in the sea, and sunbathers and strollers on the sand', () => {
    for (const person of doing('swim')) expect(game(person)[0]).toBeGreaterThan(900);
    expect(doing('sunbathe').length).toBeGreaterThan(umbrellas.length / 2);
    for (const person of [...doing('sunbathe'), ...doing('stroll')])
      expect(game(person)[0]).toBeLessThan(900);
  });

  it('throws a party outside the club and on the beach, with room to dance', () => {
    expect(parties.map((p) => p.kind).sort()).toEqual(expect.arrayContaining(['beach', 'club']));
    for (const party of parties) {
      const dancers = doing('dance').filter(
        (p) => Math.hypot(p.x - party.x, p.y - party.y) <= PARTY_ROOM + 0.1,
      );
      expect(dancers.length).toBeGreaterThan(20);
      expect(land.roadAt(party.x, party.y)).toBeGreaterThan(0.3);
      expect(isInTheWay(plan, party)).toBe(true);
    }
  });

  it('gives lifeguards a view of the sea, and plans the same crowd every time', () => {
    expect(huts.length).toBeGreaterThan(0);
    for (const hut of huts) expect(Math.cos(hut.turn)).toBeGreaterThan(0.9);
    expect(planCrowds(land, umbrellas, [frame.toMap([400, 560])])).toEqual(plan);
  });
});
