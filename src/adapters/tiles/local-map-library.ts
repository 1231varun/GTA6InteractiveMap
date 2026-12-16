import type { LocalMapLibrary, PhotoPair } from '../../application/ports';
import { tileKey, type Shade, type TileAddress, type TileGrid, type TileRange, type TileSet } from '../../domain/tiles';

/** What tools/vite-local-map.ts reports about the tiles/ and photos/ folders. */
export interface LocalMapManifest {
  tileSets: {
    id: string;
    name: string;
    ranges: Record<number, TileRange>;
    /** Other people's additions, most complete first. */
    patches: { folder: string; keys: string[] }[];
    grid?: TileGrid;
    isGameMap?: boolean;
    credit?: string;
  }[];
  photos: PhotoPair[];
  /** Whether the survey/ folder is there. */
  hasSurvey: boolean;
}

const ROOT = 'local-map';
/** The dev server drops out for a moment when it restarts. */
const RETRY_AFTER = [300, 900];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Reads the tiles and photos kept beside the project. Empty when the app isn't running from there. */
export class DevServerMapLibrary implements LocalMapLibrary {
  constructor(private readonly buildingShades: Record<string, Shade>) {}

  async load() {
    try {
      const response = await this.ask();
      if (!response.ok) throw new Error('none');
      const manifest = (await response.json()) as LocalMapManifest;
      const tileSets = manifest.tileSets.map(({ patches, ...set }): TileSet => {
        const folders = new Map<string, string>();
        for (const { folder, keys } of patches)
          for (const key of keys) if (!folders.has(key)) folders.set(key, folder);
        return { ...set, patches: folders, buildings: this.buildingShades[set.id.split(',')[0]] };
      });
      return { tileSets, photos: manifest.photos, hasSurvey: manifest.hasSurvey };
    } catch {
      return { tileSets: [], photos: [], hasSurvey: false };
    }
  }
  /** A clear "not found" is an answer. Only a server that isn't there is worth asking again. */
  private async ask() {
    for (const wait of location.protocol === 'file:' ? [] : RETRY_AFTER)
      try {
        return await fetch(`${ROOT}/manifest.json`);
      } catch {
        await pause(wait);
      }
    return fetch(`${ROOT}/manifest.json`);
  }
  tileUrl(set: TileSet, tile: TileAddress, withPatches: boolean) {
    const folder = (withPatches && set.patches.get(tileKey(tile))) || set.id;
    return `${ROOT}/tiles/${encodeURIComponent(folder)}/${tile.z}/${tile.z},${tile.y},${tile.x}.jpg`;
  }
}
