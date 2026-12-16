import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Just enough of an element for the toast. */
const element = () => ({ hidden: true, textContent: '', onclick: () => {}, addEventListener(_: string, run: () => void) { this.onclick = run; } }); // prettier-ignore
const parts = { toast: element(), span: element(), act: element(), later: element() };
vi.mock('./dom', () => ({
  $: (selector: string) =>
    ({ '#toast': parts.toast, span: parts.span, '.act': parts.act, '.later': parts.later })[selector],
}));
const { Toast } = await import('./toast');

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => void vi.useRealTimers());

it('shows a plain message for a moment, without buttons', () => {
  new Toast().notify('Saved');
  expect([parts.toast.hidden, parts.span.textContent, parts.act.hidden]).toEqual([false, 'Saved', true]);
  vi.advanceTimersByTime(4000);
  expect(parts.toast.hidden).toBe(true);
});

it('keeps asking until the button is pressed, even when another message comes by', () => {
  const run = vi.fn();
  const toast = new Toast();
  toast.notify('A new version is ready', { label: 'Reload', run });
  vi.advanceTimersByTime(60_000);
  expect([parts.toast.hidden, parts.act.hidden, parts.act.textContent]).toEqual([false, false, 'Reload']);
  toast.notify('Copied');
  expect([parts.span.textContent, parts.act.hidden]).toEqual(['Copied', true]);
  vi.advanceTimersByTime(4000);
  expect([parts.span.textContent, parts.act.hidden]).toEqual(['A new version is ready', false]);
  parts.act.onclick();
  expect(run).toHaveBeenCalledOnce();
  expect(parts.toast.hidden).toBe(true);
});

it('can be put off', () => {
  const run = vi.fn();
  new Toast().notify('A new version is ready', { label: 'Reload', run });
  parts.later.onclick();
  expect(parts.toast.hidden).toBe(true);
  expect(run).not.toHaveBeenCalled();
});
