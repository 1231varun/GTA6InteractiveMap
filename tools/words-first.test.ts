import { expect, it } from 'vitest';
import { moveProgramLast } from './words-first';

it('puts the words and styles before the program, and loses nothing', () => {
  const program = '<script type="module" crossorigin>let a="</body>";</script>';
  const page = `<head><script type="application/ld+json">{}</script>${program}<style>b{}</style></head><body><h1>Hi</h1>\n</body></html>`;
  const moved = moveProgramLast(page);
  expect(moved).toBe(`<head><script type="application/ld+json">{}</script><style>b{}</style></head><body><h1>Hi</h1>\n${program}\n</body></html>`); // prettier-ignore
  expect(() => moveProgramLast('<body></body>')).toThrow();
});
