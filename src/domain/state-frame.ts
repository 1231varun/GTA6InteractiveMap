import { scaledFrame } from './frames';
import type { Vec2 } from './geometry';

/** The middle of the state, in game metres and on our map, and the scale that fits it in view. */
const STATE_CENTRE: Vec2 = [-3800, 500];
const SCENE_CENTRE: Vec2 = [500, 545];
/** Map units per game metre. */
export const STATE_SCALE = 0.0725;

/** Turns game coordinates into map units, true to scale. */
export const stateFrame = scaledFrame(STATE_CENTRE, SCENE_CENTRE, STATE_SCALE);
