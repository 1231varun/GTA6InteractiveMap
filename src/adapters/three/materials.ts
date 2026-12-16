import { DoubleSide, LessDepth, NotEqualStencilFunc, ReplaceStencilOp, ShaderMaterial } from 'three';
import { FOG, GROUND_VERTEX, NOISE, SCENIC_GROUND, SKY, STREETS_GROUND, TOWN } from './shaders';
import type { SharedUniforms } from './uniforms';

/** Overlapping shadows are no darker than one. */
export const ONCE = {
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: NotEqualStencilFunc,
  stencilZPass: ReplaceStencilOp,
} as const;

/** Instances grow out of the ground as the view tilts: uRise goes from 0 to 1. */
const RISE = /* glsl */ `
vec4 placed(out float base){ vec4 w=instanceMatrix*vec4(position,1.); base=instanceMatrix[3][1]; w.y=base+(w.y-base)*max(uRise,.12)+.1; return w; }
vec3 turned(vec3 n){ vec3 s=vec3(dot(instanceMatrix[0],instanceMatrix[0]),dot(instanceMatrix[1],instanceMatrix[1]),dot(instanceMatrix[2],instanceMatrix[2])); return normalize(mat3(instanceMatrix)*(n/s)); }`;
/** Lacquer and glass: the sky above, the sun's glint, and at night the neon going by. Tyres and dark trim stay dull. */
const GLOSS = /* glsl */ `if(uPx<.03){ vec3 V=normalize(cameraPosition-vP), R=reflect(-V,n); float dark=smoothstep(.1,.22,max(vC.r,max(vC.g,vC.b))), f=(.07+.75*pow(1.-max(dot(n,V),0.),4.))*dark; vec3 up=skyAt(vec3(R.x,abs(R.y),R.z)); up+=nightFall()*neonAt(vP.xz+R.xz*1.6)*townAt(vP.xz).y*.9;
  c=mix(c,up,f); c+=c_sun*pow(max(dot(R,uDir),0.),90.)*1.1*dark*(1.-uNight*.6)*sunlit(vP,n); }
          `;
const PLAIN = /* glsl */ `
vec3 plain(vec3 c, vec3 n, vec3 accent, float keep){ vec3 p=mix(c_city*1.02,accent,keep); return mix(c,p*(.8+.22*max(0.,n.y)+.1*dot(n,uDir)),uPlain); }`;

export function createMaterials(uniforms: SharedUniforms, header: string) {
  const ground = (fragment: string) =>
    new ShaderMaterial({ uniforms, vertexShader: GROUND_VERTEX, fragmentShader: header + fragment });

  /* Buildings. kind 0 wall with windows, 1 trim, 2 glass facade, 3 pool. */
  const building = new ShaderMaterial({
    uniforms,
    vertexColors: true,
    vertexShader: /* glsl */ `attribute float kind; uniform float uRise; varying vec3 vP,vNn,vC,vL,vO; varying float vS,vK; ${RISE}
      void main(){ float b; vec4 w=placed(b); vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vL=position*s; vO=normal; vK=kind; vS=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*43758.5);
        vNn=turned(normal); vC=kind<.5?color*instanceColor:color; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec3 vP,vNn,vC,vL,vO; varying float vS,vK; ${NOISE} ${FOG} ${SKY} ${TOWN} ${PLAIN}
      void main(){ vec3 n=normalize(vNn), V=normalize(cameraPosition-vP), R=reflect(-V,n);
        vec3 L=c_amb*(.6+.26*n.y)+c_sun*max(0.,dot(n,uDir))*.66*sunlit(vP,n)+townLight(vP.xz,vL.y)*(1.-.72*max(0.,n.y)); vec3 col=vC*L*1.02; float fine=1.-smoothstep(.06,.2,uPx);
        if(vK>2.5) col=mix(c_shallow,skyAt(abs(R)),.3);
        else if(abs(vO.y)<.5){
          float u=abs(vO.x)>.5?vL.z:vL.x; bool glass=vK>1.5; vec2 grid=glass?vec2(3.6,2.3):vec2(2.6,1.9), c=vec2(u,vL.y)*grid, k=fract(c);
          float lit=step(glass?.6:.52,h21(floor(c)+vS*91.)); vec3 lamp=mix(c_hw,vec3(1.,.93,.78),fract(vS*7.+floor(c.y)*.37));
          if(glass){ float bar=max(step(k.x,.07),step(k.y,.12))*fine; float f=.35+.5*pow(1.-max(dot(n,V),0.),3.);
            col=mix(vC*L*.55,skyAt(abs(R)),f)*(.92+.16*h21(floor(c*vec2(1.,.5))+vS)); col=mix(col,vC*L*.8,bar*.8); col=mix(col,lamp,lit*(1.-bar)*uNight*.78*step(.3,vL.y)); }
          else if(vK<.5){ float win=step(.22,k.x)*step(k.x,.78)*step(.3,k.y)*step(k.y,.8)*step(.35,vL.y)*fine;
            float sill=step(.2,k.x)*step(k.x,.8)*step(.24,k.y)*step(k.y,.3)*step(.35,vL.y)*fine; col=mix(col,col*1.22,sill);
            col=mix(col,mix(col*.4,skyAt(abs(R)),.55),win*.82); col=mix(col,lamp,win*lit*uNight*.94); }
          col*=.7+.3*smoothstep(0.,1.5,vL.y);
        } else col*=.92+.12*vn(vP.xz*4.);
        col=mix(col,vec3(dot(col,vec3(.35,.5,.15)))*vec3(.86,.9,.98),uFocus*.8);
        gl_FragColor=vec4(haze(plain(col,n,c_city,0.),vP),1.); }`,
  });

  /* Places you can enter. kind 0 plain, 1 the type's colour, 2 a lit window. */
  const interior = new ShaderMaterial({
    uniforms,
    vertexColors: true,
    vertexShader: /* glsl */ `attribute float kind; uniform float uRise; varying vec3 vP,vNn,vC,vA; varying float vK,vY; ${RISE}
      void main(){ float b; vec4 w=placed(b); w.y+=.1; vY=position.y; vNn=turned(normal); vC=color; vA=instanceColor; vK=kind; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec3 vP,vNn,vC,vA; varying float vK,vY; ${NOISE} ${FOG} ${SKY} ${TOWN} ${PLAIN}
      void main(){ vec3 n=normalize(vNn); vec3 L=c_amb*(.64+.24*n.y)+c_sun*max(0.,dot(n,uDir))*.68*sunlit(vP,n)+townLight(vP.xz,vY); bool accent=vK>.5&&vK<1.5;
        vec3 col=(accent?vA:vC)*L*1.04*(.78+.22*smoothstep(0.,.7,vY));
        if(accent) col=mix(col,vA,max(.3+.2*uNight,.75*uFocus));
        if(vK>1.5){ vec3 R=reflect(-normalize(cameraPosition-vP),n); col=mix(mix(c_mid*.45,skyAt(abs(R)),.45),vC*(1.-.2*uNight),max(uNight*.85,.18)); }
        col+=vA*uFocus*.07*(1.+.35*sin(uT*2.)); gl_FragColor=vec4(haze(plain(col,n,vA,.75),vP),1.); }`,
  });

  /* Trees, cars and landmarks: plain painted shapes. Trees sway a little. */
  const prop = (
    instanced: boolean,
    { sway = false, glows = true, onlyWhite = false, isGlossy = false } = {},
  ) =>
    new ShaderMaterial({
      uniforms,
      vertexColors: true,
      side: DoubleSide,
      vertexShader: /* glsl */ `attribute float kind; uniform float uRise,uT; varying vec3 vP,vNn,vC; varying float vK; ${instanced ? RISE : ''}
        void main(){ ${
          instanced
            ? `float b; vec4 w=placed(b); vNn=turned(normal); vC=${onlyWhite ? 'kind>.5||min(color.r,min(color.g,color.b))<.985?color:instanceColor' : 'kind>.5?color:color*instanceColor'};
               ${sway ? 'float h=w.y-b; w.xz+=vec2(sin(uT*1.1+w.x*.35+w.z*.2),cos(uT*.9+w.z*.3))*h*h*.011;' : ''}`
            : 'vec4 w=vec4(position,1.); w.y=mix(min(w.y,.9),w.y,uRise); vNn=normal; vC=color;'
        }
        vK=kind; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `${header} varying vec3 vP,vNn,vC; varying float vK; ${NOISE} ${FOG} ${SKY} ${TOWN} ${PLAIN}
        void main(){ vec3 n=normalize(vNn); if(!gl_FrontFacing&&abs(n.y)<.9) n=-n;
          float through=${sway ? 'pow(max(0.,dot(normalize(vP-cameraPosition),uDir)),3.)*.35' : '0.'};
          vec3 L=(c_amb*(.62+.28*n.y)+c_sun*(max(0.,dot(n,uDir))*.72*sunlit(vP,n)+through))*(1.-uNight*.42)+townLight(vP.xz,max(.25,vP.y-.8))*1.15; vec3 c=vC*L*1.12;
          ${isGlossy ? GLOSS : ''}${glows ? 'if(vK>.5) c=mix(c,vC*1.35,uNight);' : ''} gl_FragColor=vec4(haze(plain(c,n,vC,.35),vP),1.); }`,
    });

  /* Trees. kind 0 is bark, 1 a crown of leaves, and 2 to 3 a palm leaf, counting from its rib to its edge. */
  const foliage = new ShaderMaterial({
    uniforms,
    vertexColors: true,
    side: DoubleSide,
    vertexShader: /* glsl */ `attribute float kind; uniform float uRise,uT; varying vec3 vP,vNn,vC,vO; varying float vK; ${RISE}
      void main(){ float b; vec4 w=placed(b); vNn=turned(normal); vC=color*instanceColor; vO=position; vK=kind; float h=w.y-b; w.xz+=vec2(sin(uT*1.1+w.x*.35+w.z*.2),cos(uT*.9+w.z*.3))*h*h*.011; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec3 vP,vNn,vC,vO; varying float vK; ${NOISE} ${FOG} ${TOWN} ${PLAIN}
      void main(){ vec3 n=normalize(vNn); if(!gl_FrontFacing&&vK>1.5) n=-n; float close=1.-smoothstep(.012,.04,uPx); vec3 c=vC; float through=0.;
        vec3 V=normalize(cameraPosition-vP); float behind=pow(max(0.,dot(-V,uDir)),3.);
        if(vK>1.5){ // a palm leaf is a comb of narrow blades
          float edge=vK-2., along=length(vO.xz); if(close>.2&&edge>.22&&fract(along*21.-edge*1.6)>1.06-edge*.62) discard;
          c*=.8+.3*(1.-edge)+.16*step(.5,fract(along*21.-edge*1.6))*close; through=.3+behind*.6; n=normalize(n+vec3(0.,.5,0.)); }
        else if(vK>.5){ // clumps of leaves: light on top, deep shade between and underneath
          vec3 q=vO*vec3(1.,1.15,1.); float clump=vn(q.xz*5.3+q.y*4.1)*.6+vn(q.zy*9.7+q.x*7.3)*.4, leaf=vn(vP.xz*31.+vP.y*27.);
          n=normalize(n+(vec3(vn(q.xy*8.),vn(q.yz*8.+3.),vn(q.zx*8.+7.))-.5)*1.1*close); c*=mix(1.,.62+.62*clump,.35+.65*close)*(1.+.34*(leaf-.5)*close); c*=.72+.34*smoothstep(-.9,.8,normalize(vNn).y); through=.1+behind*.4; }
        else c*=.82+.3*vn(vec2(vO.x*9.+vO.z*9.,vO.y*13.))*close;
        float sun=sunlit(vP,n); vec3 L=(c_amb*(.6+.34*n.y)+c_sun*(max(0.,dot(n,uDir))*.8+through)*sun)*(1.-uNight*.42)+townLight(vP.xz,max(.25,vP.y-.8))*1.15;
        c*=L*1.12; gl_FragColor=vec4(haze(plain(c,n,vC,.35),vP),1.); }`,
  });

  /* Each building again, pressed flat onto the ground away from the sun. */
  const shadow = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthFunc: LessDepth,
    vertexShader: /* glsl */ `uniform float uRise; uniform vec3 uDir; varying vec3 vP;
      void main(){ vec4 w=instanceMatrix*vec4(position,1.); float b=instanceMatrix[3][1], h=(w.y-b)*uRise; w.xz-=uDir.xz/max(uDir.y,.34)*h; w.y=b+.2; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `${header} varying vec3 vP;
      void main(){ float far=smoothstep(uFogR.x,uFogR.y,distance(cameraPosition,vP))*uFogK; gl_FragColor=vec4(.05,.06,.14,.32*(1.-uNight*.6)*(1.-far)*(1.-uPlain*.7)); }`,
  });

  /* The same for trees: softer, and no darker where several overlap. */
  const treeShadow = shadow.clone();
  treeShadow.uniforms = uniforms;
  Object.assign(treeShadow, ONCE, { depthWrite: false });

  return {
    scenicGround: ground(SCENIC_GROUND),
    streetsGround: ground(STREETS_GROUND),
    building,
    interior,
    prop: prop(false),
    car: prop(true),
    /** Only the white parts take the paint, so windows, wheels and sails keep their own colour. */
    painted: prop(true, { onlyWhite: true }),
    /** Painted, with the shine of a car. */
    vehicle: prop(true, { onlyWhite: true, isGlossy: true }),
    /** The same for parked vehicles, whose lights are off. */
    still: prop(true, { onlyWhite: true, glows: false, isGlossy: true }),
    tree: foliage,
    shadow,
    treeShadow,
  };
}
export type Materials = ReturnType<typeof createMaterials>;
