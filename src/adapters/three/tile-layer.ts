import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  Texture,
  Vector3,
  Vector4,
  type Scene,
} from 'three';
import { TILE_SCALE, tileFrame } from '../../application/base-maps';
import { FAN_GRID, findSheet, tileBounds, tileKey, tilesFor, type GroundView, type TileAddress, type TileSet } from '../../domain/tiles'; // prettier-ignore
import { FOG } from './shaders';
import type { SharedUniforms } from './uniforms';

/** Enough for a large, sharp screen. A full-size tile takes about 5 MB on the graphics card. */
const MAX_TILES = 110;
/** More pieces than this and drawing them slows down, however small they are. */
const MAX_SMALL_TILES = 640;
const PARALLEL = 8;
/** Handing over more than this at once makes the map stutter. */
const UPLOADS_PER_FRAME = 2;
const FADE_SECONDS = 0.18;
const ANYWHERE = [-1e6, -1e6, 1e6, 1e6] as const;

type TileMesh = Mesh<BufferGeometry, ShaderMaterial>;
interface LoadedTile {
  address: TileAddress;
  mesh: TileMesh | null;
  usedAt: number;
}

const VERTEX = `varying vec3 vP; varying vec2 vU;
  void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
/** Softens the colours, then adds the time of day and distance once the view tilts. */
const FRAGMENT = /* glsl */ `varying vec3 vP; varying vec2 vU; ${FOG}
  uniform float uShow,uColor,uTint; uniform vec3 uSea; uniform vec4 uSheet; uniform sampler2D uMap;
  void main(){
    #ifdef SEA
      vec3 c=uSea;
    #else
      vec2 k=step(uSheet.xy,vP.xz)*step(vP.xz,uSheet.zw); vec3 c=mix(uSea,texture2D(uMap,vU).rgb,k.x*k.y);
    #endif
    c=mix(vec3(dot(c,vec3(.213,.715,.072))),c,uColor);
    c*=mix(vec3(1.),c_amb*.85+c_sun*.66,uTint);
    gl_FragColor=vec4(haze(c,vP),uShow); }`;

function flatSquare(x: number, y: number, width: number) {
  const geometry = new BufferGeometry();
  const corners = [x, 0, y, x, 0, y + width, x + width, 0, y, x + width, 0, y + width];
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return geometry;
}

/** Streams map tiles like a web map: only what's in view, as sharp as the screen can show. */
export class TileLayer {
  private readonly group = new Group();
  private readonly tiles = new Map<string, LoadedTile>();
  private readonly own = {
    uColor: { value: 1 },
    uTint: { value: 0 },
    uSea: { value: new Vector3(0.07, 0.08, 0.17) },
    uSheet: { value: new Vector4(...ANYWHERE) },
  };
  private arrived: { entry: LoadedTile; bitmap: ImageBitmap }[] = [];
  private set: TileSet | null = null;
  private url: (tile: TileAddress) => string = () => '';
  private loading = 0;
  private clock = 0;
  /** How many times narrower this set's pictures are than usual. Small ones come in larger numbers. */
  private smaller = 1;

  constructor(
    scene: Scene,
    private readonly uniforms: SharedUniforms,
    private readonly header: string,
    private readonly onChange: () => void,
  ) {
    const sea = new Mesh(flatSquare(-20000, -20000, 40000), this.createMaterial(null));
    sea.renderOrder = -9;
    sea.frustumCulled = false;
    this.group.add(sea);
    this.group.visible = false;
    scene.add(this.group);
  }

  clear() {
    for (const { mesh } of this.tiles.values()) if (mesh) this.discard(mesh);
    for (const { bitmap } of this.arrived) bitmap.close();
    this.arrived = [];
    this.tiles.clear();
    this.set = null;
    this.group.visible = false;
  }
  show(set: TileSet, url: (tile: TileAddress) => string) {
    this.clear();
    this.set = set;
    this.url = url;
    this.smaller = FAN_GRID.pixels / (set.grid ?? FAN_GRID).pixels;
    this.own.uSheet.value.set(...ANYWHERE);
    this.group.visible = true;
  }
  private get most() {
    return Math.min(MAX_TILES * this.smaller ** 2, Math.max(MAX_TILES, MAX_SMALL_TILES));
  }
  /** 1 for the tiles' own colours, 0 for grey. */
  setColor(amount: number) {
    this.own.uColor.value = amount;
  }

  update(view: GroundView, tilt: number, seconds: number) {
    if (!this.set) return;
    this.clock++;
    this.own.uTint.value = tilt;
    for (const { entry, bitmap } of this.arrived.splice(0, UPLOADS_PER_FRAME * this.smaller))
      this.place(entry, bitmap);
    for (const tile of tilesFor(view, this.set).slice(0, this.most)) {
      const known = this.tiles.get(tileKey(tile));
      if (known) known.usedAt = this.clock;
      else if (this.loading < PARALLEL * this.smaller) void this.load(tile);
    }
    let isFading = this.arrived.length > 0;
    for (const { mesh, usedAt } of this.tiles.values()) {
      if (!mesh) continue;
      mesh.visible = usedAt === this.clock;
      const { uShow } = mesh.material.uniforms;
      if (uShow.value >= 1) continue;
      uShow.value = Math.min(1, uShow.value + Math.max(seconds, 0.008) / FADE_SECONDS);
      isFading = true;
    }
    this.evict();
    if (isFading) this.onChange();
  }

  private async load(tile: TileAddress) {
    const { set } = this;
    const entry: LoadedTile = { address: tile, mesh: null, usedAt: this.clock };
    this.tiles.set(tileKey(tile), entry);
    this.loading++;
    try {
      const response = await fetch(this.url(tile));
      if (response.ok) {
        // Decoding here happens off the main thread. A plain <img> would hold up the next frame.
        const bitmap = await createImageBitmap(await response.blob());
        if (this.set === set && this.tiles.get(tileKey(tile)) === entry) this.arrived.push({ entry, bitmap });
        else bitmap.close();
      }
    } catch {
      /* a missing tile leaves the coarser one showing */
    }
    this.loading--;
    this.onChange();
  }

  private place(entry: LoadedTile, bitmap: ImageBitmap) {
    const { address } = entry;
    const { corner, size } = tileBounds(address, this.set?.grid);
    const [x, y] = tileFrame.toMap(corner);
    const width = size * TILE_SCALE;
    if (address.z === 0) this.measure(bitmap, x, y, width);
    const map = new Texture(bitmap);
    Object.assign(map, {
      flipY: false,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      anisotropy: 8,
      needsUpdate: true,
    });
    map.onUpdate = () => bitmap.close();
    const mesh: TileMesh = new Mesh(flatSquare(x, y, width), this.createMaterial(map));
    mesh.renderOrder = -8 + address.z / 10;
    entry.mesh = mesh;
    this.group.add(mesh);
  }

  /** Works out where the map ends, so the black around it can be drawn as sea instead. */
  private measure(bitmap: ImageBitmap, x: number, y: number, width: number) {
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    if (!context) return;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const sheet = findSheet(data, bitmap.width);
    this.own.uSheet.value.set(x + sheet.x0 * width, y + sheet.y0 * width, x + sheet.x1 * width, y + sheet.y1 * width); // prettier-ignore
    this.own.uSea.value.set(...sheet.edge);
  }

  private createMaterial(map: Texture | null) {
    return new ShaderMaterial({
      uniforms: { ...this.uniforms, ...this.own, uMap: { value: map }, uShow: { value: map ? 0 : 1 } },
      defines: map ? {} : { SEA: '' },
      vertexShader: VERTEX,
      fragmentShader: this.header + FRAGMENT,
      side: DoubleSide,
      depthTest: false,
      depthWrite: false,
      // Fades in over the coarser tile. Not marked transparent, so it still draws before the buildings.
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
  }
  private discard(mesh: TileMesh) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    (mesh.material.uniforms.uMap.value as Texture | null)?.dispose();
    mesh.material.dispose();
  }
  private evict() {
    if (this.tiles.size <= this.most) return;
    const idle = [...this.tiles]
      .filter(([, t]) => t.mesh && t.usedAt < this.clock)
      .sort((a, b) => a[1].usedAt - b[1].usedAt);
    for (const [key, { mesh }] of idle.slice(0, this.tiles.size - this.most)) {
      this.discard(mesh!);
      this.tiles.delete(key);
    }
  }
}
