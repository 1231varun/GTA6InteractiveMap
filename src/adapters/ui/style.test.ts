import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// CSS `scale` also scales the distance an element has been moved by `transform`.
// On anything placed that way, it draws the element in the wrong spot.
it('never scales something that is placed on the map with transform', () => {
  const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const placed = /\.(pintip|label|mark)\b|#pins\b/;
  const broken = rules.filter(
    ([, selector, body]) => placed.test(selector) && /(^|[\s;])scale\s*:/.test(body),
  );
  expect(broken.map(([, selector]) => selector.trim())).toEqual([]);
});
