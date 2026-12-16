/** Finds an element that must exist. */
export function $<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (value: unknown) => String(value).replace(/[&<>"]/g, (c) => ENTITIES[c]);

export const each = (root: ParentNode, selector: string, act: (element: HTMLElement) => void) =>
  root.querySelectorAll<HTMLElement>(selector).forEach(act);
export const onClick = (root: ParentNode, selector: string, act: (element: HTMLElement) => void) =>
  each(root, selector, (element) => element.addEventListener('click', () => act(element)));

/** Shown inside another site, where links, downloads and the address bar don't work as usual. */
export const isFramed = () => {
  try {
    return window.top !== window;
  } catch {
    return true;
  }
};
