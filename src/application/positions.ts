import type { MapFrame } from '../domain/frames';
import type { Vec2 } from '../domain/geometry';
import type { Projection } from '../domain/projection';

const round = (v: number) => Math.round(v * 100) / 100;

/** Turns a spot on the current map into a form that works on every map. */
export function fitsFrame(frame: MapFrame | null, drawn: Projection, at: Vec2): number[] {
  if (!frame) return at.map(round);
  const game = frame.toGame(at);
  return [...drawn.toMap(game), ...game].map(round);
}
