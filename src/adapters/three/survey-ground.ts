import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector2, Vector4, type WebGLRenderer,
} from 'three'; // prettier-ignore
import type { SurveySource } from '../../application/ports';
import { COVER, COVER_LAYERS, EDGE_STEP, SHORE_STEP, SURFACE_LAYERS, TILE } from '../../domain/survey-format';
import type { SurveyedLand } from '../../domain/surveyed-land';
import { FOG, GROUND_VERTEX, NOISE, SKY, WATER, WAVES } from './shaders';
import type { SharedUniforms } from './uniforms';

/** Each sharper picture follows the camera as a square of 8 by 8 tiles. */
const ACROSS = 8;
const PARALLEL = 6;
const UPLOADS_PER_FRAME = 2;

/** Half of the layers go in one texture and half in another. */
function split(data: Uint8Array, layers: number): [Uint8Array, Uint8Array] {
  const cells = data.length / layers;
  const [a, b] = [new Uint8Array(cells * 4), new Uint8Array(cells * 4)];
  for (let i = 0; i < cells; i++)
    for (let k = 0; k < 4; k++) {
      a[i * 4 + k] = data[i * layers + k];
      b[i * 4 + k] = data[i * layers + k + 4];
    }
  return [a, b];
}
function texture(data: Uint8Array, width: number, height: number, hasMipmaps = false) {
  const t = new DataTexture(data, width, height, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = hasMipmaps ? LinearMipmapLinearFilter : LinearFilter;
  t.generateMipmaps = hasMipmaps;
  t.anisotropy = hasMipmaps ? 8 : 1;
  t.needsUpdate = true;
  return t;
}

/** One level of sharper detail, kept around wherever the camera is looking. */
class Window {
  readonly uniforms: Record<string, { value: unknown }>;
  private readonly pictures: [DataTexture, DataTexture];
  private readonly ready = new DataTexture(new Uint8Array(ACROSS * ACROSS * 4), ACROSS, ACROSS, RGBAFormat);
  private readonly slots: string[] = new Array<string>(ACROSS * ACROSS).fill('');
  private readonly wanted = new Vector4();
  private readonly known: ReadonlySet<string>;
  private readonly missing = new Set<string>();
  private static readonly sea = new Uint8Array(TILE * TILE * 4);
  private readonly loading = new Set<string>();
  private arrived: { key: string; halves: [Uint8Array, Uint8Array] }[] = [];
  /** Width of a tile, in map units. */
  private readonly tile: number;

  constructor(
    name: string,
    private readonly level: { name: string; cell: number; tiles: string[] },
    private readonly origin: Vector2,
    scale: number,
    private readonly source: SurveySource,
    private readonly onChange: () => void,
  ) {
    const size = ACROSS * TILE;
    this.tile = level.cell * TILE * scale;
    this.known = new Set(level.tiles);
    this.pictures = [0, 1].map(() => {
      const t = texture(new Uint8Array(size * size * 4), size, size);
      t.wrapS = t.wrapT = RepeatWrapping;
      return t;
    }) as [DataTexture, DataTexture];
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
        if (this.missing.has(key)) continue;
        near.push({ key, far: Math.hypot(i + 0.5 - ci, j + 0.5 - cj) });
      }
    near.sort((a, b) => a.far - b.far);
    for (const { key } of near.slice(0, PARALLEL - this.loading.size)) void this.load(key);
    if (this.arrived.length) this.onChange();
  }

  private slotOf = (i: number, j: number) =>
    (((j % ACROSS) + ACROSS) % ACROSS) * ACROSS + (((i % ACROSS) + ACROSS) % ACROSS);
  private mark(slot: number, key: string) {
    this.slots[slot] = key;
    (this.ready.image.data as Uint8Array)[slot * 4] = key ? 255 : 0;
    this.ready.needsUpdate = true;
  }
  private async load(key: string) {
    this.loading.add(key);
    const data = await this.source.tile(this.level.name, key);
    this.loading.delete(key);
    if (data) this.arrived.push({ key, halves: split(data, SURFACE_LAYERS) });
    else this.missing.add(key);
    this.onChange();
  }
  private place(renderer: WebGLRenderer, key: string, halves: [Uint8Array, Uint8Array]) {
    const [i, j] = key.split(',').map(Number);
    const slot = this.slotOf(i, j);
    const at = new Vector2((slot % ACROSS) * TILE, Math.floor(slot / ACROSS) * TILE);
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
const SURFACE = (scale: number) => /* glsl */ `
uniform sampler2D uBaseA,uBaseB,uCoverA,uCoverB,uMiddleA,uMiddleB,uMiddleReady,uNearA,uNearB,uNearReady,uCloseA,uCloseB,uCloseReady;
uniform vec4 uMiddleAt,uNearAt,uCloseAt; uniform vec2 uFrom,uSize;
bool sharper(vec2 p, vec4 at, sampler2D ready, out vec2 uv){ if(at.z<=0.) return false; vec2 off=abs(p-at.xy); uv=(p-uFrom)/(at.w*${f(ACROSS)});
  if(max(off.x,off.y)>at.z-at.w*.02) return false; return texture2D(ready,(floor(uv*${f(ACROSS)})+.5)/${f(ACROSS)}).r>.5; }
void surfaceAt(vec2 p, vec2 uv, out vec4 a, out vec4 b){ vec2 t;
  // Read first and outside any branch, so the graphics card can tell how far apart pixels are.
  a=texture2D(uBaseA,uv); b=texture2D(uBaseB,uv);
  if(sharper(p,uCloseAt,uCloseReady,t)){ a=texture2D(uCloseA,t); b=texture2D(uCloseB,t); }
  else if(sharper(p,uNearAt,uNearReady,t)){ a=texture2D(uNearA,t); b=texture2D(uNearB,t); }
  else if(sharper(p,uMiddleAt,uMiddleReady,t)){ a=texture2D(uMiddleA,t); b=texture2D(uMiddleB,t); }
  a=(a*255.-128.)*vec4(${f(SHORE_STEP * scale)},${f(EDGE_STEP * scale)},${f(EDGE_STEP * scale)},${f(EDGE_STEP * scale)}); b=(b*255.-128.)*${f(EDGE_STEP * scale)}; }
float band(float v,float w,float a){ return 1.-smoothstep(w-a,w+a,abs(v)); }
float over(float v,float a){ return smoothstep(-a,a,v); }`;

const SCENIC = (scale: number) => /* glsl */ `
uniform float uD,uRise; varying vec3 vP; varying vec3 vNn; ${NOISE} ${WAVES} ${FOG} ${SKY} ${WATER} ${SURFACE(scale)}
void main(){
  vec2 p=vP.xz, uv=(p-uFrom)/uSize; vec4 A,B; surfaceAt(p,uv,A,B);
  bool outside=uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.;
  vec4 ca=texture2D(uCoverA,uv), cb=texture2D(uCoverB,uv); if(outside){ A=vec4(-9.); B=vec4(-9.); ca=vec4(0.); cb=vec4(0.,0.,0.,1.); }
  float px=uPx*distance(cameraPosition,vP)/uD, far=smoothstep(.25,1.1,px), near=1.-smoothstep(.05,.2,px), d=A.r, aa=max(px*.6,.012);
  float road=A.g, hwy=A.b, paved=A.a, sand=B.r, house=B.g, rail=B.b, deck=B.b, lane=B.a;
  float n=fb(p*.11), n2=fb(p*.62+20.), n3=vn(p*3.1);
  float cloud=smoothstep(.52,.78,vn(p*.0062+vec2(uT*.006,uT*.002))*.7+vn(p*.017-uT*.004)*.3)*.17*(1.-uNight*.8);
  vec3 N=normalize(vNn);
  #ifdef RICH
  float wild=1.-smoothstep(-.1,.15,max(paved,road)), tiny=1.-smoothstep(.006,.03,px);
  vec3 r1=vnd(p*4.1+n2*2.), r2=vnd(mat2(.8,.6,-.6,.8)*p*11.); vec2 rough=(r1.yz*.07+r2.yz*.06*tiny)*near+vnd(p*.5).yz*.05; N=normalize(N+vec3(-rough.x,0.,-rough.y)*wild);
  #endif
  vec3 L=c_amb*(.72+.2*N.y)+c_sun*max(0.,dot(N,uDir))*.74; L*=1.-cloud;
  vec3 asph=c_asph*(.93+.12*vn(p*13.)*near), light=mix(c_road*.9,c_asph*1.25,.22);
  // sea, rivers, lakes and pools: how deep comes from how dark the survey saw the water
  float sea=smoothstep(.02,.95,cb.a)*30.; float deep=mix(min(-d*1.1,3.4),max(3.4,sea),smoothstep(1.6,4.2,-d)); 
  // a harbour wall drops straight into deep water, with no beach and no surf
  deep+=4.5*(1.-smoothstep(.04,.3,abs(paved-d)))*step(d,0.)*(1.-over(sand+.4,.2));
  // surf belongs on beaches; rivers and ponds lie still
  deep=max(deep,3.*(1.-over(sand+.5,.3))); if(outside) deep=24.7;
  vec3 col=vec3(0.);
  if(d<aa){ col=water(p,max(0.,deep),n,px,far);
    // piers and jetties sit on the water; a bridge only leaves its shadow
    float pier=over(deck,aa)*(1.-over(max(road,hwy)+.02,aa)), span=over(deck,aa)-pier;
    col=mix(col,mix(c_rock,c_road,.45)*(.9+.14*step(.5,fract((p.x+p.y)*3.))*near)*L,pier*.95);
    col=mix(col,mix(mix(c_hw,light,step(hwy,.0))*L,col*.5,smoothstep(.05,.3,uRise)),span*.9); }
  if(d>-aa){
    // open country
    float lie=fb(p*.05+3.); vec3 meadow=mix(c_grass,c_grass*.84,n2); meadow=mix(meadow,mix(c_grass,c_forest,.34),smoothstep(.5,.66,lie)*.6); meadow=mix(meadow,mix(c_grass,c_farm,.45),smoothstep(.46,.32,lie)*.6);
    vec3 g=meadow*(.93+.14*n3*near);
    g=mix(g,mix(c_grass,c_forest,.45)*(.96+.06*step(.5,fract((p.x*.8+p.y*.6)*.55))*near),cb.r*.95);
    float w=fb(p*.4+9.); g=mix(g,mix(c_forest,c_wet,.25*w)*(.84+.32*n2),smoothstep(.2,.7,ca.r+(n2-.5)*.4));
    // fields in rows, each with its own crop
    vec2 q=mat2(.96,.28,-.28,.96)*p, id=floor(q/vec2(7.2,4.6)), m=fract(q/vec2(7.2,4.6)); float kind=h21(id+3.7), rows=(.5+.5*sin((kind>.5?q.x:q.y)*17.))*(1.-smoothstep(.05,.2,px));
    vec3 crop=kind<.3?c_farm:kind<.55?mix(c_farm,c_grass,.6):kind<.75?mix(c_grass,c_forest,.4):mix(c_rock,c_farm,.35)*.88; crop*=(.92+.16*h21(id*1.7))*(1.-.18*rows);
    float hedge=1.-smoothstep(.0,.05,min(min(m.x,1.-m.x)*1.5,min(m.y,1.-m.y))); crop=mix(crop,c_forest*.95,hedge*.6*(1.-smoothstep(.4,1.2,px))); g=mix(g,crop,smoothstep(.35,.6,ca.g));
    g=mix(g,c_rock*(.9+.2*n2),smoothstep(.2,.5,1.-N.y+n2*.15-.05)*smoothstep(9.,22.,vP.y));
    // shores: sand where the survey saw sand, a damp edge elsewhere
    g=mix(g,c_sand*(.94+.1*n2)*(1.+.025*sin(p.x*1.3+p.y*2.9+n*14.)*near),over(sand+(n3-.5)*.03,max(aa,.04)));
    g=mix(g,mix(c_sand,c_wet,.5),(1.-smoothstep(.0,.16,d))*.55*(1.-over(paved,aa)));
    g*=1.-.22*(1.-smoothstep(.0,.3+.1*sin(uT*.55+n*11.),d))*(1.-over(paved,aa));
    // towns: paving, a kerb beside the road, and soft shade at the foot of each building
    float town=over(paved,aa); vec3 grey=vec3(dot(c_city,vec3(.35,.45,.2))); vec3 slab=mix(mix(c_city,grey,.42),c_asph,.16)*(.95+.08*n2); slab*=1.-.05*step(.93,max(fract(p.x*2.2),fract(p.y*2.2)))*near; g=mix(g,slab,town);
    g*=1.-.34*(1.-smoothstep(.0,.16,-house))*step(house,aa)*(1.-smoothstep(.2,.6,px)); g=mix(g,slab*.8,over(house,aa)*.25);
    // grass along the kerb and in the yards, everywhere but the densest streets
    float dense=smoothstep(.34,.62,ca.a), patchy=fb(p*.85+50.), yard=smoothstep(.53,.56,patchy)*step(road,-.2)*step(house,-.07)*step(lane,-.06);
    float verge=band(road+.125,.055,max(.02,px*.6))*smoothstep(.36,.46,vn(p*1.7+8.))*step(house,-.05)*step(lane,-.03); vec3 lawn=mix(c_grass,c_forest,.22)*(.9+.2*n3);
    g=mix(g,lawn,clamp(max(yard*.92,verge)*town*(1.-dense)*step(deck,0.),0.,1.)*(1.-smoothstep(.5,1.4,px)*.6));
    float line=over(road,aa+px*.15), isHwy=over(hwy+px*.5,aa+px*.35);
    g=mix(g,mix(c_road,c_city,.35),band(road+.035,.03,max(.008,px*.4))*town*near*.8);
    // driveways and car parks: pale concrete in slabs, with no markings
    vec3 drive=mix(mix(c_city,grey,.5),c_road,.3)*(.94+.07*n2); drive*=1.-.06*step(.95,max(fract(p.x*5.5),fract(p.y*5.5)))*near; g=mix(g,drive,over(lane,aa)*(1.-over(road,aa)));
    // roads: pale from afar, tarmac with markings up close
    vec3 street=mix(light,asph,near); g=mix(g,street,line);
    vec3 wide=mix(c_hw,mix(asph,c_hw,.06),smoothstep(0.,.8,near)); g=mix(g,g*.6,over(hwy+.05+px*.8,aa+px*.5)*(1.-isHwy)*.6); g=mix(g,wide,isHwy);
    vec3 paint=c_road*mix(1.,.6,uNight); float fine=1.-smoothstep(.012,.05,px);
    g=mix(g,paint,band(hwy-.07,.008,max(.004,px*.5))*fine*.85);
    float ballast=over(rail-.01,aa)*(1.-line); g=mix(g,mix(c_rock,c_asph,.5)*(.88+.2*vn(p*31.)*near),ballast*.92);
    g*=mix(L*1.12,vec3(dot(L,vec3(.33)))*1.2,max(line,isHwy)*.4);
    g+=c_hw*uNight*(town*.03+line*.05*far+isHwy*mix(.02,.14,far)+(1.-smoothstep(.0,1.4,-hwy))*.03); g*=1.-.25*uNight*near*max(line,isHwy);
    g=mix(g,vec3(dot(g,vec3(.35,.5,.15)))*vec3(.9,.94,1.02),uFocus*.3);
    col=mix(col,g,smoothstep(-aa,aa,d));
  }
  gl_FragColor=vec4(haze(col,vP),1.);
}`;

const STREETS = (scale: number) => /* glsl */ `
uniform float uD; varying vec3 vP; varying vec3 vNn; ${NOISE} ${FOG} ${SURFACE(scale)}
void main(){
  vec2 p=vP.xz, uv=(p-uFrom)/uSize; vec4 A,B; surfaceAt(p,uv,A,B); bool outside=uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.;
  vec4 ca=texture2D(uCoverA,uv), cb=texture2D(uCoverB,uv); if(outside){ A=vec4(-9.); B=vec4(-9.); ca=vec4(0.); cb=vec4(0.,0.,0.,1.); }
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
  land: SurveyedLand,
  source: SurveySource,
  uniforms: SharedUniforms,
  header: string,
  onChange: () => void,
) {
  const { info, base, cover } = land.survey;
  const [x, y] = land.frame.toMap(info.corner);
  const from = new Vector2(x, y);
  const size = new Vector2(info.base.width, info.base.height).multiplyScalar(info.base.cell * land.scale);
  const [baseA, baseB] = split(base, SURFACE_LAYERS).map((half) =>
    texture(half, info.base.width, info.base.height, true),
  );
  const order = [
    COVER.forest,
    COVER.field,
    COVER.urban,
    COVER.building,
    COVER.park,
    COVER.grass,
    COVER.sand,
    COVER.depth,
  ];
  const arranged = new Uint8Array(cover.length);
  for (let i = 0; i < cover.length; i += COVER_LAYERS)
    order.forEach((layer, k) => (arranged[i + k] = cover[i + layer]));
  const [coverA, coverB] = split(arranged, COVER_LAYERS).map((half) =>
    texture(half, info.cover.width, info.cover.height, true),
  );
  const window = (name: string, level: string) =>
    new Window(
      name,
      info.levels.find((l) => l.name === level)!,
      from,
      land.scale,
      source,
      onChange,
    );
  const [middle, near, close] = [
    window('Middle', 'middle'),
    window('Near', 'near'),
    window('Close', 'close'),
  ];
  const own = {
    ...uniforms,
    ...middle.uniforms,
    ...near.uniforms,
    ...close.uniforms,
    uBaseA: { value: baseA },
    uBaseB: { value: baseB },
    uCoverA: { value: coverA },
    uCoverB: { value: coverB },
    uFrom: { value: from },
    uSize: { value: size },
  };
  const material = (fragment: string) =>
    new ShaderMaterial({ uniforms: own, vertexShader: GROUND_VERTEX, fragmentShader: header + fragment });
  return {
    scenic: material(SCENIC(land.scale)),
    streets: material(STREETS(land.scale)),
    /** Call every frame with where the camera is looking and how wide a pixel is there. */
    update(renderer: WebGLRenderer, at: { x: number; z: number }, pixel: number) {
      middle.update(renderer, at.x, at.z, pixel < 0.55);
      near.update(renderer, at.x, at.z, pixel < 0.24);
      close.update(renderer, at.x, at.z, pixel < 0.11);
    },
  };
}
export type SurveyGround = ReturnType<typeof createSurveyGround>;
