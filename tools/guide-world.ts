import { buildMeasuredGuide } from '../src/measured-guide';

/** The same pins and places as the app, for the guide pages, so both always agree. */
export function buildGuideWorld() {
  const { pins, places } = buildMeasuredGuide();
  return { pins, places };
}
