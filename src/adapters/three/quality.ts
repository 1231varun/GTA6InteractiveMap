/** How much detail to draw. Phones get a lighter version of the same scene. */
export interface Quality {
  high: boolean;
  terrainStep: number;
  fieldDetail: number;
  waveLayers: number;
  trees: number;
  cars: number;
  /** Most screen pixels to fill for each unit of layout, and the share of that to start with while moving. */
  sharpness: number;
  movingShare: number;
  /** Distance at which instanced objects switch to simple shapes. */
  detailRange: number;
  treeRange: number;
  /** Width of the picture real shadows come from. */
  shadows: number;
  /** How many sharp pictures of the ground are kept, across and down. */
  groundTiles: number;
  /** Where haze begins and ends, beyond what grows with the distance of the camera. */
  haze: [from: number, to: number];
}

export const HIGH: Quality = {
  high: true, terrainStep: 2.6, fieldDetail: 2048, waveLayers: 5, trees: 130000, cars: 520, sharpness: 2, movingShare: 1, detailRange: 210, treeRange: 620, shadows: 2048, groundTiles: 8, haze: [90, 700],
}; // prettier-ignore
export const LIGHT: Quality = {
  high: false, terrainStep: 5.5, fieldDetail: 1152, waveLayers: 3, trees: 30000, cars: 160, sharpness: 2.5, movingShare: 0.8, detailRange: 60, treeRange: 380, shadows: 1280, groundTiles: 6, haze: [60, 340],
}; // prettier-ignore

export const detectQuality = () => (matchMedia('(pointer: coarse)').matches ? LIGHT : HIGH);
