import { FIELD } from '../../domain/fields';
import { BOUNDS, BOUNDS_HEIGHT, BOUNDS_WIDTH, STREAM_REACH } from '../../domain/landform';

/* Pieces of GLSL shared between materials. */

export const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.55+vn(p*2.13+3.1)*.29+vn(p*4.7+9.2)*.16; }`;
export const FOG = /* glsl */ `
vec3 haze(vec3 c, vec3 p){ float d=distance(cameraPosition,p); float t=smoothstep(uFogR.x,uFogR.y,d)*uFogK;
  // a little sunlight in the middle distance, so sea and sky don't blend to grey
  return mix(c,uFogC,t)+c_sun*vec3(.46,.2,.17)*t*(1.-t)*(1.-uNight); }`;
/**
 * The light a town gives off at night, so streets and walls are never lit by the moon alone: warm from lamps and
 * windows, and pink, teal and violet where the nights are lively. It fades out with height and with distance,
 * where the points of light in the ground shader take over. Needs NOISE before it.
 */
export const TOWN = /* glsl */ `
float nightFall(){ return pow(uNight,1.4)*(1.-smoothstep(.17,.44,uPx)); }
vec3 neonAt(vec2 p){ vec3 c=mix(vec3(1.,.24,.58),vec3(.16,.8,1.),smoothstep(.4,.6,vn(p*.31+3.))); return mix(c,vec3(.6,.3,1.),smoothstep(.55,.75,vn(p*.23+31.))); }
// how built-up a spot is, and how lively: downtown and the beachfront are, the suburbs aren't
vec2 townAt(vec2 p){ vec2 uv=(p-uFrom)/uSize; vec4 c=texture2D(uCoverA,uv,1.2); float sand=texture2D(uCoverB,uv,3.2).b;
  float wide=texture2D(uCoverA,uv,3.8).b, built=smoothstep(.04,.5,max(c.b,wide*.85)); return vec2(built,clamp(smoothstep(.1,.4,c.a)+sand*2.6,0.,1.)*built*smoothstep(.1,.36,wide)); }
vec3 townLight(vec2 p, float up){ float k=nightFall(); if(k<.01) return vec3(0.); vec2 t=townAt(p); float low=exp(-max(0.,up)*2.1);
  return k*(vec3(.05,.07,.12)+vec3(.02,.01,.02)*t.x+vec3(1.,.64,.34)*t.x*(.035+.34*low)+neonAt(p)*t.y*(.05+.26*low)); }`;
/** Tarmac with grain, long worn streaks and old repairs. Needs NOISE before it. */
export const TARMAC = /* glsl */ `
vec3 tarmac(vec2 p, float px){ float tiny=1.-smoothstep(.005,.02,px);
  float grain=vn(p*47.)*.5+vn(mat2(.8,.6,-.6,.8)*p*91.)*.5, patchy=vn(p*.7+3.)*.6+vn(p*2.1)*.4;
  return c_asph*(.91+.13*patchy+.2*(grain-.5)*tiny); }
vec3 farRoad(){ return mix(c_road*.92,c_asph*1.25,.26); }`;
/** The sky, used both for the backdrop and for what the water reflects. */
export const SKY = /* glsl */ `
vec3 skyAt(vec3 r){ float h=max(r.y,0.); vec3 c=mix(uFogC,c_sky,pow(smoothstep(0.,.62,h),.7));
  float s=max(dot(normalize(r),uDir),0.); c+=c_sun*(pow(s,7.)*.28+pow(s,60.)*.35)*(1.-uNight*.65);
  return c; }`;
/** Noise with its slope, for waves and fine relief. */
export const WAVES = /* glsl */ `
vec3 vnd(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.);
  float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),d=h21(i+vec2(1,1)),k=a-b-c+d;
  return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y, du*vec2(b-a+k*u.y,c-a+k*u.x)); }
vec2 swell(vec2 p,float t,float px){ vec2 g=vec2(0.); float f=.34,a=.2,s=.55; mat2 m=mat2(.8,.6,-.6,.8),r=mat2(1.);
  for(int i=0;i<OCT;i++){ float w=1.-smoothstep(.12,.5,f*px); vec3 n=vnd(r*p*f+vec2(t*s,t*s*.4)); g+=w*a*(n.yz*r); f*=2.17; a*=.72; s*=1.25; r=m*r; }
  return g; }`;

const f = (n: number) => n.toFixed(4);
const FIELD_TURN = `mat2(${f(Math.cos(FIELD.turn))},${f(-Math.sin(FIELD.turn))},${f(Math.sin(FIELD.turn))},${f(Math.cos(FIELD.turn))})`;
/** The same brick pattern as domain/fields.ts, plus the streams baked into uUrban. */
const COUNTRY = /* glsl */ `
vec2 toUv(vec2 p){ return (p-vec2(${f(BOUNDS.x0)},${f(BOUNDS.y0)}))/vec2(${f(BOUNDS_WIDTH)},${f(BOUNDS_HEIGHT)}); }
// farmed (0 or 1), distance to the hedge, and two steady random numbers for the field
vec4 fieldAt(vec2 p, out vec2 w){ const vec2 S=vec2(${f(FIELD.width)},${f(FIELD.depth)}); const mat2 T=${FIELD_TURN}; w=T*p;
  float row=floor(w.y/S.y), off=mod(row,2.)*S.x*.5; vec2 id=vec2(floor((w.x+off)/S.x),row), q=vec2(w.x+off,w.y)-id*S;
  vec2 c=(id+.5)*S-vec2(off,0.); vec2 m=min(q,S-q);
  return vec4(step(.45,texture2D(uCover,toUv(c*T)).b),min(m.x,m.y),h21(id+3.7),h21(id*1.7+9.1)); }
float streamAt(vec3 u){ return (u.g-.5)*${f(STREAM_REACH * 2)}; }`;

export const GROUND_VERTEX = /* glsl */ `
varying vec3 vP; varying vec3 vNn;
void main(){ vNn=normal; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

/** Water with waves, reflections and surf. Needs NOISE, WAVES and SKY before it. */
export const WATER = /* glsl */ `
float surf(float v,float w,float a){ return 1.-smoothstep(w-a,w+a,abs(v)); }
// 0 for the clear, shallow sea, 1 for ponds and canals: still, dark and green, with nothing to see at the bottom
float gMurk=0.;
vec3 water(vec2 p,float dep,float n,float px,float far){
  vec3 thin=mix(c_shallow,mix(c_wet,c_mid,.35)*.82,gMurk), middle=mix(c_mid,mix(c_wet,c_mid,.5)*.68,gMurk), full=mix(c_deep,mix(c_forest,c_mid,.5)*.66,gMurk);
  float q=max(0.,dep+(n-.5)*7.*smoothstep(1.,8.,dep));
  vec3 V=normalize(cameraPosition-vP); float low=px/max(.1,V.y*V.y); // waves blur sooner when seen at a low angle
  vec2 g=swell(p,uT,low)*(1.-.62*gMurk); vec3 N=normalize(vec3(-g.x,1.,-g.y));
  // what you see through the surface
  vec3 T=exp(-q*vec3(.46,.15,.12)); vec3 bed=mix(c_sand,c_wet*.6,gMurk)*(.82+.16*n);
  #ifdef RICH
  float c1=vnd(p*1.15+g*1.6+vec2(uT*.16,0.)).x, c2=vnd(p*1.55-g*1.3-vec2(0.,uT*.19)).x;
  bed+=(1.-gMurk)*c_sun*pow(1.-abs(c1-c2),9.)*.42*(1.-smoothstep(.05,.22,px));
  #endif
  vec3 body=mix(mix(thin,middle,smoothstep(.6,7.-4.*gMurk,q)),full,smoothstep(6.-5.*gMurk,38.-32.*gMurk,q));
  vec3 col=mix(body,bed*mix(vec3(1.),c_shallow,.45),T*(.8-.6*gMurk));
  col*=.96+.5*g.x*(1.-far);
  // what the surface reflects
  float cosV=max(dot(N,V),0.), F=.02+.98*pow(1.-cosV,5.); vec3 R=reflect(-V,N); R.y=abs(R.y);
  col=col*(1.-F*.62)+skyAt(R)*(F*.8+gMurk*(.1+.5*g.x)); // keeps the sea's colour where a plain blend would turn it grey
  float s=max(dot(R,uDir),0.); col+=c_sun*(pow(s,260.)*1.5+pow(s,34.)*.2)*(1.-uNight*.35)*(1.-far*(.5+.42*uNight));
  // surf that rolls in and breaks up
  float t=uT*.55+n*11., br=vn(p*2.6+vec2(uT*.3,-uT*.2))*.65+vn(p*6.5-uT*.4)*.35, near=1.-smoothstep(.12,.5,px);
  float w1=surf(dep-(.35+.3*sin(t)),.2,.16), w2=surf(dep-(1.5+.55*sin(t*.8+2.)),.16,.15)*step(.46,br);
  col=mix(col,vec3(1.,.99,.96)*mix(1.,.5,uNight),clamp(w1*(.35+.75*br)+w2*.6,0.,.92)*near);
  return col; }`;

/** Land, sea and roads as they might look from the air. */
export const SCENIC_GROUND = /* glsl */ `
uniform sampler2D uField,uLines,uCover,uUrban; uniform float uD; varying vec3 vP; varying vec3 vNn; ${NOISE} ${WAVES} ${FOG} ${SKY} ${COUNTRY}
      float band(float v,float w,float a){ return 1.-smoothstep(w-a,w+a,abs(v)); }
      float under(float v,float w,float a){ return 1.-smoothstep(w-a,w+a,v); }
      ${WATER}
      void main(){
        vec2 p=vP.xz; vec2 uv=(p-vec2(${BOUNDS.x0.toFixed(1)},${BOUNDS.y0.toFixed(1)}))/vec2(${BOUNDS_WIDTH.toFixed(1)},${BOUNDS_HEIGHT.toFixed(1)});
        vec4 f=texture2D(uField,uv); vec3 sg=abs(texture2D(uLines,uv).rgb);
        // the signed copy is exact near a road; away from one, keep the plain distance
        vec3 rd=mix(f.gba,sg,step(f.gba,vec3(2.2))*step(sg,f.gba+.05)); rd=mix(rd,f.gba,step(vec3(TEXEL),f.gba-sg)*step(vec3(1.6),f.gba)); f.gba=rd;
        float px=uPx*distance(cameraPosition,vP)/uD, far=smoothstep(.25,1.1,px), d=f.r, aa=max(fwidth(d),.02);
        float n=fb(p*.11);
        float cloud=smoothstep(.52,.78,vn(p*.0062+vec2(uT*.006,uT*.002))*.7+vn(p*.017-uT*.004)*.3)*.17*(1.-uNight*.8);
        vec3 col=vec3(0.);
        if(d<aa) col=water(p,-d,n,px,far);
        if(d>-aa){
          vec4 cv=texture2D(uCover,uv); vec3 ur=texture2D(uUrban,uv).rgb; float ub=ur.r, n2=fb(p*.62+20.), near=1.-smoothstep(.1,.34,px);
          vec3 N=normalize(vNn);
          #ifdef RICH
          // fine relief: tufts and stones up close, broad unevenness further out
          vec3 r1=vnd(p*2.7), r2=vnd(p*9.5); vec2 rough=(r1.yz*.3+r2.yz*.16)*near+vnd(p*.35).yz*.05;
          N=normalize(N+vec3(-rough.x,0.,-rough.y)*(1.-smoothstep(.16,.28,ub)*.85));
          #endif
          // meadow, scrub and bare patches, so open country isn't one flat green
          float lie=fb(p*.034+3.), tuft=vn(p*.55); vec3 scrub=mix(c_grass,c_forest,.34), straw=mix(c_grass,c_farm,.4);
          vec3 g=mix(c_grass,c_grass*.84,n2); g=mix(g,scrub,smoothstep(.5,.66,lie)*(.55+.45*tuft)); g=mix(g,straw,smoothstep(.46,.3,lie)*.75);
          g=mix(g,mix(c_rock,c_sand,.35),smoothstep(.7,.84,vn(p*.21+40.)*.7+n2*.3)*.5); g*=.94+.12*vn(p*3.1)*near;
          // farmland: each field grows one thing, in rows, behind a hedge
          vec2 fw; vec4 fd=fieldAt(p,fw); float kind=fd.z, farmed=fd.x*(1.-smoothstep(.3,.5,cv.r))*smoothstep(2.6,4.,d);
          vec3 crop=kind<.24?c_farm:kind<.44?mix(c_farm,c_grass,.6):kind<.64?mix(c_grass,c_forest,.42):kind<.8?mix(c_rock,c_farm,.28)*.84:c_grass*1.05;
          float across=fd.w>.5?fw.x:fw.y, rows=(.5+.5*sin(across*8.5))*(1.-smoothstep(.1,.36,px))+(.5+.5*sin(across*2.1))*.5*(1.-smoothstep(.4,1.2,px));
          crop*=(.92+.16*fd.w)*(1.-.2*rows*step(kind,.8)); crop=mix(crop,c_rock*.9,band(fd.y-.62,.16,max(.06,px*.5))*.45*(1.-smoothstep(.3,.8,px)));
          crop=mix(crop,c_forest*.92,under(fd.y,max(.3,px*.45),max(.1,px*.5))*.7); g=mix(g,crop,farmed);
          g=mix(g,c_wet*(.9+.2*n2),smoothstep(.3,.6,cv.r));
          float pm=fb(p*vec2(.085,.12)+5.), pond=smoothstep(.60,.64,pm)*smoothstep(.45,.7,cv.r)*smoothstep(3.,8.,d)*(1.-smoothstep(.1,.3,ub));
          g=mix(g,c_forest*(.86+.3*n2),smoothstep(.35,.65,cv.g));
          g=mix(g,mix(c_sand,c_rock,.4),smoothstep(.5,.85,cv.a)*.8);
          g=mix(g,c_rock*(.9+.2*n2),smoothstep(.2,.5,1.-N.y+n2*.15-.05)*smoothstep(9.,24.,vP.y));
          // streams, with darker, wetter banks
          float sd=abs(streamAt(ur))+(n2-.5)*.5, run=smoothstep(.15,.75,ur.b)*smoothstep(0.,1.5,d), sw0=mix(.15,.62,run), swide=max(sw0,px*.55)*step(.02,run);
          float river=under(sd,swide,max(.1,px*.5))*smoothstep(.02,.2,run); g=mix(g,mix(c_wet,c_forest,.4),under(sd,sw0+1.5,.9)*run*.65);
          float beach=1.-smoothstep(1.2+n*1.7,2.5+n*1.9,d); g=mix(g,c_sand*(.95+.08*n2),beach*(1.-smoothstep(.4,.7,cv.r)*.75));
          g*=1.-.26*under(d,.5+.25*sin(uT*.55+n*11.),.2)*near;
          float town=smoothstep(.16,.28,ub)*smoothstep(.8,1.8,d); g=mix(g,c_city*(.95+.08*n2),town*.9);
          // city blocks: every fourth street is an avenue
          vec2 cellp=floor(p/6.+.5), q=abs(fract(p/6.+.5)-.5)*6.; vec2 av=step(mod(cellp,4.),vec2(.5));
          vec2 wd=mix(vec2(.36),vec2(.62),av), e=q-wd; float st=min(e.x,e.y), sw=px*.6, city=town*(1.-smoothstep(.45,1.3,px));
          float street=(1.-smoothstep(-sw,sw*.4,st))*city;
          float curb=band(st-.11,.1,max(.02,px*.5))*city*near;
          float dash=(band(q.x,.022,px*.5)*av.x*step(wd.y,q.y)+band(q.y,.022,px*.5)*av.y*step(wd.x,q.x))*city*near;
          float zeb=(step(abs(e.y-.16),.1)*step(q.x,wd.x)*step(.5,fract(p.x*5.))+step(abs(e.x-.16),.1)*step(q.y,wd.y)*step(.5,fract(p.y*5.)))*city*(1.-smoothstep(.02,.05,px));
          // the planned road network
          float wh=max(1.,px*1.35), wm=max(.5,px*.85), wl=max(.24,px*.5);
          float hi=under(f.g,wh,px*.6), ma=under(f.b,wm,px*.6), la=under(f.a,wl,px*.6);
          vec3 asph=c_asph*(.94+.1*vn(p*7.)*near), paint=c_road*mix(1.,.55,uNight);
          vec3 L=c_amb*(.72+.2*N.y)+c_sun*max(0.,dot(N,uDir))*.74; L*=1.-cloud;
          g=mix(g,mix(c_road*.82,c_asph*.96,near),street*.9); g=mix(g,c_road*.86,curb*.6); g=mix(g,c_hw,dash*.8); g=mix(g,c_road,zeb*.75);
          g=mix(g,mix(c_road*.86,mix(c_rock,c_sand,.45),near),la*.9);
          g=mix(g,g*.62,under(f.b,wm+max(.12,px),px*.7)*(1.-ma)*.5);
          g=mix(g,mix(c_road*.97,asph,near),ma);
          g=mix(g,paint,(band(f.b,.025,px*.5)+band(f.b-.42,.02,px*.5))*near*ma*.85);
          g=mix(g,g*.5,under(f.g,wh+max(.16,px*1.1),px*.8)*(1.-hi)*.6);
          g=mix(g,mix(c_hw,asph,near),hi);
          float med=band(f.g,.1,max(.02,px*.5)); g=mix(g,mix(c_hw,c_forest*1.05,near),med*hi);
          g=mix(g,paint,(band(f.g-.9,.025,px*.5)+band(f.g-.17,.02,px*.5))*near*hi*.9);
          g=mix(g,paint,band(f.g-.53,.018,px*.5)*near*hi*.5);
          g*=mix(L*1.12,vec3(dot(L,vec3(.33)))*1.2,(hi+ma)*.4);
          float still=max(pond*.8,river*.94)*(1.-max(hi,max(ma,la*.92)));
          if(still>.01) g=mix(g,water(p,river*.94>pond*.8?1.1+max(0.,swide-sd)*4.:(pm-.565)*90.,n,px,far)*.9,still);
          g+=c_hw*uNight*(town*.05+street*.15+hi*.16+ma*.08+smoothstep(4.5,0.,f.g)*.1);
          g=mix(g,vec3(dot(g,vec3(.35,.5,.15)))*vec3(.9,.94,1.02),uFocus*.3);
          col=mix(col,g,smoothstep(-aa,aa,d));
        }
        gl_FragColor=vec4(haze(col,vP),1.);
      }`;

/** The same land as a clean street map: flat colours, with roads drawn by importance. */
export const STREETS_GROUND = /* glsl */ `
uniform sampler2D uField,uLines,uCover,uUrban; uniform float uD; varying vec3 vP; varying vec3 vNn; ${NOISE} ${FOG} ${COUNTRY}
float under(float v,float w,float a){ return 1.-smoothstep(w-a,w+a,v); }
void main(){
        vec2 p=vP.xz; vec2 uv=(p-vec2(${BOUNDS.x0.toFixed(1)},${BOUNDS.y0.toFixed(1)}))/vec2(${BOUNDS_WIDTH.toFixed(1)},${BOUNDS_HEIGHT.toFixed(1)});
        vec4 f=texture2D(uField,uv); vec3 sg=abs(texture2D(uLines,uv).rgb);
        // the signed copy is exact near a road; away from one, keep the plain distance
        vec3 rd=mix(f.gba,sg,step(f.gba,vec3(2.2))*step(sg,f.gba+.05)); rd=mix(rd,f.gba,step(vec3(TEXEL),f.gba-sg)*step(vec3(1.6),f.gba)); f.gba=rd;
        float px=uPx*distance(cameraPosition,vP)/uD, d=f.r, aa=max(fwidth(d),.02), e=px*.6;
        vec4 cv=texture2D(uCover,uv); vec3 ur=texture2D(uUrban,uv).rgb; float ub=ur.r; vec2 fw; vec4 fd=fieldAt(p,fw);
        vec3 sea=mix(c_shallow,c_mid,smoothstep(0.,5.,-d)); sea=mix(sea,c_deep,smoothstep(8.,36.,-d));
        vec3 g=c_grass; g=mix(g,mix(c_farm,c_wet,fd.z*.6),fd.x*(1.-.35*under(fd.y,max(.14,px*.5),e))); g=mix(g,c_wet,smoothstep(.42,.5,cv.r)); g=mix(g,c_forest,smoothstep(.45,.53,cv.g));
        g*=.93+.1*dot(normalize(vNn),uDir);
        g=mix(g,c_sand,(1.-smoothstep(1.5,1.9,d))*(1.-smoothstep(.4,.5,cv.r)));
        float run=smoothstep(.15,.75,ur.b); g=mix(g,c_mid,under(abs(streamAt(ur)),max(.5*run,px*.6)*step(.05,run),e)*smoothstep(.02,.2,run)*smoothstep(0.,1.,d));
        float town=smoothstep(.18,.2,ub)*smoothstep(1.,1.4,d); g=mix(g,c_city,town);
        vec2 n=floor(p/6.+.5), q=abs(fract(p/6.+.5)-.5)*6., av=step(mod(n,4.),vec2(.5)), s=q-mix(vec2(.36),vec2(.6),av);
        float st=min(s.x,s.y), city=town*(1.-smoothstep(.5,1.1,px));
        g=mix(g,c_asph,under(st,px*.9,e)*city*(1.-smoothstep(.1,.3,px))); g=mix(g,c_road,under(st,0.,e)*city);
        float wl=max(.22,px*.8), wm=max(.5,px*1.6), wh=max(.95,px*2.4), edge=max(.05,px);
        g=mix(g,c_rock,under(f.a,wl+edge*.8,e)*.7); g=mix(g,c_road,under(f.a,wl,e));
        g=mix(g,c_rock,under(f.b,wm+edge,e)); g=mix(g,c_road,under(f.b,wm,e));
        g=mix(g,c_hw*.8,under(f.g,wh+edge,e)); g=mix(g,c_hw,under(f.g,wh,e));
        vec3 col=mix(sea,g,smoothstep(-aa,aa,d)); col=mix(col,c_mid*.86,(1.-smoothstep(px*.5,px*1.4,abs(d)))*.6);
        gl_FragColor=vec4(haze(col,vP),1.);
}`;
