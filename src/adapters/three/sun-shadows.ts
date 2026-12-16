import { DepthTexture, DoubleSide, LessEqualCompare, LinearFilter, Matrix4, OrthographicCamera, RedFormat, Scene, ShaderMaterial, UnsignedShortType, Vector3, WebGLRenderTarget, type Object3D, type WebGLRenderer } from 'three'; // prettier-ignore
import { REACH } from '../../domain/tiles';
import type { SharedUniforms } from './uniforms';

/** From this far away shadows are smaller than the dots they're made of. */
const FURTHEST = 260;
const NOTHING = 'void main(){}';

/** What draws a shadow. Only its outline counts, so these have no colour at all. */
export function createCasters(uniforms: SharedUniforms) {
  const caster = (vertexShader: string) =>
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: NOTHING,
      side: DoubleSide,
      colorWrite: false,
    });
  return {
    building: caster(`attribute vec4 look; uniform float uRise; void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y=look.w*${REACH.toFixed(1)}-1.+w.y*max(uRise,.05); gl_Position=projectionMatrix*viewMatrix*w; }`), // prettier-ignore
    shape: caster('uniform float uRise; void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y=mix(min(w.y,.9),w.y,uRise); gl_Position=projectionMatrix*viewMatrix*w; }'), // prettier-ignore
    thing: caster('uniform float uRise; void main(){ vec3 w=(instanceMatrix*vec4(position,1.)).xyz; float b=instanceMatrix[3][1]; w.y=b+(w.y-b)*max(uRise,.12); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }'), // prettier-ignore
  };
}
export type Casters = ReturnType<typeof createCasters>;

/**
 * Real shadows. The scene is drawn once more as the sun or moon sees it, around the spot the camera looks at, and
 * every material checks that picture. Buildings stand still, so it's only drawn again when the view has moved on.
 */
export class SunShadows {
  readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly target: WebGLRenderTarget;
  private readonly at = new Vector3(Infinity, 0, 0);
  private readonly sun = new Vector3();
  private half = 0;

  constructor(
    private readonly uniforms: SharedUniforms,
    private readonly size: number,
    casters: readonly Object3D[],
  ) {
    const depthTexture = new DepthTexture(size, size, UnsignedShortType);
    depthTexture.compareFunction = LessEqualCompare;
    depthTexture.minFilter = depthTexture.magFilter = LinearFilter;
    this.target = new WebGLRenderTarget(size, size, {
      depthTexture,
      format: RedFormat,
      generateMipmaps: false,
    });
    this.scene.add(...casters);
    this.scene.matrixWorldAutoUpdate = false;
  }

  /** Draws the picture again if it no longer fits the view. hasNew says whether buildings came or went. */
  update(
    renderer: WebGLRenderer,
    view: { x: number; z: number; d: number; p: number },
    hasNew: boolean,
    isOn: boolean,
  ) {
    // prettier-ignore
    const { uniforms, size, at, sun } = this;
    const direction = uniforms.uDir.value;
    const strength =
      !isOn || !size ? 0 : 1 - Math.min(1, Math.max(0, (view.d - FURTHEST * 0.6) / (FURTHEST * 0.4)));
    uniforms.uShadowK.value.x = strength;
    if (strength <= 0) return;
    // The flatter the view, the further away the middle of what's on screen is.
    const half = Math.min(180, Math.max(5, view.d * (0.62 + view.p * 0.5)));
    const isClose = Math.abs(Math.log(half / this.half)) < 0.16 && Math.hypot(view.x - at.x, view.z - at.z) < this.half * 0.16; // prettier-ignore
    if (isClose && !hasNew && sun.distanceToSquared(direction) < 1e-5) return;
    this.half = half;
    at.set(view.x, 0, view.z);
    sun.copy(direction);
    const dot = (half * 2) / size;
    const { camera } = this;
    camera.left = camera.bottom = -half;
    camera.right = camera.top = half;
    const height = Math.max(60, half * 2);
    camera.near = 0;
    camera.far = height * 2.4;
    camera.up.set(0, 0, 1);
    camera.position.copy(at).addScaledVector(sun, height);
    camera.lookAt(at);
    // Move in whole dots, or edges would shimmer as the map moves.
    camera.updateMatrixWorld();
    const local = camera.position.clone().applyMatrix4(new Matrix4().extractRotation(camera.matrixWorld).invert()); // prettier-ignore
    const shift = new Vector3(Math.round(local.x / dot) * dot - local.x, Math.round(local.y / dot) * dot - local.y, 0); // prettier-ignore
    camera.position.add(shift.applyMatrix4(new Matrix4().extractRotation(camera.matrixWorld)));
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    uniforms.uShadowAt.value
      .makeScale(0.5, 0.5, 0.5)
      .setPosition(0.5, 0.5, 0.5)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse);
    uniforms.uShadowK.value.set(strength, dot, 1 / size);
    // The picture can't be read while it's being drawn.
    uniforms.uShadow.value = null;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear(false, true, false);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(before);
    uniforms.uShadow.value = this.target.depthTexture;
  }
}
