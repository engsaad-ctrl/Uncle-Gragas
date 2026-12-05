// The profile page the window shows: the client's raw profile joined with names and icons.

import { CHAMPION_KITS } from '../ai/championKits.js';
import { PERFORMANCE } from '../ai/performanceData.js';
import type { MatchRow, RankedQueue, RawProfile } from '../lcu/profile.js';
import { isMayhemMatch, performanceOf, type Performance, type PerformanceTable } from './performance.js';
import { assetUrl } from '../texts/assets.js';
import type { ChampionListEntry, NamedText } from '../texts/champions.js';
import type { ItemText } from '../texts/items.js';

export interface MatchView extends Omit<MatchRow, 'items' | 'spells' | 'championId' | 'augments'> {
  champion: ChampionListEntry | null;
  queue: string;
  items: NamedText[];
  spells: NamedText[];
  augments: NamedText[];
  /** Mayhem games only: his number from 100 against players of the same champion and result (src/app/performance.ts). */
  perf?: Performance;
}

/** His number for one match row, or undefined outside Mayhem, for a short game or a champion the table lacks. */
export const matchPerformance = (m: MatchRow, table: PerformanceTable = PERFORMANCE): Performance | undefined =>
  isMayhemMatch(m) ? performanceOf(table, m.championId, m.win, { ...m, ...(m.enemies ? { enemyFront: frontlineCount(m.enemies) } : {}) }) : undefined;

/** Frontline champions (their kits' «frontline» trait, the same list the table was built with) among these. */
const FRONTLINE = new Set(CHAMPION_KITS.filter((k) => k.traits.includes('frontline')).map((k) => k.id));
export const frontlineCount = (ids: readonly number[]) => ids.filter((id) => FRONTLINE.has(id)).length;

export interface ProfilePage {
  puuid: string;
  gameName: string;
  tagLine: string;
  level: number;
  iconUrl: string;
  ranked: RankedQueue[];
  matches: MatchView[];
  /** Over the matches shown. */
  summary: { games: number; wins: number; kills: number; deaths: number; assists: number; top: { champion: ChampionListEntry; games: number; wins: number }[];
    /** The mean of his Mayhem numbers over the matches shown, and how many had one. */
    perf?: { score: number; games: number } };
  recent: { puuid: string; gameName: string; tagLine: string; champion: ChampionListEntry | null; playedAt: number }[];
  /** True for the logged-in player. */
  me: boolean;
}

// Queue ids as the client reports them (2026-10). Unknown ids fall back to the game mode's name.
const QUEUES: Record<number, string> = {
  420: 'Ranked Solo/Duo', 440: 'Ranked Flex', 400: 'Normal Draft', 430: 'Normal Blind', 490: 'Quickplay', 480: 'Swiftplay',
  450: 'ARAM', 2400: 'ARAM Mayhem', 1700: 'Arena', 1710: 'Arena', 900: 'URF', 1900: 'URF', 1300: 'Nexus Blitz', 0: 'Custom',
  830: 'Co-op vs AI', 840: 'Co-op vs AI', 850: 'Co-op vs AI', 870: 'Co-op vs AI', 880: 'Co-op vs AI', 890: 'Co-op vs AI',
};
const MODES: Record<string, string> = { CLASSIC: "Summoner's Rift", ARAM: 'ARAM', CHERRY: 'Arena', KIWI: 'ARAM Mayhem', URF: 'URF' };

export const profileIconUrl = (id: number) => assetUrl(`/lol-game-data/assets/v1/profile-icons/${id}.jpg`);

export function composeProfile(
  raw: RawProfile,
  champions: ChampionListEntry[],
  items: Map<number, ItemText>,
  spells: Map<number, NamedText>,
  me: boolean,
  augments: Map<number, NamedText> = new Map(),
): ProfilePage {
  const champ = new Map(champions.map((c) => [c.id, c]));
  const item = (id: number): NamedText[] => {
    const t = items.get(id);
    return t ? [{ id, name: t.name, enName: t.enName, html: t.html, iconUrl: assetUrl(t.iconPath) }] : [];
  };
  const matches: MatchView[] = raw.matches.map((row) => {
    const { items: ids, spells: sp, augments: augs, championId, ...m } = row;
    const perf = matchPerformance(row);
    return {
      ...m,
      champion: champ.get(championId) ?? null,
      queue: QUEUES[m.queueId] ?? MODES[m.gameMode] ?? m.gameMode,
      items: ids.flatMap(item),
      spells: sp.flatMap((id) => (spells.has(id) ? [spells.get(id)!] : [])),
      augments: augs.flatMap((id) => (augments.has(id) ? [augments.get(id)!] : [])),
      ...(perf ? { perf } : {}),
    };
  });
  const scored = matches.flatMap((m) => (m.perf ? [m.perf.score] : []));
  const byChamp = new Map<number, { champion: ChampionListEntry; games: number; wins: number }>();
  for (const m of matches) {
    if (!m.champion) continue;
    const t = byChamp.get(m.champion.id) ?? { champion: m.champion, games: 0, wins: 0 };
    t.games++;
    if (m.win) t.wins++;
    byChamp.set(m.champion.id, t);
  }
  const sum = (f: (m: MatchView) => number) => matches.reduce((a, m) => a + f(m), 0);
  return {
    puuid: raw.puuid,
    gameName: raw.gameName,
    tagLine: raw.tagLine,
    level: raw.level,
    iconUrl: profileIconUrl(raw.iconId),
    ranked: raw.ranked,
    matches,
    summary: {
      games: matches.length,
      wins: matches.filter((m) => m.win).length,
      kills: sum((m) => m.kills),
      deaths: sum((m) => m.deaths),
      assists: sum((m) => m.assists),
      top: [...byChamp.values()].sort((a, b) => b.games - a.games || b.wins - a.wins).slice(0, 5),
      ...(scored.length ? { perf: { score: Math.round(scored.reduce((a, b) => a + b, 0) / scored.length), games: scored.length } } : {}),
    },
    recent: raw.recent.slice(0, 20).map((r) => ({ puuid: r.puuid, gameName: r.gameName, tagLine: r.tagLine, champion: champ.get(r.championId) ?? null, playedAt: r.playedAt })),
    me,
  };
}
