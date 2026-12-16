import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  NotEqualStencilFunc,
  ReplaceStencilOp,
  ShaderMaterial,
  ShapeUtils,
  Vector2,
  type Scene,
} from 'three';
import { TILE_SCALE, tileFrame } from '../../application/base-maps';
import type { FootprintReader } from '../../application/ports';
import type { Footprint } from '../../domain/footprints';
import type { Vec2 } from '../../domain/geometry';
import { FAN_GRID, tileBounds, tileKey, tilesNear, type GroundView, type TileAddress, type TileSet } from '../../domain/tiles'; // prettier-ignore
import { FOG, NOISE, SKY } from './shaders';
import type { SharedUniforms } from './uniforms';

/** Two game units per pixel: sharp enough for outlines, and few enough tiles to read quickly. */
const LEVEL = 4;
const PARALLEL = 2;
const MAX_BLOCKS = 26;
/** Beyond this many game units per pixel, a building is only a speck. */
const FARTHEST = 7;
const GROW_SECONDS = 0.7;

/** How tall to make a building: its area in square metres, its spot, and a steady random number. */
export type HeightGuess = (area: number, game: Vec2, roll: number) => number;

interface Block {
  meshes: Mesh[];
  grown: { value: number };
  usedAt: number;
}

const VERTEX = /* glsl */ `attribute vec3 wall; uniform float uRise,uGrow; varying vec3 vP,vNn; varying vec3 vW; varying float vY;
  void main(){ vec4 w=vec4(position,1.); vY=position.y; w.y*=uRise*uGrow; vP=w.xyz; vNn=normal; vW=wall; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** wall: distance along the outline, the building's own random number, its height. */
const FRAGMENT = /* glsl */ `varying vec3 vP,vNn; varying vec3 vW; varying float vY; ${NOISE} ${FOG} ${SKY}
  void main(){ vec3 n=normalize(vNn), V=normalize(cameraPosition-vP), R=reflect(-V,n); float seed=vW.y, fine=1.-smoothstep(.06,.2,uPx);
    vec3 L=c_amb*(.6+.26*n.y)+c_sun*max(0.,dot(n,uDir))*.66;
    vec3 tone=mix(vec3(.95,.89,.81),vec3(.76,.82,.84),smoothstep(.35,.65,fract(seed*7.3)));
    tone=mix(tone,vec3(.93,.76,.66),step(.86,fract(seed*3.7)))*(.84+.2*fract(seed*13.1)); vec3 c;
    if(n.y>.5){ c=mix(tone,vec3(.78),.55)*L*(.97+.05*vn(vP.xz*2.)); }
    else { bool glass=vW.z>3.4&&fract(seed*5.1)>.45; vec2 grid=glass?vec2(3.6,4.1):vec2(2.9,4.1); vec2 q=vec2(vW.x,vY)*grid, k=fract(q);
      float lit=step(glass?.7:.66,h21(floor(q)+seed*91.)); vec3 lamp=mix(c_hw,vec3(1.,.93,.78),fract(seed*7.+floor(q.y)*.37));
      if(glass){ float bar=max(step(k.x,.08),step(k.y,.14))*fine; c=mix(vec3(.6,.71,.76)*L*.6,skyAt(abs(R)),.34+.4*pow(1.-max(dot(n,V),0.),3.));
        c=mix(c,tone*L*.82,bar*.75); c=mix(c,lamp,lit*(1.-bar)*uNight*.74); }
      else { c=tone*L; float win=step(.24,k.x)*step(k.x,.76)*step(.3,k.y)*step(k.y,.78)*fine;
        c=mix(c,mix(c*.42,skyAt(abs(R)),.5),win*.78); c=mix(c,lamp,win*lit*uNight*.92); }
      c*=.68+.32*smoothstep(0.,1.1,vY); c=mix(c,tone*1.12*L,step(vW.z-.07,vY)*.7); }
    gl_FragColor=vec4(haze(c,vP),1.); }`;
/** The same shapes pressed flat, away from the sun. */
const SHADOW_VERTEX = /* glsl */ `uniform float uRise,uGrow; uniform vec3 uDir; varying vec3 vP;
  void main(){ vec4 w=vec4(position,1.); w.xz-=uDir.xz/max(uDir.y,.34)*w.y*uRise*uGrow; w.y=.03; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const SHADOW_FRAGMENT = /* glsl */ `varying vec3 vP;
  void main(){ float far=smoothstep(uFogR.x,uFogR.y,distance(cameraPosition,vP))*uFogK; gl_FragColor=vec4(.04,.05,.1,.36*(1.-uNight*.5)*(1.-far)); }`;

const steadyRandom = (x: number, y: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** Turns outlines on a tile into solid buildings. */
export function raise(footprints: Footprint[], tile: TileAddress, guess: HeightGuess): BufferGeometry {
  const { corner, size } = tileBounds(tile);
  const perPixel = size / FAN_GRID.pixels;
  const [position, normal, wall, index]: number[][] = [[], [], [], []];
  const add = (x: number, y: number, z: number, n: readonly number[], w: readonly number[]) => {
    position.push(x, y, z);
    normal.push(...n);
    wall.push(...w);
    return position.length / 3 - 1;
  };
  for (const { outline, area, isCut } of footprints) {
    const game = outline.map(([u, v]): Vec2 => [corner[0] + u * perPixel, corner[1] - v * perPixel]);
    const middle: Vec2 = [0, 1].map((i) => game.reduce((sum, p) => sum + p[i], 0) / game.length) as [number, number]; // prettier-ignore
    const seed = steadyRandom(Math.round(middle[0] / 4), Math.round(middle[1] / 4));
    // A building split between two tiles gets a middling height, so both halves agree.
    const height = guess(area * perPixel ** 2, middle, isCut ? 0.35 : seed) * TILE_SCALE;
    const at = game.map((p) => tileFrame.toMap(p));
    let along = 0;
    at.forEach(([x, z], i) => {
      const [nx, nz] = at[(i + 1) % at.length];
      const length = Math.hypot(nx - x, nz - z) || 1;
      const out = [(nz - z) / length, 0, (x - nx) / length];
      const a = add(x, 0, z, out, [along, seed, height]);
      add(x, height, z, out, [along, seed, height]);
      along += length;
      add(nx, 0, nz, out, [along, seed, height]);
      add(nx, height, nz, out, [along, seed, height]);
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    });
    const roof = at.map(([x, z]) => add(x, height, z, [0, 1, 0], [0, seed, height]));
    const faces = ShapeUtils.triangulateShape(at.map(([x, z]) => new Vector2(x, z)), []); // prettier-ignore
    for (const face of faces) index.push(...face.map((i) => roof[i]));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('wall', new BufferAttribute(new Float32Array(wall), 3));
  geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Raises the buildings drawn on the tiles, near the camera first. */
export class TileBuildings {
  private readonly group = new Group();
  private readonly blocks = new Map<string, Block>();
  private set: TileSet | null = null;
  private url: (tile: TileAddress) => string = () => '';
  private reading = 0;
  private clock = 0;

  constructor(
    scene: Scene,
    private readonly uniforms: SharedUniforms,
    private readonly header: string,
    private readonly reader: FootprintReader,
    private readonly guess: HeightGuess,
    private readonly onChange: () => void,
  ) {
    scene.add(this.group);
  }

  clear() {
    for (const block of this.blocks.values()) this.discard(block);
    this.blocks.clear();
    this.set = null;
  }
  show(set: TileSet, url: (tile: TileAddress) => string) {
    this.clear();
    this.set = set;
    this.url = url;
  }

  update(view: GroundView, isRaised: boolean, seconds: number) {
    this.group.visible = isRaised;
    if (!isRaised || !this.set?.buildings) return;
    this.clock++;
    for (const tile of tilesNear(view, this.set, LEVEL, FARTHEST).slice(0, MAX_BLOCKS)) {
      const known = this.blocks.get(tileKey(tile));
      if (known) known.usedAt = this.clock;
      else if (this.reading < PARALLEL) void this.read(tile);
    }
    let isGrowing = false;
    for (const { meshes, grown, usedAt } of this.blocks.values()) {
      for (const mesh of meshes) mesh.visible = usedAt === this.clock;
      if (!meshes.length || grown.value >= 1) continue;
      grown.value = Math.min(1, grown.value + Math.max(seconds, 0.008) / GROW_SECONDS);
      isGrowing = true;
    }
    if (isGrowing) this.onChange();
    if (this.blocks.size > MAX_BLOCKS * 2) this.evict();
  }

  private async read(tile: TileAddress) {
    const { set } = this;
    const block: Block = { meshes: [], grown: { value: 0 }, usedAt: this.clock };
    this.blocks.set(tileKey(tile), block);
    this.reading++;
    const footprints = await this.reader.read(this.url(tile), set!.buildings!);
    this.reading--;
    if (this.set === set && footprints.length && this.blocks.get(tileKey(tile)) === block)
      this.build(block, footprints, tile);
    this.onChange();
  }
  private build(block: Block, footprints: Footprint[], tile: TileAddress) {
    const geometry = raise(footprints, tile, this.guess);
    const uniforms = { ...this.uniforms, uGrow: block.grown };
    const solid = new Mesh(
      geometry,
      new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: this.header + FRAGMENT, side: DoubleSide }), // prettier-ignore
    );
    const shadow = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms,
        vertexShader: SHADOW_VERTEX,
        fragmentShader: this.header + SHADOW_FRAGMENT,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        // Darken each spot once, however many shadows overlap there.
        stencilWrite: true,
        stencilRef: 1,
        stencilFunc: NotEqualStencilFunc,
        stencilZPass: ReplaceStencilOp,
      }),
    );
    shadow.renderOrder = 1;
    block.meshes = [solid, shadow];
    this.group.add(solid, shadow);
  }
  private discard({ meshes }: Block) {
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      (mesh.material as ShaderMaterial).dispose();
    }
  }
  private evict() {
    const idle = [...this.blocks]
      .filter(([, b]) => b.usedAt < this.clock && b.meshes.length)
      .sort((a, b) => a[1].usedAt - b[1].usedAt);
    for (const [key, block] of idle.slice(0, MAX_BLOCKS)) {
      this.discard(block);
      this.blocks.delete(key);
    }
  }
}
