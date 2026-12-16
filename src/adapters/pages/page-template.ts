import { SITE } from '../../data/site';
import { esc } from '../ui/dom';

export interface Crumb {
  name: string;
  /** Relative to the site's address. */
  path: string;
}
export interface PageContent {
  /** Relative to the site's address, such as "guides/named-guns/". */
  path: string;
  title: string;
  description: string;
  heading: string;
  crumbs: Crumb[];
  body: string;
  /** More schema.org details about the page. */
  schema?: object[];
  isHidden?: boolean;
}

const ICON = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23ff8a5c'/%3E%3Cg fill='none' stroke='%2311142b' stroke-width='5' stroke-linecap='round'%3E%3Cpath d='M16 38a16 16 0 0 1 32 0M8 48c8-6 16 6 24 0s16 6 24 0'/%3E%3C/g%3E%3C/svg%3E`;

const CSS = `
:root{--ink:#11142b;--raise:#1d2145;--line:#3a3f70;--text:#fff5e6;--soft:#c3c1dd;--accent:#ffb84d;--display:Afterglow,'Avenir Next Condensed','Arial Narrow','Roboto Condensed',sans-serif-condensed,sans-serif;color-scheme:dark}
*{box-sizing:border-box}html{scroll-padding-top:76px}
body{margin:0;background:var(--ink);color:var(--text);font:17px/1.6 'Avenir Next','Segoe UI',system-ui,sans-serif}
a{color:var(--accent)}a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
header.top{position:sticky;top:0;z-index:5;background:linear-gradient(98deg,#ff6f5b,#ff9a55 45%,#ffcf75);color:#11142b}
header.top div{max-width:1080px;margin:auto;padding:11px 20px;display:flex;align-items:center;gap:18px;flex-wrap:wrap}
header.top a{color:inherit;text-decoration:none}.brand{font:800 30px/1 var(--display);margin-right:auto}
.open{background:#11142b;color:#fff5e6!important;padding:8px 15px;border-radius:8px;font-weight:600}
main{max-width:1080px;margin:auto;padding:20px 20px 60px}
nav.crumbs{font-size:15px;color:var(--soft)}nav.crumbs a{color:inherit}
h1{font:800 clamp(34px,6vw,52px)/1.03 var(--display);margin:12px 0 12px;text-wrap:balance}
h2{font:800 31px/1.1 var(--display);margin:46px 0 14px}h3{font-size:20px;line-height:1.3;margin:0 0 2px}
p{margin:0 0 12px;max-width:68ch}.soft{color:var(--soft);font-size:15px}
.lead{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:34px;align-items:start}.lead p:first-child{font-size:19px}
.map{width:100%;height:auto;max-height:470px;background:#123a56;border:1px solid var(--line);border-radius:14px;display:block}
article{padding:18px 0;border-top:1px solid var(--line)}article:target{background:var(--raise);margin:0 -14px;padding:18px 14px;border-radius:12px}
ol{margin:6px 0 12px;padding-left:24px;max-width:66ch}li{margin:3px 0}
.box{margin:0 0 10px;padding-left:12px;border-left:3px solid var(--line);max-width:66ch}.code{border-color:var(--accent)}.code b{font-size:19px;letter-spacing:.02em}
.links{font-size:14px;color:var(--soft);margin:0}.links a{color:inherit}
.head{display:flex;gap:16px;align-items:flex-start;justify-content:space-between;margin-bottom:8px}.head p{margin:0}.to-map{flex:none;display:inline-flex;align-items:center;gap:7px;padding:7px 13px;border:1px solid var(--accent);border-radius:9px;font-size:15px;font-weight:600;text-decoration:none;white-space:nowrap}.to-map:hover{background:var(--raise)}.to-map svg{width:18px;height:18px}.to-map.main{padding:11px 18px;font-size:17px;background:var(--accent);color:#2b1608}.to-map.main:hover{background:#ffc873}
ul.grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
ul.grid li{margin:0}ul.grid a{display:block;height:100%;padding:13px 15px;background:var(--raise);border:1px solid var(--line);border-radius:11px;text-decoration:none;color:var(--text)}
ul.grid a:hover{border-color:var(--accent)}ul.grid strong{display:block}ul.grid span{color:var(--soft);font-size:15px}
ul.names{columns:3 220px;gap:26px;margin:0 0 14px;padding-left:20px;font-size:15.5px}ul.names a{color:var(--text)}
.table{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:9px 14px 9px 0;border-bottom:1px solid var(--line);vertical-align:top}td b{white-space:nowrap}
footer a{color:inherit}details{margin:0 0 10px}summary{cursor:pointer;font-weight:600}pre{white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace;color:var(--soft);background:var(--raise);padding:14px;border-radius:10px}td:first-child{min-width:150px}footer{border-top:1px solid var(--line);color:var(--soft);font-size:15px}footer div{max-width:1080px;margin:auto;padding:20px}
ul.jump{list-style:none;display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 0;padding:0}ul.jump li{margin:0}ul.jump a{display:block;padding:6px 12px;border:1px solid var(--line);border-radius:8px;text-decoration:none;color:var(--text);font-size:15px}ul.jump a:hover{border-color:var(--accent)}
@media(max-width:520px){header.top div{gap:12px;padding:9px 14px;flex-wrap:nowrap}.brand{font-size:28px}header.top a{font-size:15px;white-space:nowrap}header.top .brand{font-size:28px}.open{padding:7px 11px}}
@media(max-width:760px){.lead{grid-template-columns:1fr}.map{max-height:360px}body{font-size:16px}}`.replace(
  /\n/g,
  '',
);

const json = (data: object) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

/** A plain page that needs no scripts, so every search engine and browser can read it. */
export function renderPage({
  path,
  title,
  description,
  heading,
  crumbs,
  body,
  schema = [],
  isHidden,
}: PageContent) {
  const url = SITE.url + path;
  const home = '../'.repeat(path.split('/').length - 1) || './';
  // The "not found" page can appear at any address, so its links can't be relative.
  const root = isHidden ? SITE.url : home;
  const trail = [{ name: 'Map', path: '' }, ...crumbs];
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [...trail, { name: heading, path }].map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: SITE.url + c.path,
    })),
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${isHidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta name="theme-color" content="#11142b">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE.url}share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${ICON}">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="apple-touch-icon" href="${root}icons/apple-touch-icon.png">
<style>@font-face{font-family:Afterglow;src:url(${root}guides/display.woff2) format('woff2');font-weight:800;font-display:swap}${CSS}</style>
${isHidden ? '' : [breadcrumbs, ...schema].map(json).join('\n')}
</head>
<body>
<svg hidden><symbol id="marker" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.2A7 7 0 0 1 19 9.8C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="9.8" r="2.4" fill="currentColor"/></symbol></svg>
<header class="top"><div><a class="brand" href="${root}">Afterglow</a><a href="${root}guides/">All guides</a><a class="open" href="${root}">Open the map</a></div></header>
<main>
<nav class="crumbs" aria-label="Breadcrumb">${trail.map((c) => `<a href="${root}${c.path}">${esc(c.name)}</a>`).join(' › ')}</nav>
<h1>${esc(heading)}</h1>
${body}
</main>
<footer><div><p>The facts here come from published fan guides and were last updated on ${new Date(`${SITE.updated}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}. We haven't checked them in the game ourselves.</p>
<p>Afterglow is an unofficial fan project with no connection to Rockstar Games or Take-Two. Grand Theft Auto and its place and item names belong to their owners. <a href="${root}credits/">Credits and licences</a></p></div></footer>
</body>
</html>
`;
}
