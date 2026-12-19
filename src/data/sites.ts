import { SOURCES } from './catalogue';

/** How the sites we learned from write their own names. */
const NAMES: Record<string, string> = {
  'powerpyx.com': 'PowerPyx',
  'gta6.fbritoferreira.com': 'Open GTA 6 Map',
  'theclick.gg': 'The Click',
  'gfinityesports.com': 'Gfinity',
  'gtabase.com': 'GTABase',
  'libertycity.net': 'LibertyCity.net',
  'finalboss.io': 'FinalBoss',
  'gta6heists.com': 'GTA 6 Heists',
  'meowdb.com': 'MeowDB',
  'gta.wiki': 'GTA Wiki',
  'gamertagmythras.com': 'GamerTag Mythras',
  'gtaboom.com': 'GTA BOOM',
  'op.gg': 'OP.GG, with GTADB data',
  'beebom.com': 'Beebom',
  'bloxodes.com': 'Bloxodes',
  'sortiraparis.com': 'Sortiraparis',
  'stealthygaming.com': 'Stealthy Gaming',
  'dexerto.com': 'Dexerto',
  'jeanropke.github.io': 'GTAVIMap by jeanropke',
  'gtaboss.gg': 'GTA Boss',
  'holdtoreset.com': 'Hold To Reset',
  'u7buy.com': 'U7BUY',
  'roonby.com': 'Roonby',
  'screenhype.co.uk': 'Screen Hype',
  'heistnotes.net': 'Heist Notes',
  'gamesfuze.com': 'GamesFuze',
  'fr.vgtimes.com': 'VGTimes',
  'vgtimes.com': 'VGTimes',
  'magicgameworld.com': 'Magic Game World',
  'techwiser.com': 'TechWiser',
  'gta6playertools.com': 'GTA 6 Player Tools',
  'itemlevel.net': 'Item Level',
  'allthings.how': 'All Things How',
  'gameriv.com': 'Gameriv',
  'manofmany.com': 'Man of Many',
  'mapmaster.io': 'MapMaster',
  'thegamehaus.com': 'The Game Haus',
  'noobfeed.com': 'NoobFeed',
  'prodigygamers.com': 'Prodigy Gamers',
  'xboxplay.games': 'XboxPlay',
  'openleonida.com': 'OpenLeonida',
  'thedroidguy.com': 'The Droid Guy',
  'pcgamer.com': 'PC Gamer',
  'neonlightsmedia.com': 'Neon Lights Media',
  'games.gg': 'GAMES.GG',
  'svg.com': 'SVG',
  'outputlag.com': 'Output Lag',
  'gtaplaybook.com': 'GTA Playbook',
  'powerupgaming.co.uk': 'Power Up Gaming',
  'theleonida.com': 'The Leonida',
  'gamertweak.com': 'Gamer Tweak',
  'giga.de': 'GIGA',
  'thetab.com': 'The Tab',
  'nerdschalk.com': 'Nerds Chalk',
  'kotaku.com': 'Kotaku',
  'igeeksblog.com': 'iGeeksBlog',
  'gamesradar.com': 'GamesRadar',
  'gamerant.com': 'Game Rant',
  'game8.jp': 'Game8',
  'game8.co': 'Game8',
  'thegamer.com': 'TheGamer',
  'youtube.com': 'YouTube',
  'altchar.com': 'AltChar',
  'gameleap.com': 'GameLeap',
  'gamewith.jp': 'GameWith',
  'gaming.net': 'Gaming.net',
  'gmtreks.com': 'GM Treks',
  'shacknews.com': 'Shacknews',
  'vice.com': 'VICE',
  'thebiglead.com': 'The Big Lead',
  'conquestcapped.com': 'ConquestCapped',
  'thegta6map.com': 'The GTA 6 Map',
  'vicehunters.com': 'Vice Hunters',
  'lootmapped.com': 'Lootmapped',
  'gta6map.io': 'gta6map.io',
  'gtabites.com': 'GTA Bites',
  'gta6streets.com': 'GTA 6 Streets',
  'leonidaexplorer.com': 'Leonida Explorer',
  'skycoach.gg': 'Skycoach',
  'gta-xtreme.com': 'GTA Xtreme',
  'gtascoop.com': 'GTA Scoop',
  'gamebrief.net': 'Game Brief',
  'keengamer.com': 'KeenGamer',
  'vicecityhustle.com': 'Vice City Hustle',
  'gtaculture.com': 'GTA Culture',
  'beatcopgame.com': 'Beat Cop Game',
  'egamers.io': 'eGamers.io',
  'gamerblurb.com': 'GamerBlurb',
  'gurugamer.com': 'GuruGamer',
  'ofzenandcomputing.com': 'Of Zen and Computing',
  'playday.one': 'DayOne',
  'sportskeeda.com': 'Sportskeeda',
  'orcz.com': 'Orcz',
};

export interface SourceLink {
  name: string;
  url: string;
}
export const siteOf = (url: string) => new URL(url).hostname.replace(/^(www|m)\./, '');
export const siteName = (url: string) => NAMES[siteOf(url)] ?? siteOf(url);

/** A source as a link, whether it's a key of the old list or a web address. */
export function sourceLink(source: string): SourceLink {
  const known = SOURCES[source];
  return known ? { name: known[0], url: known[1] } : { name: siteName(source), url: source };
}
/** One link for each site, so a pin doesn't list the same name three times. */
export function sourceLinks(sources: readonly string[]): SourceLink[] {
  const bySite = new Map<string, SourceLink>();
  // A page about this very pin wins over the same site's general page, which is listed first.
  for (const link of sources.map(sourceLink)) bySite.set(siteOf(link.url), link);
  return [...bySite.values()];
}

/** Other places to look something up. IGN doesn't let tools read its guide, so this searches it instead. */
export const lookUps = (name: string): SourceLink[] => {
  const words = encodeURIComponent(`GTA 6 ${name}`);
  return [
    { name: 'YouTube', url: `https://www.youtube.com/results?search_query=${words}` },
    { name: 'IGN', url: `https://www.google.com/search?q=site%3Aign.com+${words}` },
  ];
};
