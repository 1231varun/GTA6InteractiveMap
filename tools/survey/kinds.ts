/** What a spot on the map is, read from its colour. */
export const KIND = {
  unknown: 0,
  water: 1,
  grass: 2,
  park: 3,
  forest: 4,
  marsh: 5,
  sand: 6,
  paved: 7,
  path: 8,
  road: 9,
  highway: 10,
  low: 11,
  tall: 12,
  rail: 13,
  /** Runways and race tracks. */
  track: 14,
} as const;
export type Kind = (typeof KIND)[keyof typeof KIND];

/** How light each kind of ground is drawn where it's level: red, green and blue added up. */
export const LEVEL_LIGHT: Partial<Record<Kind, number>> = {
  [KIND.grass]: 400,
  [KIND.park]: 327,
  [KIND.forest]: 355,
  [KIND.marsh]: 388,
  [KIND.sand]: 526,
  [KIND.paved]: 502,
  [KIND.road]: 640,
};

/** Larger buildings are a deeper blue, however the light falls on their roofs. */
export const isLargeShade = (blue: number, light: number) => blue / light > 0.33;

/** Each kind of ground has its own flat colour, give or take some hill shading. */
export function kindOf(r: number, g: number, b: number): Kind {
  const light = (r + g + b) / 3;
  if (g - r >= 48 && b >= g) return KIND.water;
  if (r - b >= 24) return light >= 202 ? KIND.highway : light > 150 ? KIND.sand : KIND.unknown;
  if (g - b >= 8 && g - r >= 14) {
    const yellow = g - b;
    if (yellow >= 33) return KIND.marsh;
    if (g - r >= 47) return KIND.park;
    return yellow >= 21 ? KIND.forest : KIND.grass;
  }
  const blue = b - r;
  if (blue < 14 && light >= 200) return blue < 5 ? KIND.track : KIND.road;
  if (blue < 12 && light >= 183) return KIND.path;
  if (blue >= 9 && blue <= 22 && light >= 152 && light < 183) return KIND.paved;
  if (blue >= 22 && g - r >= 5 && g - r < 36 && light < 206)
    return isLargeShade(blue, light) ? KIND.tall : KIND.low;
  return KIND.unknown;
}

/** The thin pair of lines a railway is drawn with. Sunlit roofs share the colour, but never the length. */
export const isRailColour = (r: number, g: number, b: number) =>
  Math.abs(r - 146) <= 9 && Math.abs(g - 167) <= 8 && Math.abs(b - 191) <= 8;
