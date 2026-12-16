import {
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  RGBAFormat,
  Vector2,
  Vector3,
  type IUniform,
  type Texture,
} from 'three';
import { BOUNDS, BOUNDS_HEIGHT, BOUNDS_WIDTH, STREAM_REACH, type Landform } from '../../domain/landform';
import { COLOR_KEYS, type Light } from './palette';
import type { Quality } from './quality';

const smooth = (texture: DataTexture) => {
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

/** Packs the landform into textures the shaders can read. */
function bakeTextures(land: Landform) {
  const { width, height } = land.grid;
  const cells = width * height;
  const toHalf = (value: number) => DataUtils.toHalfFloat(value);
  const field = new Uint16Array(cells * 4);
  const lines = new Uint16Array(cells * 4);
  for (let i = 0; i < cells; i++) {
    field[i * 4] = toHalf(land.shore[i]);
    for (let k = 0; k < 3; k++) {
      field[i * 4 + k + 1] = toHalf(land.roadDistance[k][i]);
      lines[i * 4 + k] = toHalf(land.roadDistance[k][i] * land.roadSide[k][i]);
    }
  }
  const raster = (w: number, read: (x: number, y: number, out: Uint8Array, at: number) => void) => {
    const h = Math.round((w * BOUNDS_HEIGHT) / BOUNDS_WIDTH);
    const data = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        read(
          BOUNDS.x0 + ((i + 0.5) / w) * BOUNDS_WIDTH,
          BOUNDS.y0 + ((j + 0.5) / h) * BOUNDS_HEIGHT,
          data,
          (j * w + i) * 4,
        );
    return smooth(new DataTexture(data, w, h, RGBAFormat));
  };
  return {
    field: smooth(new DataTexture(field, width, height, RGBAFormat, HalfFloatType)),
    lines: smooth(new DataTexture(lines, width, height, RGBAFormat, HalfFloatType)),
    cover: raster(280, (x, y, out, at) => {
      const c = land.coverAt(x, y);
      out.set([c.wetland * 255, c.forest * 255, c.farmland * 255, c.dry * 255], at);
    }),
    urban: raster(630, (x, y, out, at) => {
      out[at] = land.urbanAt(x, y) * 255;
      out[at + 1] = (land.streamAt(x, y) / STREAM_REACH / 2 + 0.5) * 255;
      out[at + 2] = land.flowAt(x, y) * 255;
    }),
  };
}

export type Uniforms = Record<string, IUniform>;

/** The drawn land needs textures of its own. The measured land brings them with it. */
export function createUniforms(land?: Landform) {
  const blank = () => smooth(new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat));
  const { field, lines, cover, urban } = land
    ? bakeTextures(land)
    : { field: blank(), lines: blank(), cover: blank(), urban: blank() };
  const shared = {
    uField: { value: field },
    uLines: { value: lines },
    uCover: { value: cover },
    uUrban: { value: urban },
    // What covers the measured land, and where that picture lies. Blank on the drawn land.
    uCoverA: { value: blank() },
    uCoverB: { value: blank() },
    uFrom: { value: new Vector2() },
    uSize: { value: new Vector2(1, 1) },
    // The sun's own picture of what stands in its way. See sun-shadows.ts.
    uShadow: { value: null as Texture | null },
    uShadowAt: { value: new Matrix4() },
    /** How strong shadows are, how wide one of their dots is, and the same as a share of the picture. */
    uShadowK: { value: new Vector3() },
    uT: { value: 0 },
    uPx: { value: 1 },
    uD: { value: 1 },
    uNight: { value: 0 },
    uRise: { value: 0.04 },
    uFocus: { value: 0 },
    uPlain: { value: 0 },
    uDir: { value: new Vector3(0, 1, 0) },
    uFogC: { value: new Color() },
    uFogR: { value: new Vector2(1000, 5000) },
    uFogK: { value: 0 },
  };
  const colors = Object.fromEntries(
    COLOR_KEYS.filter((k) => k !== 'fog').map((k) => [`c_${k}`, { value: new Color() }]),
  );
  return { ...shared, ...colors } as typeof shared & Uniforms;
}
export type SharedUniforms = ReturnType<typeof createUniforms>;

export function applyLight(uniforms: SharedUniforms, light: Light) {
  for (const key of COLOR_KEYS)
    (key === 'fog' ? uniforms.uFogC : uniforms[`c_${key}`]).value.copy(light.colors[key]);
  uniforms.uDir.value.copy(light.direction).normalize();
  uniforms.uNight.value = light.night;
}

/** 1 where the sun or moon reaches a spot, 0 in shadow, with a soft edge between. */
const SUNLIT = /* glsl */ `uniform highp sampler2DShadow uShadow; uniform mat4 uShadowAt; uniform vec3 uShadowK;
float sunlit(vec3 p,vec3 n){ if(uShadowK.x<.01) return 1.; vec3 q=(uShadowAt*vec4(p+n*uShadowK.y*1.7,1.)).xyz; vec2 e=abs(q.xy-.5); float edge=1.-smoothstep(.42,.49,max(e.x,e.y)); if(edge<=0.||q.z>=1.) return 1.;
  float s=uShadowK.z; float lit=texture(uShadow,vec3(q.xy+s*vec2(-.9,-.35),q.z))+texture(uShadow,vec3(q.xy+s*vec2(.35,-.9),q.z))+texture(uShadow,vec3(q.xy+s*vec2(.9,.35),q.z))+texture(uShadow,vec3(q.xy+s*vec2(-.35,.9),q.z));
  return mix(1.,lit*.25,uShadowK.x*edge); }`;

/** Declarations every material starts with. */
export function shaderHeader(quality: Quality, cell: number) {
  const colors = COLOR_KEYS.filter((k) => k !== 'fog').map((k) => `uniform vec3 c_${k};`);
  return [
    `#define TEXEL ${(cell * 0.8).toFixed(3)}`,
    `#define OCT ${quality.waveLayers}`,
    quality.high ? '#define RICH' : '',
    'uniform float uT,uPx,uNight,uFogK,uFocus,uPlain; uniform vec3 uDir,uFogC; uniform vec2 uFogR,uFrom,uSize; uniform sampler2D uCoverA,uCoverB;',
    SUNLIT,
    ...colors,
    '',
  ].join('\n');
}
