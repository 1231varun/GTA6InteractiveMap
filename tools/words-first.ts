import type { Plugin } from 'vite';

/**
 * Moves the program to the end of the built page. It's over 2 MB, and search engines stop reading a page after
 * that much. Visitors also see the loading screen at once, instead of after the whole download.
 */
export function moveProgramLast(html: string): string {
  const program = /<script type="module"[^>]*>[\s\S]*?<\/script>\s*/.exec(html)?.[0];
  const end = html.lastIndexOf('</body>');
  if (!program || end < 0) throw new Error('The built page has no program or no body');
  const start = html.indexOf(program);
  return html.slice(0, start) + html.slice(start + program.length, end) + program.trimEnd() + '\n' + html.slice(end); // prettier-ignore
}

export function wordsFirst(): Plugin {
  return {
    name: 'words-first',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type === 'asset') page.source = moveProgramLast(String(page.source));
    },
  };
}
