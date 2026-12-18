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
  /** Sits under the heading, at the top of the page. */
  intro: string;
  /** Sits beside the heading: usually the map. */
  aside?: string;
  body: string;
  /** More schema.org details about the page. */
  schema?: object[];
  isHidden?: boolean;
  /** Whether the same page is also there as plain text. */
  hasPlainText?: boolean;
}

const CSS = `
:root{--ink:#0e0d1d;--raise:#1c1a35;--lift:#2a2749;--line:#3d3964;--text:#f7f2ff;--soft:#c8bfec;--accent:#ffb3c7;--cream:#fff5c9;--card:linear-gradient(180deg,#2b274b,#1d1a37);--display:Afterglow,'Avenir Next Condensed','Arial Narrow','Roboto Condensed',sans-serif-condensed,sans-serif;color-scheme:dark}
*{box-sizing:border-box}html{scroll-padding-top:78px}
body{margin:0;background:linear-gradient(180deg,#1c1936 0,#12102440 1100px,var(--ink) 1500px) var(--ink);color:var(--text);font:16.5px/1.6 'Avenir Next','Segoe UI',system-ui,sans-serif}
a{color:var(--accent)}a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
p{margin:0 0 12px}.soft{color:var(--soft);font-size:15px}li{margin:3px 0}
header.top{position:sticky;top:0;z-index:5;background:#120f26e8;backdrop-filter:blur(12px);border-bottom:1px solid #ffffff14;color:#fff}
header.top div{max-width:1120px;margin:auto;padding:10px 24px;display:flex;align-items:center;gap:20px}
header.top a{color:inherit;text-decoration:none;font-weight:600;white-space:nowrap}header.top .brand{font:800 29px/1 var(--display);letter-spacing:.02em;text-transform:uppercase;color:var(--cream);margin-right:auto}
header.top .open{background:var(--accent);color:#2b0f22;padding:8px 17px;border-radius:99px}header.top .open:hover{background:#ffc9d7}
.hero{border-bottom:1px solid #ffffff1f}
.in{max-width:1120px;margin:auto;padding:30px 24px 38px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:52px;align-items:center}
.in p{max-width:60ch}.in>div>p:first-of-type{font-size:18.5px}
nav.crumbs{font-size:14.5px;color:#e5daff}nav.crumbs a{color:inherit}
h1{font:800 clamp(38px,5.4vw,62px)/.98 var(--display);letter-spacing:.005em;text-transform:uppercase;color:var(--cream);margin:10px 0 14px;text-wrap:balance}.in .soft{color:#ded3fb}
.map{height:400px;width:auto;max-width:100%;background:#2a3059;border:1px solid #ffffff40;border-radius:18px;display:block;box-shadow:0 14px 40px #0007}
.map circle{transition:r .12s}.map a:hover circle{stroke:#0e0d1d}
main{max-width:1120px;margin:auto;padding:8px 24px 64px}main>p,main>ul:not([class]){max-width:72ch}
h3.sub{margin:26px 0 10px}details.chapter{margin:0 0 6px;border-bottom:1px solid var(--line)}details.chapter>summary{list-style:none;display:flex;align-items:center;gap:12px}details.chapter>summary::-webkit-details-marker{display:none}details.chapter>summary::before{content:'+';flex:none;width:30px;height:30px;border:1px solid var(--accent);border-radius:50%;font:600 21px/27px inherit;text-align:center;color:var(--accent)}details.chapter[open]>summary::before{content:'−'}details.chapter>summary h2{margin:22px 0}details.chapter[open]{padding-bottom:22px}h2{font:800 33px/1.08 var(--display);letter-spacing:.01em;text-transform:uppercase;color:var(--cream);margin:46px 0 16px}h3{font-size:19px;line-height:1.3;margin:0}
.cards{align-items:start;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(430px,100%),1fr));gap:16px}.cards.small{grid-template-columns:repeat(auto-fill,minmax(min(310px,100%),1fr));gap:13px}
article{display:flex;flex-direction:column;padding:18px 20px 16px;background:var(--card);border:1px solid var(--line);border-radius:16px}
article.full{grid-column:1/-1}article:target{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}article p:last-child{margin-bottom:0}
.cards.small h3 a{color:var(--text);text-decoration:none}.cards.small h3 a:hover{color:var(--accent)}.cards.small p{font-size:15.5px}
.head{display:flex;gap:14px;align-items:flex-start;justify-content:space-between;margin-bottom:10px}.head p{margin:1px 0 0}
ol{margin:0 0 14px;padding:0;list-style:none;counter-reset:s}ol li{counter-increment:s;position:relative;padding-left:33px;margin:0 0 7px}ol li::before{content:counter(s);position:absolute;left:0;top:2px;width:22px;height:22px;border-radius:6px;background:var(--lift);color:var(--accent);font:800 14px/22px var(--display);text-align:center}
ol.how{padding:20px 22px 12px;background:var(--card);border:1px solid var(--line);border-radius:14px;columns:2 340px;column-gap:44px}ol.how li{break-inside:avoid;margin-bottom:11px}
.box{margin:0 0 10px;padding:9px 13px;background:var(--lift);border-radius:9px;font-size:15px}.code{background:#45294f}.code b{font-size:18px;letter-spacing:.02em;color:var(--accent)}
.links{margin-top:auto;padding-top:4px;font-size:13.5px;color:var(--soft)}.links a{color:inherit}
.to-map{flex:none;display:inline-flex;align-items:center;gap:6px;padding:6px 13px;border:1px solid var(--accent);border-radius:99px;font-size:14.5px;font-weight:600;text-decoration:none;white-space:nowrap}.to-map:hover{background:var(--lift)}.to-map svg{width:17px;height:17px}
.to-map.main{margin-top:6px;padding:11px 19px;font-size:17px;background:var(--accent);color:#2b0f22}.to-map.main:hover{background:#ffc9d7}
ul.jump{list-style:none;display:flex;flex-wrap:wrap;gap:7px;margin:12px 0 0;padding:0}ul.jump li{margin:0}ul.jump a{display:block;padding:5px 13px;background:#130f29a6;border:1px solid #ffffff3d;border-radius:99px;text-decoration:none;color:var(--text);font-size:14.5px}ul.jump a:hover{border-color:var(--accent)}
ul.grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(245px,100%),1fr));gap:12px}ul.grid li{margin:0}ul.grid a{display:block;height:100%;padding:14px 17px;background:var(--card);border:1px solid var(--line);border-radius:11px;text-decoration:none;color:var(--text)}
ul.grid a:hover{background:var(--lift)}ul.grid strong{display:block;font-size:17px;line-height:1.35}ul.grid a[style] strong::before{content:'';display:inline-block;width:10px;height:10px;margin-right:9px;border-radius:50%;background:var(--c)}ul.grid span{color:var(--soft);font-size:14.5px}
ul.names{columns:4 210px;gap:26px;margin:8px 0 16px;padding-left:18px;font-size:15px}ul.names a{color:var(--text);text-decoration-color:var(--line)}
.table{overflow-x:auto;margin:4px 0 12px}table{border-collapse:collapse;width:100%;font-size:15.5px}th,td{text-align:left;padding:9px 16px 9px 0;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--soft);font-size:14px}td:first-child{min-width:130px}td b{color:var(--accent)}tr:target{background:var(--lift)}
details{margin:0 0 10px}summary{cursor:pointer;font-weight:600}pre{white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace;color:var(--soft);background:var(--raise);padding:14px;border-radius:10px}
footer{border-top:1px solid var(--line);color:var(--soft);font-size:14.5px}footer a{color:inherit}footer div{max-width:1120px;margin:auto;padding:22px 24px}footer p{max-width:80ch}
.videos{list-style:none;margin:0 0 10px;padding:0;font-size:15px}.videos li{margin:0 0 5px}.videos a{text-decoration:none}.videos a:hover{text-decoration:underline}.videos span{color:var(--soft);font-size:13.5px}ul.tips{margin:0 0 12px;padding-left:20px;font-size:15.5px}
.kind{margin:0 0 16px;padding:20px 22px 14px;background:var(--card);border:1px solid var(--line);border-radius:16px}.kind h3{font-size:21px;margin-bottom:8px}.kind ol{columns:2 340px;column-gap:44px}.kind ol li{break-inside:avoid}.kind p{max-width:78ch}
.acts{flex:none;display:inline-flex;flex-direction:column;gap:7px}p>.acts{flex-flow:row wrap}.tick{flex:none;display:inline-grid;place-items:center;width:28px;height:28px;margin:-3px 9px -3px 0;padding:0;vertical-align:middle;border:1.5px solid #7a6fb0;border-radius:50%;background:none;color:#7a6fb0;font:inherit;font-size:14.5px;font-weight:600;cursor:pointer}.tick svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.tick.wide{display:inline-flex;align-items:center;justify-content:center;gap:5px;width:auto;height:auto;margin:0;padding:6px 13px;border-radius:99px;color:var(--soft)}p>.acts .tick{margin-top:6px;padding:11px 19px;font-size:17px}.tick:not(.wide)[aria-pressed=false] svg{opacity:.5}td:has(>.tick){position:relative;padding-left:39px}td>.tick{position:absolute;left:0;top:7px;margin:0}.tick:hover{border-color:#7fd6a4;color:#a9f0c8}.tick[aria-pressed=true]{background:#2f9e68;border-color:#2f9e68;color:#fff}.tick:focus-visible{outline:2px solid var(--accent);outline-offset:2px}article.done{border-color:#2f9e6899}.read ul.names{list-style:none;padding-left:0}.read ul.names li{display:flex;align-items:center;min-height:34px;break-inside:avoid}
.read header.top,.read .in>div>p>a.to-map.main[href$="/"]{display:none}.read html,.read{scroll-padding-top:16px}.read .in{padding-top:20px}
@media(max-width:820px){.in{grid-template-columns:minmax(0,1fr);gap:24px;padding:20px 18px 26px}.map{width:100%;height:auto;max-height:none}ul.jump{flex-wrap:nowrap;overflow-x:auto;margin:14px -18px 0;padding:0 18px 4px;scrollbar-width:none}ul.jump a{white-space:nowrap}main{padding:4px 18px 50px}h2{margin-top:36px;font-size:31px}}
@media(max-width:520px){body{font-size:16px}header.top div{gap:13px;padding:9px 14px}header.top a{font-size:15px}header.top .brand{font-size:27px}header.top .open{padding:7px 11px}article{padding:15px 15px 14px}th,td{padding-right:11px}td:first-child{min-width:104px}}`.replace(
  /\n/g,
  '',
);

const json = (data: object) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

/**
 * Pages work without any script. Inside the app's own reading panel, this one hands links to the map, to other pages
 * and to videos over to the app, and tells it how far down someone has read. Beside everything that's on the map it
 * puts a tick, which shows and sets whether it's been found. It looks for the panel at once, because a
 * tap can come before the page has finished loading. From a file it can't look, so it waits for the app to say hello.
 */
const IN_READER = `(function(){
var on=0,ticked=0,timer,here=location.href.split('#')[0];
function tell(m){m.scroll=Math.round(scrollY);parent.postMessage(m,'*')}
function pins(){
return [].filter.call(document.querySelectorAll('a[href*="#pin="]'),function(a){return !a.hasAttribute('data-plain')&&!a.ownerSVGElement})}
function addTicks(){
pins().forEach(function(a){
var b=document.createElement('button'),main=a.classList.contains('to-map');
b.className='tick'+(main?' wide':'');b.type='button';
b.dataset.id=decodeURIComponent(a.href.split('#pin=')[1]);
b.dataset.name=(a.getAttribute('aria-label')||a.textContent).replace(/^Show (.*) on the map$/,'$1');
b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.700 4.700L19 7.800"/></svg>'+(main?'<span></span>':'');
if(main){var s=document.createElement('span');s.className='acts';a.replaceWith(s);s.append(a,b)}else a.before(b)});
document.querySelectorAll('[data-tick]').forEach(function(s){
var b=document.createElement('button');b.className='tick wide';b.type='button';b.dataset.id=s.dataset.tick;b.dataset.name=s.dataset.name;
b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.700 4.700L19 7.800"/></svg><span></span>';s.append(b)})}
function showFound(ids){
if(!ticked){ticked=1;addTicks();reveal()}
var has={};ids.forEach(function(i){has[i]=1});
document.querySelectorAll('.tick').forEach(function(b){
var f=!!has[b.dataset.id],t=b.querySelector('span'),box=b.closest('article');
b.setAttribute('aria-pressed',f);b.title=f?'Found. Tap to undo':'Mark as found';
b.setAttribute('aria-label',b.dataset.name+(f?': found':': mark as found'));
var todo=b.parentNode.hasAttribute('data-tick');if(t){t.textContent=f?(todo?'Done':'Found'):(todo?'Mark done':'Mark found');if(box)box.classList.toggle('done',f)}})}
function reveal(){
var h=document.getElementById(decodeURIComponent(location.hash.slice(1))),d=h&&h.closest('details');
if(d)d.open=true;if(h)h.scrollIntoView()}
function greet(){
document.documentElement.classList.add('read');
var home=new URL(document.querySelector('.brand').getAttribute('href'),location.href).href;
parent.postMessage({page:here,title:document.querySelector('h1').textContent.replace(/^GTA 6 /,'').replace(/^./,function(c){return c.toUpperCase()})},'*');
if(on)return;on=1;
addEventListener('scroll',function(){clearTimeout(timer);timer=setTimeout(function(){tell({})},120)},{passive:true});
addEventListener('click',function(c){
var b=c.target.closest&&c.target.closest('.tick');
if(b)return tell({found:b.dataset.id});
var a=c.target.closest&&c.target.closest('a');
if(!a||!a.href||c.metaKey||c.ctrlKey||c.shiftKey)return;
var u=a.href.split('#');
if(u[0]===here){c.preventDefault();location.replace(a.href);reveal()}
else if(u[0]===home||u[0]===home+'index.html'){c.preventDefault();tell({map:u[1]?'#'+u[1]:''})}
else if(a.closest('.videos')){c.preventDefault();tell({video:a.href,name:a.textContent})}
else if(a.href.indexOf(home)){a.target='_blank';a.rel='noopener'}
else{c.preventDefault();tell({open:a.href})}
})}
addEventListener('message',function(e){
if(e.source!==parent||parent===window)return;
if(e.data==='afterglow:reader')greet();
else if(e.data){
if(e.data.found)showFound(e.data.found);
if(e.data.scroll>=0)scrollTo(0,e.data.scroll)}});
try{if(parent!==window&&parent.document.getElementById('reader'))greet()}catch(e){}
})()`.replace(/\n/g, '');

/** A plain page that needs no scripts, so every search engine and browser can read it. */
export function renderPage({
  path,
  title,
  description,
  heading,
  crumbs,
  intro,
  aside = '',
  body,
  schema = [],
  isHidden,
  hasPlainText,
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
  const page = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: heading,
    description,
    url,
    inLanguage: 'en',
    dateModified: SITE.updated,
    isAccessibleForFree: true,
    about: { '@type': 'VideoGame', name: 'Grand Theft Auto VI', alternateName: ['GTA 6', 'GTA VI'] },
    isPartOf: { '@type': 'WebSite', name: SITE.name, url: SITE.url },
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${isHidden ? '<meta name="robots" content="noindex">' : `<meta name="robots" content="max-snippet:-1, max-image-preview:large">\n<link rel="canonical" href="${url}">`}
${hasPlainText ? `<link rel="alternate" type="text/markdown" href="${url}index.md">\n` : ''}<link rel="describedby" type="text/markdown" href="${root}llms.txt">
<meta name="theme-color" content="#0e0d1d">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE.url}share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="${root}icons/icon.svg">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="apple-touch-icon" href="${root}icons/apple-touch-icon.png">
<style>@font-face{font-family:Afterglow;src:url(${root}guides/display.woff2) format('woff2');font-weight:800;font-display:swap}${CSS}.hero{background:linear-gradient(90deg,#1b1237f2 0,#2b1a4ce6 42%,#4b2a6a8c 100%),url(${root}sunset.svg) center 72%/cover #4b2a6a}</style>
${isHidden ? '' : [page, breadcrumbs, ...schema].map(json).join('\n')}
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="marker" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.2A7 7 0 0 1 19 9.8C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="9.8" r="2.4" fill="currentColor"/></symbol></svg>
<header class="top"><div><a class="brand" href="${root}">Afterglow</a><a href="${root}guides/">All guides</a><a class="open" href="${root}">Open the map</a></div></header>
<div class="hero"><div class="in"><div>
<nav class="crumbs" aria-label="Breadcrumb">${trail.map((c) => `<a href="${root}${c.path}">${esc(c.name)}</a>`).join(' › ')}</nav>
<h1>${esc(heading)}</h1>
${intro}</div>${aside}</div></div>
<main>
${body}
</main>
<footer><div><p>The facts here come from published fan guides and were last updated on ${new Date(`${SITE.updated}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}. We haven't checked them in the game ourselves.</p>
<p>Afterglow is an unofficial fan project with no connection to Rockstar Games or Take-Two. Grand Theft Auto and its place and item names belong to their owners. <a href="${root}credits/">Credits and licences</a></p></div></footer>
<script>${IN_READER}</script>
</body>
</html>
`;
}
