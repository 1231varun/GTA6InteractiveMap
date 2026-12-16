import { AdditiveBlending, HalfFloatType, LinearFilter, NoBlending, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'; // prettier-ignore
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Quality } from './quality';

const COVER_SCREEN = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
/** How often the glow is halved. Each step spreads it twice as far. */
const GLOW_STEPS = 5;

const pass = (fragmentShader: string, uniforms: Record<string, unknown>, isAdded = false) =>
  new FullScreenQuad(
    new ShaderMaterial({
      vertexShader: COVER_SCREEN,
      fragmentShader,
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])),
      depthTest: false,
      depthWrite: false,
      transparent: isAdded,
      blending: isAdded ? AdditiveBlending : NoBlending,
    }),
  );
const FOUR_AROUND = (from: string) =>
  `.25*(${from}+uStep*vec2(-1.,-1.)).rgb+.25*(${from}+uStep*vec2(1.,-1.)).rgb+.25*(${from}+uStep*vec2(-1.,1.)).rgb+.25*(${from}+uStep*vec2(1.,1.)).rgb`
    .replaceAll(`(${from}+`, `texture2D(tFrom,${from}+`); // prettier-ignore

/** Keeps only what's bright enough to glow, and eases in so nothing flickers. */
const BRIGHT = `uniform sampler2D tFrom; uniform vec2 uStep,uShare; uniform float uLeast; varying vec2 vUv;
  void main(){ vec2 p=vUv*uShare; vec3 c=${FOUR_AROUND('p')}; float top=max(c.r,max(c.g,c.b)), over=max(0.,top-uLeast); gl_FragColor=vec4(min(c*over*over/((over+.12)*max(top,.001)),vec3(1.)),1.); }`;
const SMALLER = `uniform sampler2D tFrom; uniform vec2 uStep; varying vec2 vUv; void main(){ gl_FragColor=vec4(${FOUR_AROUND('vUv')},1.); }`;
const LARGER = `uniform sampler2D tFrom; uniform vec2 uStep; uniform float uGain; varying vec2 vUv; void main(){ gl_FragColor=vec4((${FOUR_AROUND('vUv')})*uGain,1.); }`;

/* The last step: enlarge the picture to the screen's own pixels and sharpen it where there's room to, in the way
   of AMD's contrast adaptive sharpening. Then the glow, gentle contrast, warm highlights, cool shadows, a soft
   vignette, and a grain too fine to see that keeps skies from showing bands. */
const LAST = `uniform sampler2D tScene,tGlow; uniform vec2 uStep,uShare; uniform float uGlow,uSharp,uGrade; varying vec2 vUv;
  vec3 at(vec2 p){ return texture2D(tScene,min(p,uShare-uStep*.5)).rgb; }
  void main(){ vec2 p=vUv*uShare; vec3 c=at(p), n=at(p-vec2(0.,uStep.y)), s=at(p+vec2(0.,uStep.y)), w=at(p-vec2(uStep.x,0.)), e=at(p+vec2(uStep.x,0.));
    vec3 low=min(c,min(min(n,s),min(w,e))), high=max(c,max(max(n,s),max(w,e))); vec3 room=sqrt(clamp(min(low,1.-min(high,vec3(1.)))/max(high,vec3(.01)),0.,1.)); vec3 k=-room*uSharp;
    c=max((c+(n+s+w+e)*k)/(1.+4.*k),vec3(0.));
    if(uGlow>0.) c+=texture2D(tGlow,vUv).rgb*uGlow;
    if(uGrade>0.){ c=c/(1.+max(vec3(0.),c-.78)*.55); vec3 curve=c*c*(3.-2.*c); c=mix(c,curve,.28); float l=dot(c,vec3(.3,.55,.15)); c=mix(vec3(l),c,1.08); c+=mix(vec3(-.008,-.002,.014),vec3(.014,.005,-.012),smoothstep(.15,.8,l)); vec2 q=vUv-.5; c*=1.-dot(q,q)*.26; }
    float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); gl_FragColor=vec4(c+(grain-.5)/255.,1.); }`;

/**
 * Draws the scene into a picture of its own, with smooth edges, then enlarges it to the screen. The picture can use
 * more or less of its room from one frame to the next, so a slow moment costs some sharpness and never the pace.
 */
export class Picture {
  /** Width and height to draw at, as a share of the sharpest. */
  share = 1;
  private readonly scene: WebGLRenderTarget;
  private readonly glow: WebGLRenderTarget[];
  private readonly size = new Vector2(1, 1);
  private readonly bright = pass(BRIGHT, { tFrom: null, uStep: new Vector2(), uShare: new Vector2(1, 1), uLeast: 0.7 }); // prettier-ignore
  private readonly smaller = pass(SMALLER, { tFrom: null, uStep: new Vector2() });
  private readonly larger = pass(LARGER, { tFrom: null, uStep: new Vector2(), uGain: 1 }, true);
  private readonly last = pass(LAST, { tScene: null, tGlow: null, uStep: new Vector2(), uShare: new Vector2(1, 1), uGlow: 0, uSharp: 0.2, uGrade: 1 }); // prettier-ignore

  constructor(
    private readonly renderer: WebGLRenderer,
    quality: Quality,
  ) {
    // Phones have far less memory to fill and empty each frame, so theirs holds fewer shades.
    const type = quality.high ? HalfFloatType : UnsignedByteType;
    const common = { type, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false };
    this.scene = new WebGLRenderTarget(4, 4, { ...common, samples: 4, stencilBuffer: quality.high });
    this.scene.scissorTest = true;
    this.glow = Array.from({ length: GLOW_STEPS }, () => new WebGLRenderTarget(4, 4, { ...common, depthBuffer: false })); // prettier-ignore
    renderer.autoClear = false;
  }

  /** In the screen's own pixels. */
  resize(width: number, height: number) {
    this.size.set(width, height);
    this.scene.setSize(width, height);
    this.glow.forEach((target, i) => target.setSize(Math.max(2, width >> (i + 2)), Math.max(2, height >> (i + 2)))); // prettier-ignore
  }

  render(scene: Scene, camera: PerspectiveCamera, { night, isGraded }: { night: number; isGraded: boolean }) {
    const { renderer, size, last } = this;
    const [w, h] = [Math.round(size.x * this.share), Math.round(size.y * this.share)];
    for (const area of [this.scene.viewport, this.scene.scissor]) area.set(0, 0, w, h);
    renderer.setRenderTarget(this.scene);
    renderer.clear();
    renderer.render(scene, camera);

    const strength = isGraded ? night : 0;
    if (strength > 0.02) this.spread(w, h, night);
    const { uniforms } = last.material as ShaderMaterial;
    uniforms.tScene.value = this.scene.texture;
    uniforms.tGlow.value = this.glow[0].texture;
    uniforms.uStep.value.set(1 / size.x, 1 / size.y);
    uniforms.uShare.value.set(w / size.x, h / size.y);
    uniforms.uGlow.value = strength > 0.02 ? 0.12 + strength * 0.5 : 0;
    uniforms.uSharp.value = 0.1 + (1 - this.share) * 0.12;
    uniforms.uGrade.value = isGraded ? 1 : 0;
    renderer.setRenderTarget(null);
    last.render(renderer);
  }

  /** Halves the bright parts again and again, then adds them back together on the way up. */
  private spread(w: number, h: number, night: number) {
    const { renderer, glow, size } = this;
    const draw = (quad: FullScreenQuad, from: WebGLRenderTarget, to: WebGLRenderTarget, step: number) => {
      const { uniforms } = quad.material as ShaderMaterial;
      uniforms.tFrom.value = from.texture;
      uniforms.uStep.value.set(step / from.width, step / from.height);
      renderer.setRenderTarget(to);
      quad.render(renderer);
    };
    const { uniforms } = this.bright.material as ShaderMaterial;
    uniforms.uShare.value.set(w / size.x, h / size.y);
    uniforms.uLeast.value = 0.94 - night * 0.3;
    draw(this.bright, this.scene, glow[0], 1);
    for (let i = 1; i < glow.length; i++) draw(this.smaller, glow[i - 1], glow[i], 1);
    for (let i = glow.length - 1; i > 0; i--) draw(this.larger, glow[i], glow[i - 1], 0.75);
  }
}
