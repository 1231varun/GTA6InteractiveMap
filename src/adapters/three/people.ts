import {
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  ShaderMaterial,
  type BufferGeometry,
} from 'three';
import type { Act } from '../../domain/crowds';
import { box, merge } from './geometry-kit';
import { ONCE } from './materials';
import { FOG, NOISE, TOWN } from './shaders';
import type { SharedUniforms } from './uniforms';

/** Which part of the body a piece belongs to. The shader moves and colours each one. */
const PART = {
  torso: 0,
  head: 1,
  leftLeg: 2,
  rightLeg: 3,
  leftArm: 4,
  rightArm: 5,
  hair: 6,
  hips: 7,
  towel: 8,
};
type Part = keyof typeof PART;

/** Tags a piece through the same attribute other models use for their kind of surface. */
function piece(geometry: BufferGeometry, name: Part) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.deleteAttribute('color');
  const n = g.attributes.position.count;
  const kind = g.attributes.position.clone();
  kind.array = new Float32Array(n).fill(PART[name]);
  Object.assign(kind, { itemSize: 1, count: n });
  g.setAttribute('kind', kind);
  return g;
}
const limb = (top: number, bottom: number, length: number, sides = 5) =>
  new CylinderGeometry(top, bottom, length, sides);

/** Someone 1.75 m tall who faces +x, in metres. */
export function personModel(hasTowel = false) {
  const parts = [
    piece(limb(0.2, 0.15, 0.56, 7).scale(0.66, 1, 1.12).translate(0, 1.16, 0), 'torso'),
    piece(limb(0.155, 0.15, 0.2, 7).scale(0.8, 1, 1.1).translate(0, 0.86, 0), 'hips'),
    piece(new IcosahedronGeometry(0.122, 1).scale(1, 1.16, 0.94).translate(0.018, 1.6, 0), 'head'),
    piece(new IcosahedronGeometry(0.136, 1).translate(-0.032, 1.645, 0), 'hair'),
  ];
  for (const [side, leg, arm] of [[1, 'leftLeg', 'leftArm'], [-1, 'rightLeg', 'rightArm']] as const)
    parts.push(
      piece(limb(0.085, 0.055, 0.8).translate(0, 0.46, side * 0.088), leg),
      piece(box(0.25, 0.075, 0.1, 0.045, 0, side * 0.088), leg),
      piece(limb(0.052, 0.038, 0.6).translate(0, 1.1, side * 0.262), arm),
    ); // prettier-ignore
  if (hasTowel) parts.push(piece(box(1.95, 0.03, 0.8, 0, 0, 0), 'towel'));
  return merge(parts);
}
/** The same person in a few strokes, for a distance. */
export function distantPerson(hasTowel = false) {
  const parts = [
    piece(limb(0.19, 0.13, 0.75, 4).scale(0.8, 1, 1.2).translate(0, 1.08, 0), 'torso'),
    piece(limb(0.14, 0.09, 0.75, 4).translate(0, 0.375, 0), 'leftLeg'),
    piece(new IcosahedronGeometry(0.15, 0).translate(0, 1.6, 0), 'hair'),
  ];
  if (hasTowel) parts.push(piece(box(1.95, 0.03, 0.8, 0, 0, 0), 'towel'));
  return merge(parts);
}

/* How each act moves. q is a spot on the body in metres, n its normal, side tells left from right, and "along" is
   how far from the middle of the walk the person has got, in map units. */
const MOVES: Record<Act, string> = {
  walk: `float speed=.08+.034*seed, s=mod(uT*speed+seed*57.,4.*reach); bool back=s>2.*reach; along=back?3.*reach-s:s-reach;
    float gait=along*46.+seed*6.; if(leg) bend(q,n,.88,sin(gait)*side*.5); if(arm) bend(q,n,1.38,-sin(gait)*side*.42); q.y+=abs(cos(gait))*.03; if(back){ q.xz=-q.xz; n.xz=-n.xz; }`,
  stroll: '',
  stand: `if(arm) bend(q,n,1.38,side>0.&&other>.45?1.25+.16*sin(uT*.9+seed*6.):.1+.05*sin(uT+seed*6.)); q.z+=sin(uT*.8+seed*6.)*.02*q.y; q.x+=sin(uT*.53+seed*9.)*.012*q.y;`,
  dance: `float beat=uT*6.9+seed*.5, hop=abs(sin(beat)); if(arm) bend(q,n,1.38,other<.5?2.7+.35*sin(beat+side):1.35+.6*sin(beat*2.+side*1.3)); if(leg) bend(q,n,.88,side*.24*sin(beat));
    q.y+=hop*.085; q.z+=sin(beat)*.07*q.y; float spin=sin(beat*.5+seed*6.)*.6; mat2 about=mat2(cos(spin),sin(spin),-sin(spin),cos(spin)); q.xz=about*q.xz; n.xz=about*n.xz;`,
  sunbathe: `if(kind<7.5){ if(arm) bend(q,n,1.38,other<.3?2.5:.12); if(leg&&other>.6&&side>0.) bend(q,n,.88,.5); q=vec3(q.y-.88,q.x+.13,-q.z); n=vec3(n.y,n.x,-n.z); }`,
  swim: `if(arm) bend(q,n,1.38,uT*2.6+side*1.57+seed*6.); q.y-=1.24-.05*sin(uT*1.5+seed*6.); along=sin(uT*.16+seed*6.)*.16;`,
};
MOVES.stroll = MOVES.walk;
/** The share of people who are there, from daylight to night. */
const PRESENT: Record<Act, string> = {
  walk: '1.',
  stroll: 'mix(1.,.4,uNight)',
  stand: '1.',
  dance: '.4+.6*smoothstep(.05,.3,uNight)',
  sunbathe: '1.-1.1*smoothstep(.05,.8,uNight)',
  swim: '1.-1.1*smoothstep(.05,.8,uNight)',
};
const IN_SWIMWEAR: readonly Act[] = ['stroll', 'sunbathe', 'swim'];

const vertex = (
  act: Act,
  isShadow: boolean,
) => /* glsl */ `attribute float kind; uniform float uRise; varying vec3 vP,vNn,vC; varying float vSeed;
  float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
  void bend(inout vec3 q,inout vec3 n,float pivot,float a){ mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a)); q.y-=pivot; q.xy=r*q.xy; n.xy=r*n.xy; q.y+=pivot; }
  vec3 skinOf(float h){ return h<.22?vec3(.96,.79,.68):h<.44?vec3(.88,.67,.52):h<.64?vec3(.74,.52,.38):h<.82?vec3(.55,.37,.27):vec3(.39,.26,.2); }
  vec3 hairOf(float h){ return h<.4?vec3(.14,.11,.11):h<.66?vec3(.31,.2,.14):h<.82?vec3(.79,.62,.36):h<.92?vec3(.56,.26,.16):vec3(.86,.45,.68); }
  vec3 legsOf(float h){ return h<.3?vec3(.23,.31,.47):h<.5?vec3(.16,.16,.2):h<.68?vec3(.82,.76,.66):h<.84?vec3(.9,.9,.92):vec3(.62,.36,.4); }
  void main(){
    // the last row of the matrix is spare, so it carries how far this person walks and how steep the way is
    float seed=h1(instanceMatrix[3][0]*.7313+instanceMatrix[3][2]*1.371), other=h1(seed*9.71+.31), reach=max(instanceMatrix[0][3],.01), slope=instanceMatrix[1][3], along=0.;
    bool leg=kind>1.5&&kind<3.5, arm=kind>3.5&&kind<5.5; float side=kind>1.5&&kind<2.5||kind>3.5&&kind<4.5?1.:-1.; vec3 q=position, n=normal;
    ${MOVES[act]}
    q*=(.93+.13*h1(seed*5.3))*step(h1(seed*3.1+.7),${PRESENT[act]});
    vec3 w=(instanceMatrix*vec4(q,1.)).xyz; float base=instanceMatrix[3][1]; w.y=base+(w.y-base)*max(uRise,.15); w+=normalize(instanceMatrix[0].xyz)*along; w.y+=slope*along;
    ${isShadow ? 'float tall=max(0.,w.y-base-slope*along); w.xz-=uDir.xz/max(uDir.y,.34)*tall; w.y=base+slope*along+.012;' : ''}
    vec3 skin=skinOf(h1(seed*2.7)), top=instanceColor; bool bare=${IN_SWIMWEAR.includes(act)};
    vC=kind<.5?(bare&&other>.5?skin:top):kind<1.5?skin:kind<3.5?(position.y<.08?(bare?skin:vec3(.9,.88,.86)*(.3+.7*other)):bare||other>.72?skin:legsOf(h1(seed*4.9))):kind<5.5?(bare||other>.35?skin:top):kind<6.5?hairOf(h1(seed*6.1)):kind<7.5?(bare?top:legsOf(h1(seed*4.9))):mix(top.gbr,vec3(.96),.35);
    vSeed=seed; vP=w; vNn=normalize(mat3(instanceMatrix)*n); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;

const FRAGMENT = (
  isDancing: boolean,
) => /* glsl */ `varying vec3 vP,vNn,vC; varying float vSeed; ${NOISE} ${FOG} ${TOWN}
  void main(){ vec3 n=normalize(vNn); if(!gl_FrontFacing) n=-n; vec3 L=c_amb*(.64+.28*n.y)+c_sun*max(0.,dot(n,uDir))*.74*sunlit(vP,n)+townLight(vP.xz,.3)*.9+vec3(.13,.12,.14)*uNight; vec3 c=vC*L*1.15;
    ${isDancing ? 'float beat=uT*1.1+floor(vSeed*3.)*.33; vec3 disco=neonAt(vec2(floor(beat)*7.3+vSeed*3.,floor(beat)*3.1)); c+=vC*disco*(.35+.65*pow(1.-fract(beat*2.),2.))*(.2+.5*max(0.,n.y+.2))*uNight*.6;' : ''}
    c=mix(c,vec3(dot(c,vec3(.35,.5,.15)))*vec3(.9,.94,1.02),uFocus*.5); gl_FragColor=vec4(haze(mix(min(c,vec3(mix(1.,.7,uNight))),c_city,uPlain),vP),1.); }`;

/** People doing one thing. The graphics card moves them, so a crowd costs the rest of the page nothing. */
export const personMaterial = (act: Act, uniforms: SharedUniforms, header: string) =>
  new ShaderMaterial({ uniforms, vertexShader: header + vertex(act, false), fragmentShader: header + FRAGMENT(act === 'dance'), side: DoubleSide }); // prettier-ignore
export const personShadow = (act: Act, uniforms: SharedUniforms, header: string) =>
  new ShaderMaterial({
    uniforms,
    vertexShader: header + vertex(act, true),
    fragmentShader: `${header} void main(){ gl_FragColor=vec4(.05,.05,.13,.34*(1.-uNight*.7)*(1.-uPlain)); }`,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -8,
    ...ONCE,
  });
