import {
  HalfFloatType,
  Vector2,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** Gentle contrast, warm highlights, cool shadows and a soft vignette. */
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader:
    'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; c=c/(1.+max(vec3(0.),c-.78)*.55); vec3 s=c*c*(3.-2.*c); c=mix(c,s,.28);
      float l=dot(c,vec3(.3,.55,.15)); c=mix(vec3(l),c,1.08); c+=mix(vec3(-.008,-.002,.014),vec3(.014,.005,-.012),smoothstep(.15,.8,l));
      vec2 q=vUv-.5; c*=1.-dot(q,q)*.26; gl_FragColor=vec4(c,1.); }`,
};

/** Glow and colour grading, for devices that can spare the effort. */
export class Finish {
  private readonly composer: EffectComposer;
  private readonly bloom = new UnrealBloomPass(new Vector2(256, 256), 0.2, 0.55, 0.8);

  constructor(
    private readonly renderer: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera,
  ) {
    this.composer = new EffectComposer(
      renderer,
      // The stencil keeps overlapping shadows from darkening each other.
      new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4, stencilBuffer: true }),
    );
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GRADE));
  }
  resize(width: number, height: number) {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(width, height);
  }
  render(night: number) {
    this.bloom.strength = 0.04 + night * 0.4;
    this.bloom.threshold = 1.02 - night * 0.36;
    this.composer.render();
  }
}
