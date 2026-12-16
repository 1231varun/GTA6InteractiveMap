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
    shallow: '#7fcfc6', mid: '#3f7396', deep: '#2a3059', sand: '#ffd3ad', grass: '#8d9a5c', forest: '#43654f', wet: '#62795c',
    farm: '#c4a468', city: '#bda2a4', road: '#ffeadb', hw: '#ffa9a0', asph: '#665d6b', rock: '#a0837f', fog: '#f7a7a6', sky: '#7767b3', sun: '#ffc3a0', amb: '#8a82b0',
    dir: [-0.78, 0.5, 0.36], night: 0.34,
  },
  night: {
    shallow: '#2b6d86', mid: '#1b3a66', deep: '#0f1638', sand: '#877a7c', grass: '#33453f', forest: '#203538', wet: '#2a3e3c',
    farm: '#4b4842', city: '#383650', road: '#f0c0a6', hw: '#ff9fbe', asph: '#2d2b3c', rock: '#504a5c', fog: '#2a1f4a', sky: '#110e28', sun: '#7a7cba', amb: '#565a86',
    dir: [0.35, 0.8, -0.45], night: 1,
  },
}; // prettier-ignore

const STREETS_LIGHT: Palette = {
  shallow: '#cfe0f7', mid: '#b9d0f0', deep: '#aac3ea', sand: '#fbe8dc', grass: '#f4f0f8', forest: '#d2e6cb', wet: '#dfecdc',
  farm: '#f0eede', city: '#e8e1ec', road: '#ffffff', hw: '#ffa6bd', asph: '#d6cddc', rock: '#c5bacd', fog: '#ece9f6', sky: '#cfe4ea', sun: '#fff8ea', amb: '#b9c0c8',
  dir: [0.45, 0.9, 0.35], night: 0,
}; // prettier-ignore
const STREETS_DARK: Palette = {
  shallow: '#283a6a', mid: '#20305c', deep: '#1a2750', sand: '#4d4150', grass: '#272440', forest: '#283f45', wet: '#27363f',
  farm: '#312d48', city: '#353057', road: '#665f96', hw: '#e07a9d', asph: '#1c1930', rock: '#221f3a', fog: '#17142c', sky: '#14112a', sun: '#aab4da', amb: '#59608a',
  dir: [0.35, 0.8, -0.45], night: 0,
}; // prettier-ignore
const PALETTES: Record<MapStyle, Record<TimeOfDay, Palette>> = {
  scenic: SCENIC,
  streets: { day: STREETS_LIGHT, dusk: STREETS_LIGHT, night: STREETS_DARK },
};

/** Surround behind flat images and tiles. */
export const BACKDROP = '#0e0d1d';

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
