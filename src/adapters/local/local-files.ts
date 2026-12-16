import type { LocalFiles, PhotoPair } from '../../application/ports';

/** What tools/vite-local-files.ts reports about the photos/ and survey/ folders. */
export interface LocalManifest {
  photos: PhotoPair[];
  /** Whether the survey/ folder is there. */
  hasSurvey: boolean;
}

/** The dev server drops out for a moment when it restarts. */
const RETRY_AFTER = [300, 900];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Finds the photos and the measured land kept beside the project. None when the app isn't running from there. */
export class DevServerFiles implements LocalFiles {
  constructor(private readonly root: string) {}

  async load(): Promise<LocalManifest> {
    try {
      const response = await this.ask();
      if (!response.ok) throw new Error('none');
      return (await response.json()) as LocalManifest;
    } catch {
      return { photos: [], hasSurvey: false };
    }
  }
  /** A clear "not found" is an answer. Only a server that isn't there is worth asking again. */
  private async ask() {
    const address = `${this.root}/manifest.json`;
    for (const wait of location.protocol === 'file:' ? [] : RETRY_AFTER)
      try {
        return await fetch(address);
      } catch {
        await pause(wait);
      }
    return fetch(address);
  }
}
