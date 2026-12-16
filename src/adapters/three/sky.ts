import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE, SKY } from './shaders';
import type { SharedUniforms } from './uniforms';

/** Colour, sun glow, drifting cloud and stars. */
export function createSky(uniforms: SharedUniforms, header: string) {
  const material = new ShaderMaterial({
    uniforms,
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader:
      'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position*3000.,1.); }',
    fragmentShader: /* glsl */ `${header} varying vec3 vD; ${NOISE} ${SKY}
      void main(){ vec3 r=normalize(vD); vec3 c=skyAt(r); float s=max(dot(r,uDir),0.);
        c+=c_sun*smoothstep(.9986,.9992,s)*(1.-uNight*.5);
        vec2 k=r.xz/max(r.y+.12,.05); float body=fb(k*1.4+uT*.004), cloud=smoothstep(.48,.82,body)*smoothstep(0.,.18,r.y);
        vec3 lit=mix(uFogC,vec3(1.),.35)+c_sun*pow(s,4.)*.25; c=mix(c,lit*(.82+.3*fb(k*3.1)),cloud*.55*(1.-uNight*.8));
        c+=step(.9975,h21(floor(r.xz*260.+r.y*90.)))*smoothstep(.04,.3,r.y)*uNight*.8;
        gl_FragColor=vec4(c,1.); }`,
  });
  const sky = new Mesh(new SphereGeometry(1, 48, 24), material);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}
