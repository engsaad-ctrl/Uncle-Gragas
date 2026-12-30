// Both teams once a game is loaded (the loading screen onwards), from the client's gameflow session: the same players
// and champions the loading screen shows. Fields are read defensively; the player's team is the one with their champion.

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export interface GamePlayer {
  championId: number;
  /** Empty when the client hides it. */
  puuid: string;
  name: string;
}

/** His own champion in a loaded game, found by his puuid in the session's teams: the app opened, or the client came back, after
 *  champ select (owner 2026-12-04 «اذا سكرت البرنامج ورجعت فتحته مايعرف اني بقيم»). null when he is not listed or the client hides puuids. */
export function myChampionInGame(gameflow: unknown, puuid: string | null | undefined): number | null {
  if (!puuid) return null;
  const data = obj(obj(gameflow)?.gameData);
  for (const t of [data?.teamOne, data?.teamTwo]) {
    for (const p of (Array.isArray(t) ? t : []).map(obj)) {
      const id = Number(p?.championId) || 0;
      if (id > 0 && str(p?.puuid) === puuid) return id;
    }
  }
  return null;
}

/** T855: the fullest list seen of each side in one match; a later read with fewer players does not drop the known ones. */
export function fullestTeams<T>(kept: { mine: T[]; enemy: T[] } | undefined, now: { mine: T[]; enemy: T[] } | null): { mine: T[]; enemy: T[] } | null {
  if (!kept || !now) return now ?? kept ?? null;
  return { mine: now.mine.length >= kept.mine.length ? now.mine : kept.mine, enemy: now.enemy.length >= kept.enemy.length ? now.enemy : kept.enemy };
}

export function teamsInGame(gameflow: unknown, myChampion: number | null | undefined, myTeam?: 'ORDER' | 'CHAOS'): { mine: GamePlayer[]; enemy: GamePlayer[] } | null {
  const data = obj(obj(gameflow)?.gameData);
  const team = (v: unknown): GamePlayer[] =>
    (Array.isArray(v) ? v : []).map(obj).flatMap((p) => {
      const championId = Number(p?.championId) || 0;
      if (!championId) return [];
      return [{ championId, puuid: str(p?.puuid), name: str(p?.riotIdGameName) || str(p?.gameName) || str(p?.summonerName) }];
    });
  const one = team(data?.teamOne), two = team(data?.teamTwo);
  if (!myChampion || !one.length || !two.length) return null;
  if (myTeam === 'ORDER' && one.some((p) => p.championId === myChampion)) return { mine: one, enemy: two };
  if (myTeam === 'CHAOS' && two.some((p) => p.championId === myChampion)) return { mine: two, enemy: one };
  if (one.some((p) => p.championId === myChampion) && two.some((p) => p.championId === myChampion)) return null; // unknown side in a mirror: do not guess
  if (one.some((p) => p.championId === myChampion)) return { mine: one, enemy: two };
  if (two.some((p) => p.championId === myChampion)) return { mine: two, enemy: one };
  return null;
}
