import { defaultSettings } from '../../application/guide';
import type { Settings, StateRepository } from '../../application/ports';
import { parseProgress, type Progress } from '../../domain/progress';

/** The app's first name. Kept so progress saved by earlier versions still loads. */
const KEY = 'saltline.v1';
/** Taken from the defaults, so a new setting can't be left out. */
const SETTING_KEYS = Object.keys(defaultSettings()) as (keyof Settings)[];

/** Saves to this browser. Quietly does nothing where storage is switched off. */
export class LocalStorageState implements StateRepository {
  load() {
    let raw: Record<string, unknown> = {};
    try {
      raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
    } catch {
      /* start fresh */
    }
    const settings = Object.fromEntries(
      SETTING_KEYS.filter((k) => raw[k] !== undefined).map((k) => [k, raw[k]]),
    );
    return { settings: settings as Partial<Settings>, progress: parseProgress(raw) };
  }
  save(settings: Settings, progress: Progress) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...settings, ...progress }));
    } catch {
      /* storage is off or full */
    }
  }
}
