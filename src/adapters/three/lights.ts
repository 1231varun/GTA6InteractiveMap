import { AdditiveBlending, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, ShaderMaterial } from 'three'; // prettier-ignore
import type { SharedUniforms } from './uniforms';

/* Light that only shows after dark: patches on the ground, and shafts in the air. */

/** A soft round patch of light on the ground. */
export function glowModel() {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3)); // prettier-ignore
  return g;
}
export const glowMaterial = (uniforms: SharedUniforms, header: string) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -10,
    vertexShader: /* glsl */ `uniform float uRise; varying vec2 vK; varying vec3 vP,vC;
      void main(){ vK=position.xz; vC=instanceColor; vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec2 vK; varying vec3 vP,vC;
      void main(){ if(uNight<.02) discard; float r=length(vK), a=max(0.,1.-r); float far=smoothstep(uFogR.x,uFogR.y,distance(cameraPosition,vP))*uFogK;
        gl_FragColor=vec4(vC*(a*a*.3+pow(a,8.)*.14)*uNight*(1.-far)*(1.-uPlain),1.); }`,
  });

/** A shaft of light: bright where it leaves the lamp, gone at the far end. It points along +z, in metres. */
export const beamModel = (length: number, spread: number) =>
  new CylinderGeometry(spread, 0.4, length, 18, 1, true).translate(0, length / 2, 0).rotateX(Math.PI / 2); // prettier-ignore
export const beamMaterial = (uniforms: SharedUniforms, header: string) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: /* glsl */ `varying vec3 vC,vP,vNn; varying float vT;
      void main(){ vT=uv.y; vC=instanceColor; vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vNn=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec3 vC,vP,vNn; varying float vT;
      void main(){ float shown=uNight*(1.-smoothstep(.1,.3,uPx)); if(shown<.02) discard; float side=abs(dot(normalize(vNn),normalize(cameraPosition-vP)));
        gl_FragColor=vec4(vC*pow(clamp(1.-vT,0.,1.),1.6)*side*side*shown*(.07+.35*smoothstep(.015,.08,uPx))*(1.-uPlain),1.); }`,
  });
