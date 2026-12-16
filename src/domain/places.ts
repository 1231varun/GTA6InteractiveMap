import type { Vec2 } from './geometry';

/** 1 region, 2 town or major island, 3 district or small island. */
export type Tier = 1 | 2 | 3;

export interface Place {
  name: string;
  x: number;
  y: number;
  tier: Tier;
  info: string;
  /** The same spot in game coordinates, used to fit imported positions. */
  g?: Vec2;
  /** Where the name belongs on a map drawn to scale, for areas with no exact spot. */
  label?: Vec2;
  /** Radius of the built-up area. */
  u?: number;
  /** How tall its buildings get. */
  h?: number;
  /** The label names water. */
  water?: boolean;
  /** Guides disagree on, or don't give, the position. */
  loose?: boolean;
}

export type Places = Readonly<Record<string, Place>>;

export interface Region {
  name: string;
  places: ReadonlySet<string>;
}
