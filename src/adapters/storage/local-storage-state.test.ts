import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultSettings } from '../../application/guide';
import { emptyProgress } from '../../domain/progress';
import { LocalStorageState } from './local-storage-state';

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});
afterEach(() => void vi.unstubAllGlobals());

it('brings back every setting, including ones added later', () => {
  const settings = { ...defaultSettings(), base: 'tiles:anna,3', patches: true, soft: false, returnTo: 'x' };
  const state = new LocalStorageState();
  state.save(settings, emptyProgress());
  const { view, ...expected } = settings;
  expect(state.load().settings).toMatchObject(expected);
  expect(state.load().settings.view).toBe(view);
});
