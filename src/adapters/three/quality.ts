/** How much detail to draw. Phones get a lighter version of the same scene. */
export interface Quality {
  high: boolean;
  terrainStep: number;
  fieldDetail: number;
  waveLayers: number;
  trees: number;
  cars: number;
  sharpness: number;
  /** Distance at which instanced objects switch to simple shapes. */
  detailRange: number;
  treeRange: number;
}

export const HIGH: Quality = {
  high: true, terrainStep: 2.6, fieldDetail: 2048, waveLayers: 5, trees: 130000, cars: 520, sharpness: 2, detailRange: 210, treeRange: 620,
}; // prettier-ignore
export const LIGHT: Quality = {
  high: false, terrainStep: 5.5, fieldDetail: 1152, waveLayers: 3, trees: 30000, cars: 160, sharpness: 1.7, detailRange: 60, treeRange: 380,
}; // prettier-ignore

export const detectQuality = () => (matchMedia('(pointer: coarse)').matches ? LIGHT : HIGH);
