import { Color, Vector3 } from 'three';
import type { MapStyle, TimeOfDay } from '../../application/ports';

export const COLOR_KEYS = [
  'shallow', 'mid', 'deep', 'sand', 'grass', 'forest', 'wet', 'farm', 'city', 'road', 'hw', 'asph', 'rock', 'fog', 'sky', 'sun', 'amb',
] as const; // prettier-ignore
export type ColorKey = (typeof COLOR_KEYS)[number];

interface Palette extends Record<ColorKey, string> {
  /** Direction to the sun or moon. */
  dir: [number, number, number];
  /** 0 in daylight, 1 at night. */
  night: number;
}

const SCENIC: Record<TimeOfDay, Palette> = {
  day: {
    shallow: '#8ce0cc', mid: '#2f9db0', deep: '#0d4f70', sand: '#f5e2b6', grass: '#8fb565', forest: '#467a4c', wet: '#6c9a64',
    farm: '#c8c26e', city: '#cfc7b8', road: '#fff8ea', hw: '#ffc766', asph: '#6f7378', rock: '#ae9f8b', fog: '#d8ecee', sky: '#5aa4d8', sun: '#e6d9bb', amb: '#7d92a3',
    dir: [0.5, 0.95, 0.35], night: 0,
  },
  dusk: {
    shallow: '#79c9b2', mid: '#2b7f8f', deep: '#113d5a', sand: '#f8d2a2', grass: '#8f9c58', forest: '#42684a', wet: '#647f55',
    farm: '#c0a35a', city: '#b8a191', road: '#ffeccb', hw: '#ffb45a', asph: '#675f62', rock: '#9c8371', fog: '#f7b98f', sky: '#5f7fae', sun: '#ffcb95', amb: '#8087a4',
    dir: [-0.78, 0.5, 0.36], night: 0.34,
  },
  night: {
    shallow: '#1f6a72', mid: '#0f3d52', deep: '#071c30', sand: '#6f6c70', grass: '#2f463c', forest: '#1d3632', wet: '#273f36',
    farm: '#474b3a', city: '#343846', road: '#e8c088', hw: '#ffc069', asph: '#2b2d38', rock: '#4c4d55', fog: '#131f3a', sky: '#0a1228', sun: '#6283ad', amb: '#4e607d',
    dir: [0.35, 0.8, -0.45], night: 1,
  },
}; // prettier-ignore

const STREETS_LIGHT: Palette = {
  shallow: '#bfe6e3', mid: '#a3d8dc', deep: '#94cdd6', sand: '#f7ebcb', grass: '#f1eee2', forest: '#cfe5bd', wet: '#dcead0',
  farm: '#eef0d6', city: '#e9e4da', road: '#ffffff', hw: '#ffc27a', asph: '#d9d3c6', rock: '#c9c0ae', fog: '#e8f0ee', sky: '#cfe4ea', sun: '#fff8ea', amb: '#b9c0c8',
  dir: [0.45, 0.9, 0.35], night: 0,
}; // prettier-ignore
const STREETS_DARK: Palette = {
  shallow: '#1c4150', mid: '#173746', deep: '#142f3e', sand: '#4a4538', grass: '#262a3d', forest: '#26403a', wet: '#24373a',
  farm: '#2f3440', city: '#313650', road: '#59608a', hw: '#d08a45', asph: '#1d2033', rock: '#20243a', fog: '#171a30', sky: '#141730', sun: '#aab4da', amb: '#59608a',
  dir: [0.35, 0.8, -0.45], night: 0,
}; // prettier-ignore
const PALETTES: Record<MapStyle, Record<TimeOfDay, Palette>> = {
  scenic: SCENIC,
  streets: { day: STREETS_LIGHT, dusk: STREETS_LIGHT, night: STREETS_DARK },
};

/** Surround behind flat images and tiles. */
export const BACKDROP = '#11142b';

/** The shaders work directly in display colours. */
export const displayColor = (hex: string) => new Color(hex).convertLinearToSRGB();

export interface Light {
  colors: Record<ColorKey, Color>;
  direction: Vector3;
  night: number;
}

export function lightFor(style: MapStyle, time: TimeOfDay): Light {
  const palette = PALETTES[style][time];
  return {
    colors: Object.fromEntries(COLOR_KEYS.map((k) => [k, displayColor(palette[k])])) as Record<
      ColorKey,
      Color
    >,
    direction: new Vector3(...palette.dir).normalize(),
    night: palette.night,
  };
}
