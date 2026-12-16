import { beforeAll, describe, expect, it } from 'vitest';
import { buildWorldWithInteriors } from '../guide-data';
import { planCountryside, type RuralFeature } from './countryside';

let world: ReturnType<typeof buildWorldWithInteriors>;
let features: RuralFeature[];
beforeAll(() => {
  world = buildWorldWithInteriors(1024);
  features = planCountryside(world.land, world.sites);
});

describe('countryside', () => {
  it('fills the whole mainland, not just the edges of towns', () => {
    expect(features.length).toBeGreaterThan(1200);
    const { land } = world;
    let [rural, empty] = [0, 0];
    for (let x = 220; x < 740; x += 40)
      for (let y = 20; y < 900; y += 40) {
        if (land.shoreAt(x, y) < 15 || land.urbanAt(x, y) > 0 || land.heightAt(x, y) > 25) continue;
        rural++;
        if (!features.some((f) => Math.hypot(f.x - x, f.y - y) < 45)) empty++;
      }
    expect(rural).toBeGreaterThan(80);
    expect(empty / rural).toBeLessThan(0.06);
  });

  it('keeps buildings out of the water, off the roads and clear of enterable places', () => {
    const { land, sites } = world;
    for (const { kind, x, y } of features) {
      if (kind === 'boat') expect(land.shoreAt(x, y)).toBeLessThan(0);
      if (kind === 'boat' || kind === 'jetty' || kind === 'pole') continue;
      expect(land.shoreAt(x, y)).toBeGreaterThan(1);
      expect(land.roadAt(x, y)).toBeGreaterThan(0);
      expect(land.isWet(x, y)).toBe(false);
      expect(sites.every((s) => Math.hypot(s.x - x, s.y - y) > 1.6)).toBe(true);
    }
  });

  it('lets streams rise in the hills but never cross a ridge', () => {
    const { land } = world;
    for (let x = 200; x < 740; x += 6)
      for (let y = 0; y < 300; y += 6) if (land.heightAt(x, y) > 20) expect(land.flowAt(x, y)).toBe(0);
  });

  it('puts farms in fields and stilt houses in the swamp', () => {
    const { land } = world;
    const share = (kind: string, test: (f: RuralFeature) => boolean) => {
      const all = features.filter((f) => f.kind === kind);
      expect(all.length).toBeGreaterThan(8);
      return all.filter(test).length / all.length;
    };
    expect(share('barn', (f) => land.isFarmed(f.x, f.y))).toBeGreaterThan(0.75);
    expect(share('stilts', (f) => land.coverAt(f.x, f.y).wetland > 0.35)).toBeGreaterThan(0.9);
  });
});
