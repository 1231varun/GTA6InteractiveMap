import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector2, Vector4, type WebGLRenderer,
} from 'three'; // prettier-ignore
import { OPEN_WATER } from '../../data/landmark-sites';
import { STATE_SCALE, stateFrame } from '../../domain/state-frame';
import { EDGE_STEP, SHORE_STEP, TILE, type SurveyInfo } from '../../domain/survey-format';
import type { Halves } from '../world/prepare';
import type { WorldStream } from '../world/world-loader';
import type { Quality } from './quality';
import { FOG, GROUND_VERTEX, NOISE, SKY, TARMAC, TOWN, WATER, WAVES } from './shaders';
import type { SharedUniforms } from './uniforms';

const PARALLEL = 6;
const UPLOADS_PER_FRAME = 2;

function texture(data: Uint8Array, width: number, height: number, hasMipmaps = false) {
  const t = new DataTexture(data, width, height, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = hasMipmaps ? LinearMipmapLinearFilter : LinearFilter;
  t.generateMipmaps = hasMipmaps;
  t.anisotropy = hasMipmaps ? 8 : 1;
  t.needsUpdate = true;
  return t;
}

/** Lets go of a picture once the graphics card has it. Phones run short of memory otherwise. */
function keepPictureOnCard(t: DataTexture) {
  t.onUpdate = () => {
    t.source.data = { width: t.image.width, height: t.image.height, data: null };
    t.onUpdate = null;
  };
  return t;
}
/** An empty picture that only ever exists on the graphics card. */
function emptyPicture(size: number) {
  const t = new DataTexture(null, size, size, RGBAFormat);
  t.magFilter = t.minFilter = LinearFilter;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
}

/** How long to leave a tile that didn't arrive, in milliseconds. */
const TRY_AGAIN_AFTER = 10_000;

/** One level of sharper detail, kept around wherever the camera is looking. */
class Window {
  readonly uniforms: Record<string, { value: unknown }>;
  private readonly pictures: [DataTexture, DataTexture];
  private readonly ready: DataTexture;
  private readonly slots: string[];
  private readonly wanted = new Vector4();
  private readonly known: ReadonlySet<string>;
  /** Tiles that didn't arrive, and when to ask for them again. */
  private readonly missing = new Map<string, number>();
  private static readonly sea = new Uint8Array(TILE * TILE * 4);
  private readonly loading = new Set<string>();
  private arrived: { key: string; halves: Halves }[] = [];
  /** Width of a tile, in map units. */
  private readonly tile: number;

  constructor(
    name: string,
    private readonly level: { name: string; cell: number; tiles: string[] },
    private readonly origin: Vector2,
    scale: number,
    /** How many tiles the square is wide. */
    private readonly across: number,
    private readonly source: WorldStream,
    private readonly onChange: () => void,
  ) {
    const size = across * TILE;
    this.ready = new DataTexture(new Uint8Array(across * across * 4), across, across, RGBAFormat);
    this.slots = new Array<string>(across * across).fill('');
    this.tile = level.cell * TILE * scale;
    this.known = new Set(level.tiles);
    this.pictures = [emptyPicture(size), emptyPicture(size)];
    this.ready.magFilter = this.ready.minFilter = NearestFilter;
    this.ready.wrapS = this.ready.wrapT = RepeatWrapping;
    this.ready.needsUpdate = true;
    this.uniforms = {
      [`u${name}A`]: { value: this.pictures[0] },
      [`u${name}B`]: { value: this.pictures[1] },
      [`u${name}Ready`]: { value: this.ready },
      // Middle of the square, half its width, and the width of a tile.
      [`u${name}At`]: { value: this.wanted },
    };
  }

  update(renderer: WebGLRenderer, x: number, y: number, isUseful: boolean) {
    const { across: ACROSS } = this;
    this.wanted.z = isUseful ? (ACROSS / 2) * this.tile : 0;
    this.wanted.w = this.tile;
    if (!isUseful) return;
    for (const { key, halves } of this.arrived.splice(0, UPLOADS_PER_FRAME))
      this.place(renderer, key, halves);
    const [ci, cj] = [
      Math.round((x - this.origin.x) / this.tile),
      Math.round((y - this.origin.y) / this.tile),
    ];
    this.wanted.x = this.origin.x + ci * this.tile;
    this.wanted.y = this.origin.y + cj * this.tile;
    const near: { key: string; far: number }[] = [];
    for (let j = cj - ACROSS / 2; j < cj + ACROSS / 2; j++)
      for (let i = ci - ACROSS / 2; i < ci + ACROSS / 2; i++) {
        const key = `${i},${j}`;
        const slot = this.slotOf(i, j);
        if (this.slots[slot] === key) continue;
        // Whatever was here belongs to somewhere else now.
        if (this.slots[slot]) this.mark(slot, '');
        if (this.loading.has(key) || this.arrived.some((a) => a.key === key)) continue;
        if (!this.known.has(key)) {
          this.arrived.push({ key, halves: [Window.sea, Window.sea] });
          continue;
        }
        if ((this.missing.get(key) ?? 0) > performance.now()) continue;
        near.push({ key, far: Math.hypot(i + 0.5 - ci, j + 0.5 - cj) });
      }
    near.sort((a, b) => a.far - b.far);
    for (const { key } of near.slice(0, PARALLEL - this.loading.size)) void this.load(key);
    if (this.arrived.length) this.onChange();
  }

  private slotOf(i: number, j: number) {
    const n = this.across;
    return (((j % n) + n) % n) * n + (((i % n) + n) % n);
  }
  private mark(slot: number, key: string) {
    this.slots[slot] = key;
    (this.ready.image.data as Uint8Array)[slot * 4] = key ? 255 : 0;
    this.ready.needsUpdate = true;
  }
  private async load(key: string) {
    this.loading.add(key);
    const data = await this.source.tile(this.level.name, key);
    this.loading.delete(key);
    if (data) this.arrived.push({ key, halves: data });
    else this.missing.set(key, performance.now() + TRY_AGAIN_AFTER);
    this.onChange();
  }
  private place(renderer: WebGLRenderer, key: string, halves: Halves) {
    const [i, j] = key.split(',').map(Number);
    const slot = this.slotOf(i, j);
    const at = new Vector2((slot % this.across) * TILE, Math.floor(slot / this.across) * TILE);
    halves.forEach((half, k) => {
      const piece = texture(half, TILE, TILE);
      renderer.copyTextureToTexture(piece, this.pictures[k], null, at);
      piece.dispose();
    });
    this.mark(slot, key);
  }
}

const f = (n: number) => n.toFixed(5);

/** Looks up the sharpest picture that has arrived for a spot. Distances come out in map units. */
const SURFACE = (scale: number, across: number) => /* glsl */ `
uniform sampler2D uBaseA,uBaseB,uMiddleA,uMiddleB,uMiddleReady,uNearA,uNearB,uNearReady,uCloseA,uCloseB,uCloseReady;
uniform vec4 uMiddleAt,uNearAt,uCloseAt;
float gShore; // from the state-wide picture, where jetties and posts have been taken out
bool sharper(vec2 p, vec4 at, sampler2D ready, out vec2 uv){ if(at.z<=0.) return false; vec2 off=abs(p-at.xy); uv=(p-uFrom)/(at.w*${f(across)});
  if(max(off.x,off.y)>at.z-at.w*.02) return false; return texture2D(ready,(floor(uv*${f(across)})+.5)/${f(across)}).r>.5; }
void surfaceAt(vec2 p, vec2 uv, out vec4 a, out vec4 b){ vec2 t;
  // Read first and outside any branch, so the graphics card can tell how far apart pixels are.
  a=texture2D(uBaseA,uv); b=texture2D(uBaseB,uv);
  gShore=(a.r*255.-128.)*${f(SHORE_STEP * scale)};
  if(sharper(p,uCloseAt,uCloseReady,t)){ a=texture2D(uCloseA,t); b=texture2D(uCloseB,t); }
  else if(sharper(p,uNearAt,uNearReady,t)){ a=texture2D(uNearA,t); b=texture2D(uNearB,t); }
  else if(sharper(p,uMiddleAt,uMiddleReady,t)){ a=texture2D(uMiddleA,t); b=texture2D(uMiddleB,t); }
  a=(a*255.-128.)*vec4(${f(SHORE_STEP * scale)},${f(EDGE_STEP * scale)},${f(EDGE_STEP * scale)},${f(EDGE_STEP * scale)}); b=(b*255.-128.)*${f(EDGE_STEP * scale)}; }
// as far from any edge as the layers can say
const float NOTHING=${f(-128 * EDGE_STEP * scale)};
float openWater(vec2 p){ return ${OPEN_WATER.filter((o) => !o.keepsPier)
  .map(({ game, reach }) => {
    const [x, y] = stateFrame.toMap(game);
    const r = reach * scale;
    return `(1.-smoothstep(${f(r * 0.85)},${f(r)},distance(p,vec2(${f(x)},${f(y)}))))`;
  })
  .join('+')}; }
float band(float v,float w,float a){ return 1.-smoothstep(w-a,w+a,abs(v)); }
float over(float v,float a){ return smoothstep(-a,a,v); }`;

/**
 * The towns as they look from high up at night: strings of lamps along the streets, thousands of windows, and
 * the glow above them that spills over the water. Street lamps and windows of their own take over close by.
 */
const CITY_LIGHTS = /* glsl */ `
vec3 lampColour(float h, float lively){ vec3 c=mix(vec3(1.,.62,.27),vec3(1.,.83,.56),smoothstep(.2,.62,h)); c=mix(c,vec3(.78,.88,1.),step(.82,h));
  vec3 neon=h<.94?vec3(1.,.3,.62):h<.97?vec3(.25,.9,1.):vec3(.68,.4,1.); return mix(c,neon,step(.9,h)*lively); }
// one layer of points, each fixed to its own spot on the ground
vec3 points(vec2 p, float s, float density, float lively){ vec2 q=p/s, id=floor(q); vec3 sum=vec3(0.);
  float a=h21(id+.37), b=h21(id.yx*1.31+4.1), c=h21(id*.73+19.7); vec2 at=vec2(.25)+.5*vec2(a,b); float r=length(fract(q)-at);
  float lit=step(1.-density,c), power=.25+.75*pow(h21(id*1.9+2.),3.); sum+=lampColour(fract(c*57.),lively)*lit*power*(smoothstep(.34,.0,r)+.25*smoothstep(.5,.0,r)); return sum; }
vec3 cityLights(vec2 p, vec2 uv, float px, float road, float hwy, vec4 cover, float isWater){
  float night=pow(uNight,1.4), far=smoothstep(.1,.36,px); if(night<.01||far<.01) return vec3(0.);
  float town=cover.b, tall=cover.a, around=texture2D(uCoverA,uv,2.6).b, dome=texture2D(uCoverA,uv,4.6).b, beach=texture2D(uCoverB,uv,2.5).b;
  float onStreet=smoothstep(-px*1.1-.1,.05,road), onHighway=smoothstep(-px*.4,.3,hwy);
  // runways are paved and wide, with no street lamps on them
  onStreet*=1.-smoothstep(1.,1.7,road);
  float density=clamp(town*(.12+.7*onStreet)+tall*.55+onHighway*.5,0.,.94)*(1.-isWater*(1.-onHighway)); float lively=clamp(tall*1.6+beach*2.,0.,1.);
  // the points keep their size on screen: one grid fades into the next as you zoom
  float level=log2(max(px,.04)/.04), k=floor(level), f=fract(level), s=.04*exp2(k)*3.1;
  vec3 sum=points(p,s,density,lively)*(1.-f)+points(p,s*2.,density,lively)*f; sum*=1.75+1.5*smoothstep(.15,.5,tall);
  sum+=vec3(1.,.63,.24)*onHighway*(.5+.5*vn(p*1.1))*.72+vec3(1.,.66,.34)*onStreet*town*.26;
  sum+=vec3(1.,.52,.28)*(around*around*.17+dome*.09)+vec3(.95,.3,.62)*lively*around*.12;
  return sum*night*far; }`;

const SCENIC = (scale: number, across: number) => /* glsl */ `
uniform float uD,uRise; varying vec3 vP; varying vec3 vNn; ${NOISE} ${WAVES} ${FOG} ${SKY} ${WATER} ${TARMAC} ${TOWN} ${SURFACE(scale, across)} ${CITY_LIGHTS}
void main(){
  vec2 p=vP.xz, uv=(p-uFrom)/uSize; vec4 A,B; surfaceAt(p,uv,A,B);
  bool outside=uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.;
  vec4 ca=texture2D(uCoverA,uv), cb=texture2D(uCoverB,uv); if(outside){ A=vec4(-9.); B=vec4(-9.); ca=vec4(0.); cb=vec4(0.,.8,0.,1.); }
  A.r=mix(A.r,min(A.r,gShore),1.-smoothstep(.03,.42,cb.g)); // platforms and posts in the sea aren't land
  float bare=openWater(p); A.gba=mix(A.gba,vec3(NOTHING),bare); B=mix(B,vec4(NOTHING),bare);
  float px=uPx*distance(cameraPosition,vP)/uD, far=smoothstep(.25,1.1,px), near=1.-smoothstep(.05,.2,px), d=A.r, aa=max(px*.6,.012);
  float road=A.g, hwy=A.b, paved=A.a, sand=B.r, house=B.g, rail=B.b, deck=B.b, lane=B.a;
  // Each surface works out only what it needs. Most of a city is road and paving, which need little.
  bool onRoad=road>aa*2.&&near>.5; float n=fb(p*.11), n2=onRoad?.5:fb(p*.62+20.), n3=near>0.?vn(p*3.1):.5;
  float cloud=uNight>.9?0.:smoothstep(.52,.78,vn(p*.0062+vec2(uT*.006,uT*.002))*.7+vn(p*.017-uT*.004)*.3)*.17*(1.-uNight*.8);
  vec3 N=normalize(vNn);
  #ifdef RICH
  float wild=1.-smoothstep(-.1,.15,max(paved,road)), tiny=1.-smoothstep(.006,.03,px);
  if(wild>.01&&d>-aa){ vec2 rough=vnd(p*.5).yz*.05; if(near>.01) rough+=vnd(p*4.1+n2*2.).yz*.07*near; if(tiny>.01) rough+=vnd(mat2(.8,.6,-.6,.8)*p*11.).yz*.06*tiny; N=normalize(N+vec3(-rough.x,0.,-rough.y)*wild); }
  #endif
  vec3 L=c_amb*(.72+.2*N.y)+c_sun*max(0.,dot(N,uDir))*.74*sunlit(vP,vec3(0.,1.,0.)); // slopes that face the sun stand out, so the hills can be read from far away
  L*=1.+clamp(dot(normalize(vNn).xz,normalize(uDir.xz))*1.25,-.4,.34)*(1.-uNight*.5); L*=1.-cloud;
  // at night the town lights its own streets: lamps along the roads, and shopfronts and neon at the foot of each building
  float fall=nightFall(); vec3 lit=vec3(0.); vec2 alive=vec2(0.);
  if(fall>.01){ alive=townAt(p); float byRoad=exp(-max(0.,-road-.05)*1.7)*alive.x, byHouse=exp(min(0.,house)*2.1)*alive.x; vec3 neon=neonAt(p);
    lit=fall*(vec3(.1,.14,.22)+vec3(1.,.6,.3)*byRoad*(.34+.5*vn(p*.8))+vec3(1.,.72,.42)*byHouse*.36+mix(neon*(.1+.8*byHouse),vec3(1.,.74,.5)*(.2+.5*byRoad),over(sand,.1))*alive.y); }
  // roads: pale from afar, so the network reads at a glance, and real tarmac closer in
  float close=1.-smoothstep(.09,.34,px); vec3 asph=close>.01&&max(max(road,hwy),rail)>-.2?tarmac(p,px):c_asph, light=farRoad();
  // sea, rivers, lakes and pools: how deep comes from how dark the survey saw the water
  float sea=smoothstep(.02,.95,cb.a)*30.; float deep=mix(min(-d*1.1,3.4),max(3.4,sea),smoothstep(1.6,4.2,-d)); 
  // a harbour wall drops straight into deep water, with no beach and no surf
  deep+=4.5*(1.-smoothstep(.04,.3,abs(paved-d)))*step(d,0.)*(1.-over(sand+.4,.2));
  // surf belongs on beaches; rivers and ponds lie still
  deep=max(deep,3.*(1.-over(sand+.5,.3))); if(outside) deep=24.7;
  vec3 col=vec3(0.);
  // ponds and canals are marked in the plan for the greens
  float natural=smoothstep(.82,.98,cb.g), green=clamp((cb.g-.431)*2.833,0.,1.); gMurk=natural;
  if(d<aa){ col=water(p,max(0.,deep),n,px,far);
    // at night pools are lit from within, and the bay holds long, broken reflections of the neon on its shores
    if(fall>.01){ vec3 V=normalize(cameraPosition-vP); vec2 across=normalize(vec2(viewMatrix[0][0],viewMatrix[2][0])+1e-5), to=vec2(-across.y,across.x), s=vec2(dot(p,across),dot(p,to)); if(dot(to,V.xz)<0.) to=-to; vec2 shore=townAt(p-to*2.2)+townAt(p-to*6.);
      float streak=smoothstep(.35,.85,vn(vec2(s.x*1.5,s.y*.16)))*(.4+.6*smoothstep(.3,.7,vn(vec2(s.x*1.1,s.y*3.2-uT*.7))));
      col+=fall*(neonAt(p*.6)*shore.y*.34+vec3(1.,.62,.34)*shore.x*.16)*streak*(1.-V.y*.6);
      col+=(1.-natural)*fall*vec3(.03,.3,.34)*alive.x*smoothstep(-2.2,-.1,d)*(1.-smoothstep(1.,4.,sea))*(1.-over(sand+.5,.3))*.55; col=mix(col,min(col,vec3(.62)),fall); }
    // piers and jetties sit on the water; a bridge only leaves its shadow
    float pier=over(deck,aa)*(1.-over(max(road,hwy)+.02,aa)), span=over(deck,aa)-pier;
    col=mix(col,mix(c_rock,c_road,.45)*(.9+.14*step(.5,fract((p.x+p.y)*3.))*near)*L,pier*.95);
    col=mix(col,mix(mix(c_hw,light,step(hwy,.0))*L,col*.5,smoothstep(.05,.3,uRise)),span*.9); }
  if(d>-aa){
    float town=over(paved,aa), steep=1.-normalize(vNn).y; vec3 g=c_grass;
    // open country
    if(town<.99&&!onRoad){
      float lie=fb(p*.05+3.); vec3 meadow=mix(c_grass,c_grass*.84,n2); meadow=mix(meadow,mix(c_grass,c_forest,.34),smoothstep(.5,.66,lie)*.6); meadow=mix(meadow,mix(c_grass,c_farm,.45),smoothstep(.46,.32,lie)*.6);
      g=meadow*(.93+.14*n3*near);
      g=mix(g,mix(c_grass,c_forest,.45)*(.96+.06*step(.5,fract((p.x*.8+p.y*.6)*.55))*near),cb.r*.95);
      float woods=smoothstep(.2,.7,ca.r+(n2-.5)*.4); if(woods>0.) g=mix(g,mix(c_forest,c_wet,.25*fb(p*.4+9.))*(.84+.32*n2),woods);
      // fields in rows, each with its own crop
      float farmed=smoothstep(.35,.6,ca.g); if(farmed>0.){
        vec2 q=mat2(.96,.28,-.28,.96)*p, id=floor(q/vec2(7.2,4.6)), m=fract(q/vec2(7.2,4.6)); float kind=h21(id+3.7), rows=(.5+.5*sin((kind>.5?q.x:q.y)*17.))*(1.-smoothstep(.05,.2,px));
        vec3 crop=kind<.3?c_farm:kind<.55?mix(c_farm,c_grass,.6):kind<.75?mix(c_grass,c_forest,.4):mix(c_rock,c_farm,.35)*.88; crop*=(.92+.16*h21(id*1.7))*(1.-.18*rows);
        float hedge=1.-smoothstep(.0,.05,min(min(m.x,1.-m.x)*1.5,min(m.y,1.-m.y))); crop=mix(crop,c_forest*.95,hedge*.6*(1.-smoothstep(.4,1.2,px))); g=mix(g,crop,farmed); }
      // high ground is bare stone: pale slabs with dark streaks where the rain runs down, and scrub in the cracks
      float bare=smoothstep(6.4,10.5,vP.y+(n2-.5)*3.5)*(1.-smoothstep(.25,.6,ca.r)), cliff=smoothstep(.07,.17,steep)*smoothstep(3.,7.,vP.y), rocky=max(bare,cliff*(1.-ca.r*.6));
      if(rocky>0.){
        vec2 grain=mat2(.83,.56,-.56,.83)*p; float bands=fb(vec2(grain.x*.22,grain.y*1.1+n*2.)), cracks=fb(vec2(grain.x*.5+8.,grain.y*2.6+n2*1.5)), fine=1.-smoothstep(.12,.5,px);
        vec3 stone=mix(vec3(.47,.46,.45),vec3(.68,.65,.61),smoothstep(.32,.7,bands*.65+n*.35)); stone*=1.-.3*smoothstep(.56,.72,cracks)*(.35+.65*fine); stone*=.93+.14*vn(p*7.)*near;
        float scrub=smoothstep(.54,.62,fb(p*.34+31.))*(1.-smoothstep(.1,.2,steep)); g=mix(g,mix(stone,mix(c_grass,c_forest,.55)*.92,scrub*.85),rocky); } }
    // shores: sand where the survey saw sand, a damp edge elsewhere
    g=mix(g,c_sand*(.94+.1*n2)*(1.+.025*sin(p.x*1.3+p.y*2.9+n*14.)*near),over(sand+(n3-.5)*.03,max(aa,.04)));
    g=mix(g,g*vec3(1.16,1.,.74),over(sand,.1)*fall); // moonlit sand stays the colour of sand
    g=mix(g,mix(c_sand,c_wet,.5),(1.-smoothstep(.0,.16,d))*.55*(1.-over(paved,aa)));
    g*=1.-.22*(1.-smoothstep(.0,.3+.1*sin(uT*.55+n*11.),d))*(1.-over(paved,aa));
    // towns: paving, a kerb beside the road, and soft shade at the foot of each building
    vec3 grey=vec3(dot(c_city,vec3(.35,.45,.2))); vec3 slab=mix(mix(c_city,grey,.42),c_asph,.16)*(.95+.08*n2); slab*=1.-.05*step(.93,max(fract(p.x*2.2),fract(p.y*2.2)))*near; g=mix(g,slab,town);
    g*=1.-.24*(1.-smoothstep(.0,.16,-house))*step(house,aa)*(1.-smoothstep(.2,.6,px)); g=mix(g,slab*.8,over(house,aa)*.25);
    // a town's open ground: a pavement beside the road, then lawn, unless the buildings stand too close together for it
    slab*=.95+.1*vn(p*.23+7.); g=mix(g,slab,town*step(-house,2.2)*.5);
    float byHighway=smoothstep(-.75,-.35,hwy), walk=mix(.23,.05,byHighway);
    if(town>.01&&road<.02){
      float wide=px*.8, free=smoothstep(walk-wide*.5,walk+.015+wide,-road)*smoothstep(.02,.045+wide,-lane)*smoothstep(.045,.075+wide,-house)*step(rail,-.02), ragged=(n2-.5)*.34+(vn(p*.31+50.)-.5)*.3;
      float lawn=smoothstep(.47,.53,green+ragged*(1.-smoothstep(.75,.95,green)))*free; float stripes=.975+.05*step(.5,fract(dot(p,vec2(.34,.2))));
      g=mix(g,mix(mix(c_grass,c_forest,.42),c_farm,.1)*(.88+.14*n2+.1*(n3-.5)*near)*mix(1.,stripes,near),lawn*town); }
    // reeds and wet earth around a pond
    g=mix(g,mix(c_forest,c_wet,.45)*(.72+.3*n3),(1.-smoothstep(.03,.1+.06*n3,d))*natural*(1.-over(road,aa)));
    float line=over(road,aa+px*.15), isHwy=over(hwy+px*.5,aa+px*.35);
    // a kerb in town, with the gutter's shadow inside it, and a gravel shoulder in the country
    g=mix(g,mix(c_rock,c_sand,.4)*(.86+.28*vn(p*37.)*near),over(road+.07+.05*(n3-.5),max(aa,.035))*(1.-town)*.6*(1.-smoothstep(.1,.4,px)));
    g=mix(g,mix(c_road,c_city,.3),band(road+.022,.02,max(.006,px*.4))*town*(1.-smoothstep(.05,.2,px))*(.9-.78*fall)*(1.-.8*byHighway));
    // paths are pale concrete in slabs. Car parks are worn asphalt with a concrete edge
    vec3 drive=mix(mix(c_city,grey,.5),c_road,.3)*(.94+.07*n2); drive*=1.-.06*step(.95,max(fract(p.x*5.5),fract(p.y*5.5)))*near;
    drive=mix(drive,mix(c_asph,mix(c_city,grey,.5),.3)*(.9+.16*vn(p*1.9+3.)+.08*(vn(p*37.)-.5)*near),smoothstep(.06,.09+px*.5,lane)); g=mix(g,drive,over(lane,aa)*(1.-over(road,aa)));
    asph*=1.-.22*band(road-.012,.014,max(.006,px*.5))*town*near;
    vec3 street=mix(light,asph,close); g=mix(g,street,line);
    vec3 wide=mix(c_hw,asph,smoothstep(0.,.85,close)); g=mix(g,g*.6,over(hwy+.05+px*.8,aa+px*.5)*(1.-isHwy)*.6); g=mix(g,wide,isHwy);
    float ballast=over(rail-.01,aa)*(1.-line); // gravel under the tracks, or a smooth concrete bed between the towers
    vec3 bed=mix(mix(mix(c_rock,c_asph,.62),c_city,.12)*(.94+.1*vn(p*43.)*near),slab*(.86-.2*band(rail-.05,.018,max(.006,px*.5))*near),town*(1.-smoothstep(.2,.5,green))); g=mix(g,bed,ballast*.88);
    g*=mix(L*1.12,vec3(dot(L,vec3(.33)))*1.2,max(line,isHwy)*.4)+lit; g+=lit*.05; g=mix(g,min(g,vec3(.52)),fall); // a little of the light hangs in the air, and nothing on the ground burns out
    g+=c_hw*uNight*(town*.03+line*.05*far+isHwy*mix(.02,.14,far)+(1.-smoothstep(.0,1.4,-hwy))*.03); g*=1.-.25*uNight*near*max(line,isHwy)*(1.-fall);
    // at night the streets are still damp from the last shower, and throw the lights back at you
    if(fall>.01&&max(line,isHwy)>.5){ vec3 V=normalize(cameraPosition-vP); float low=pow(1.-V.y,2.2), puddle=.3+.9*smoothstep(.46,.72,vn(p*1.3+4.)*.7+vn(p*4.7)*.3); vec2 back=p-normalize(V.xz+1e-4)*(1.1+.5*vn(p*9.));
      g+=fall*low*puddle*(neonAt(back)*alive.y*.46+vec3(1.,.64,.34)*alive.x*.2*(.4+.6*vn(back*1.7))+skyAt(vec3(0.,.4,1.))*.25); }
    g=mix(g,vec3(dot(g,vec3(.35,.5,.15)))*vec3(.9,.94,1.02),uFocus*.3);
    col=mix(col,g,smoothstep(-aa,aa,d));
  }
  float high=smoothstep(.1,.36,px)*uNight; col*=1.-.5*high; col=mix(col,vec3(dot(col,vec3(.3,.5,.2)))*vec3(.9,.95,1.25),high*.35);
  if(!outside) col+=cityLights(p,uv,px,road,hwy,ca,1.-smoothstep(-aa,aa,d));
  gl_FragColor=vec4(haze(col,vP),1.);
}`;

const STREETS = (scale: number, across: number) => /* glsl */ `
uniform float uD; varying vec3 vP; varying vec3 vNn; ${NOISE} ${FOG} ${SURFACE(scale, across)}
void main(){
  vec2 p=vP.xz, uv=(p-uFrom)/uSize; vec4 A,B; surfaceAt(p,uv,A,B); bool outside=uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.;
  vec4 ca=texture2D(uCoverA,uv), cb=texture2D(uCoverB,uv); if(outside){ A=vec4(-9.); B=vec4(-9.); ca=vec4(0.); cb=vec4(0.,.8,0.,1.); }
  A.r=mix(A.r,min(A.r,gShore),1.-smoothstep(.03,.42,cb.g)); // platforms and posts in the sea aren't land
  float bare=openWater(p); A.gba=mix(A.gba,vec3(NOTHING),bare); B=mix(B,vec4(NOTHING),bare);
  float px=uPx*distance(cameraPosition,vP)/uD, aa=max(px*.6,.012), d=A.r;
  vec3 sea=mix(c_shallow,c_mid,smoothstep(.0,.35,cb.a)); sea=mix(sea,c_deep,smoothstep(.4,.95,cb.a));
  sea=mix(sea,c_city*.96,over(B.b,aa)*(1.-over(max(A.g,A.b),aa)));
  vec3 g=c_grass; g=mix(g,c_farm,smoothstep(.4,.55,ca.g)); g=mix(g,c_forest,smoothstep(.4,.55,max(ca.r,cb.r))); g*=.93+.1*dot(normalize(vNn),uDir);
  g=mix(g,c_sand,over(B.r,aa)); g=mix(g,c_city,over(A.a,aa)); g=mix(g,c_asph,over(B.g,aa)*.75); g=mix(g,c_rock*.9,band(B.b,.05,max(.02,px*.6))*.8); g=mix(g,mix(c_city,c_road,.6),over(B.a,aa));
  vec3 col=mix(sea,g,smoothstep(-aa,aa,d)); col=mix(col,c_mid*.86,(1.-smoothstep(px*.5,px*1.4,abs(d)))*.6);
  float edge=max(.02,px*.8); col=mix(col,c_rock,over(A.g+edge,aa)*.55*step(px,.5)); col=mix(col,c_road,over(A.g+px*.2,aa));
  col=mix(col,c_hw*.82,over(A.b+edge+px*.6,aa)); col=mix(col,c_hw,over(A.b+px*.6,aa));
  gl_FragColor=vec4(haze(col,vP),1.);
}`;

/** The ground of the measured land: one material for each style, and the detail that follows the camera. */
export function createSurveyGround(
  stream: WorldStream,
  uniforms: SharedUniforms,
  header: string,
  quality: Quality,
  onChange: () => void,
) {
  const { info, base, cover, size } = stream.ground;
  const [x, y] = stateFrame.toMap(info.corner);
  const from = new Vector2(x, y);
  const pictures = ({ halves, width, height }: typeof base) =>
    halves.map((half) => keepPictureOnCard(texture(half, width, height, true)));
  const [baseA, baseB] = pictures(base);
  const [coverA, coverB] = pictures(cover);
  // The graphics card has them now, or will in a moment.
  base.halves = cover.halves = [new Uint8Array(0), new Uint8Array(0)];
  const across = quality.groundTiles;
  const window = (name: string, level: string) =>
    new Window(name, info.levels.find((l) => l.name === level) as SurveyInfo['levels'][number], from, STATE_SCALE, across, stream, onChange); // prettier-ignore
  const levels = [window('Middle', 'middle'), window('Near', 'near'), window('Close', 'close')];
  /** Map units per pixel below which each of them is worth having. Fewer tiles reach less far. */
  const useful = [0.7, 0.24, 0.11].map((most) => (most * across) / 8);
  // Everything else that stands in a town is lit by it too, so these are shared.
  uniforms.uCoverA.value = coverA;
  uniforms.uCoverB.value = coverB;
  uniforms.uFrom.value.copy(from);
  uniforms.uSize.value.set(...size);
  const own = {
    ...uniforms,
    ...Object.assign({}, ...levels.map((l) => l.uniforms)),
    uBaseA: { value: baseA },
    uBaseB: { value: baseB },
  };
  const material = (fragment: string) =>
    new ShaderMaterial({ uniforms: own, vertexShader: GROUND_VERTEX, fragmentShader: header + fragment });
  return {
    scenic: material(SCENIC(STATE_SCALE, across)),
    streets: material(STREETS(STATE_SCALE, across)),
    /** Call every frame with where the camera is looking and how wide a pixel is there. */
    update(renderer: WebGLRenderer, at: { x: number; z: number }, pixel: number) {
      levels.forEach((level, i) => level.update(renderer, at.x, at.z, pixel < useful[i]));
    },
  };
}
