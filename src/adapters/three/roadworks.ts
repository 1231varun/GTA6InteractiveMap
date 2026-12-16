import { DoubleSide, ShaderMaterial } from 'three';
import type { ShapeTile } from '../../domain/tiles';
import { FOG, NOISE, TARMAC } from './shaders';
import type { Casters } from './sun-shadows';
import { TileLayer, distanceFor, drawShape, pixelAt } from './tile-layer';
import type { SharedUniforms } from './uniforms';

/** Map units per pixel beyond which road paint, rails and barriers are too thin to see. */
const THINNEST = 0.09;

const VERTEX = /* glsl */ `attribute vec4 facing; uniform float uRise; varying vec3 vP,vNn; varying float vM;
  void main(){ vec4 w=modelMatrix*vec4(position,1.); vM=facing.w; vNn=normalize(facing.xyz); w.y=mix(min(w.y,.9),w.y,max(uRise,.0)); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** The same colours as the road on the ground, so a bridge carries on where the land stops. */
const FRAGMENT = /* glsl */ `uniform float uD; varying vec3 vP,vNn; varying float vM; ${NOISE} ${FOG} ${TARMAC}
  void main(){ float px=uPx*distance(cameraPosition,vP)/uD, close=1.-smoothstep(.09,.34,px); vec3 n=normalize(vNn); if(!gl_FrontFacing&&abs(n.y)<.5) n=-n;
    vec3 L=c_amb*(.72+.2*n.y)+c_sun*max(0.,dot(n,uDir))*.74*sunlit(vP,n), asph=tarmac(vP.xz,px); vec3 c;
    if(vM<.5) c=mix(c_hw,asph,smoothstep(0.,.85,close))*mix(L*1.12,vec3(dot(L,vec3(.33)))*1.2,.4);
    else if(vM<1.5) c=mix(farRoad(),asph,close)*L*1.1;
    else if(vM<2.5){ if(px>.07) discard; c=c_road*mix(1.,.62,uNight)*L*1.1; }
    else if(vM<3.5) c=mix(c_rock,c_road,.5)*L;
    else if(vM<4.5){ if(px>.09) discard; c=mix(vec3(.62,.65,.7),c_road,.25)*L*1.15; }
    else if(vM<5.5){ if(px>.05) discard; c=mix(c_rock,vec3(.34,.27,.25),.7)*L; }
    else { if(px>.07) discard; c=vec3(.93,.66,.2)*mix(1.,.62,uNight)*L*1.1; }
    c=mix(c,mix(c_road,c_hw,1.-step(.5,vM)),uPlain);
    if(vM<1.5) c=mix(c,vec3(1.,.63,.24)*(vM<.5?.95:.4),uNight*(1.-close)*.8); c+=c_hw*uNight*.02; gl_FragColor=vec4(haze(c,vP),1.); }`;

/** One material for bridges, barriers, rails and paint. */
export const roadMaterial = (uniforms: SharedUniforms, header: string) =>
  new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: header + FRAGMENT,
    side: DoubleSide,
    // Paint lies on the road, and the road on the ground. Nudge both towards the eye.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });

/** Bridges with their pillars, barriers and railway tracks. From afar only the road itself. */
export const createStructures = (tiles: readonly ShapeTile[], material: ShaderMaterial, casters: Casters) =>
  new TileLayer(
    tiles,
    (tile) => drawShape(tile, material, (distance, sight) => (pixelAt(sight, distance) > THINNEST ? 0 : 1), casters.shape), // prettier-ignore
    (sight) => sight.far,
  );
/** Lane lines, crossings and runway markings. */
export const createPaint = (tiles: readonly ShapeTile[], material: ShaderMaterial) =>
  new TileLayer(
    tiles,
    (tile) => drawShape(tile, material, () => 1),
    (sight) => Math.min(sight.far, distanceFor(sight, THINNEST)),
  );
