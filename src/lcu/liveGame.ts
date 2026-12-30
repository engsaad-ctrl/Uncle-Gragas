// The game's own Live Client Data API (https://127.0.0.1:2999/liveclientdata), which Riot serves on this machine while a match runs:
// every player's champion and the items he holds right now. Read-only, no login. The owner, 2026-11-08: the engine reads the enemy's real items.
import { lcuCaller } from './client.js';
import { MAYHEM_MAX_LEVEL } from '../ai/augmentProgress.js';

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined);

export type LiveTeam = 'ORDER' | 'CHAOS';
export interface LivePlayer { items: number[]; level?: number; team?: LiveTeam }
/** The active player's skill ranks (activeplayer.abilities.X.abilityLevel), read only for him. */
export type LiveRanks = Partial<Record<'Q' | 'W' | 'E' | 'R', number>>;
/** belowThree: his live level was 1 or 2, before the first augment offer (the pick log's start). Kept apart from level, which stays 3 to MAYHEM_MAX_LEVEL (21 in Superfans). */
export interface LiveSnapshot { players: Record<string, LivePlayer>; active?: LivePlayer & { alias: string; ranks?: LiveRanks; belowThree?: true }; enemies?: Record<string, LivePlayer> }

/** Q W E R ranks from activeplayer.abilities; a missing or odd value is left out, never guessed. */
export function ranksFromLive(abilities: unknown): LiveRanks | undefined {
  const a = obj(abilities);
  if (!a) return undefined;
  const out: LiveRanks = {};
  for (const k of ['Q', 'W', 'E', 'R'] as const) { const v = obj(a[k])?.abilityLevel; if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 6) out[k] = v; }
  // All four or none: a skill left out would be read as rank 0 and the rest allocated around it.
  return Object.keys(out).length === 4 ? out : undefined;
}

const RUNNING = new Set(['GameStart', 'InProgress', 'Reconnect']);
/** The match is over and still on screen. WaitingForStats comes first in one match of six (his own log, 12-29). */
const ENDING = new Set(['WaitingForStats', 'PreEndOfGame', 'EndOfGame', 'TerminatedInError']);
/** T859: the phases whose session names a match, running or just over. */
export const namesMatch = (phase: string): boolean => RUNNING.has(phase) || ENDING.has(phase);
export const matchEnding = (phase: string): boolean => ENDING.has(phase);
/** The game id a client session carries, if any. */
const sessionId = (session: unknown): number | undefined => {
  const id = obj(obj(session)?.gameData)?.gameId;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : undefined;
};
/** A failed LCU poll is not a new match. Keep the epoch across disconnects and temporary live-API failures. */
/** Who plays what in a session's teams, as marks to compare two matches by; kept in memory only. */
const sessionPlayers = (session: unknown): string[] => {
  const data = obj(obj(session)?.gameData);
  return [data?.teamOne, data?.teamTwo].flatMap((t) => (Array.isArray(t) ? t : [])).map(obj).flatMap((p) => (Number(p?.championId) > 0 ? [`${typeof p?.puuid === 'string' ? p.puuid : ''}:${Number(p?.championId)}`] : []));
};
export class MatchEpoch {
  value = 0;
  /** T849: the last phase seen is surely outside a match. A failed poll or a lost client leaves it as it was. */
  between = false;
  /** T853: its end was seen (the end screen, or a lobby after it): what comes next is another match, unless its own id says so. */
  private ended = false;
  private id: number | undefined;
  /** T855, T857: the ids of the matches that surely ended. The client's session can carry one on into the next match. */
  private readonly retired = new Set<number>();
  /** T859: the players of the match now on, and of the one before it: a session that lost its id is still told by them. */
  private players = new Set<string>();
  private before = new Set<string>();
  /** T861: the id the end screen gave for the match it ends. */
  private over: number | undefined;
  /** Adds the players a session shows to its match, running or on its end screen (T861). The client can list them after its phase has changed. */
  remember(phase: string, session: unknown): void {
    const id = sessionId(session);
    if (ENDING.has(phase) ? this.ended && (id === undefined || id === this.id || id === this.over) : this.value > 0 && !this.ended && RUNNING.has(phase) && !this.holdsEnded(phase, session)) for (const p of sessionPlayers(session)) this.players.add(p);
  }
  /** T861: which match and players the page's teams belong to; it changes when the match gets its id, so what was read before that is read again. */
  get roster(): string { return this.between ? '' : `${this.value}|${this.id ?? ''}|${this.stale ? 'held' : ''}`; }
  /** T855: the session last seen in a match still held the ended match's id: its teams and id are not this match's. */
  stale = false;
  /** The client's game id of the current match, once read (T308: the offer log joins with the collected games by it). */
  get gameId(): number | undefined { return this.id; }
  /** T857: the session still holds a match that ended: neither its id, its teams nor his champion in it belong to the one now on. Asked before or after observe. */
  holdsEnded(phase: string, session: unknown): boolean {
    const id = sessionId(session);
    if (id === undefined) { const now = RUNNING.has(phase) ? sessionPlayers(session) : [], of = this.ended ? this.players : this.before; return now.length > 0 && now.every((p) => of.has(p) || this.before.has(p)); }
    return this.retired.has(id) && !(id === this.id && !this.between && !RUNNING.has(phase)); // the end screen still shows its own match
  }
  observe(phase: string, session: unknown): boolean {
    const read = sessionId(session);
    // The end screen still belongs to the match it ends; a lobby or champion selection is outside any. None may be a client starting again inside one.
    if (['Lobby', 'Matchmaking', 'ReadyCheck', 'ChampSelect'].includes(phase)) this.ended = this.between = true;
    if (ENDING.has(phase)) {
      this.ended = true;
      // T857: the end screen can be the first to name its match.
      if (this.value > 0 && !this.between && read !== undefined && !this.retired.has(read)) this.id ??= read;
      if (read !== undefined && !this.retired.has(read)) this.over = read;
      this.remember(phase, session);
      if (read !== undefined) this.retired.add(read);
    }
    if (this.ended && this.id !== undefined) this.retired.add(this.id);
    if (!RUNNING.has(phase)) return false;
    this.stale = this.holdsEnded(phase, session);
    // T865: only play begins a match or gives it its id: what the client holds while it loads or reconnects may be an older one's.
    if (phase !== 'InProgress') {
      // T867: a later id there (a server counts its games up) says the known match is over, though its end was not seen: a client lost across it.
      if (!this.stale && read !== undefined && this.id !== undefined && read > this.id) { this.ended = true; this.retired.add(this.id); }
      this.between = this.ended; return false;
    }
    const id = this.stale ? undefined : read;
    // No id to trust: it is a new match only after an end, or at the very first. One already running goes on.
    if (id === undefined) { if (!this.ended && this.value > 0) return false; }
    else if (!this.ended && this.value > 0 && (this.id === undefined || this.id === id)) { this.id = id; this.remember(phase, session); return false; } // the same match, or its id at last
    if (this.id !== undefined) this.retired.add(this.id); // T857: another id took its place
    if (this.players.size) { this.before = this.players; this.players = new Set(); }
    this.value++; this.id = id; this.over = undefined;
    this.ended = this.between = false;
    this.remember(phase, session);
    return true;
  }
}

/** Strip the live response down to game facts; names and player identifiers never leave this reader. */
export function playersByChampion(playerlist: unknown): Record<string, LivePlayer> {
  const out: Record<string, LivePlayer> = {};
  const duplicates = new Set<string>();
  for (const p of Array.isArray(playerlist) ? playerlist.map(obj) : []) {
    const alias = /displayname_(\w+)$/.exec(String(p?.rawChampionName ?? ''))?.[1];
    if (!alias || alias === '__proto__' || alias === 'constructor' || alias === 'prototype') continue;
    if (Object.hasOwn(out, alias) || duplicates.has(alias)) { delete out[alias]; duplicates.add(alias); continue; }
    const level = p?.level;
    const items = (Array.isArray(p?.items) ? p.items.map(obj) : []).flatMap((it) => typeof it?.itemID === 'number' && Number.isSafeInteger(it.itemID) && it.itemID > 0 ? [it.itemID] : []);
    out[alias] = { items, ...(typeof level === 'number' && Number.isInteger(level) && level >= 3 && level <= MAYHEM_MAX_LEVEL ? { level } : {}), ...(p?.team === 'ORDER' || p?.team === 'CHAOS' ? { team: p.team } : {}) };
  }
  return out;
}

/** Match the active player before removing identity. Champion alias alone is ambiguous in mirror matches. */
export function activeFromLive(active: unknown, playerlist: unknown): LiveSnapshot['active'] {
  const a = obj(active);
  if (!a || !Array.isArray(playerlist)) return undefined;
  const identity = (p: Json) => [
    typeof p.riotId === 'string' && p.riotId ? `riot:${p.riotId}` : undefined,
    typeof p.riotIdGameName === 'string' && p.riotIdGameName && typeof p.riotIdTagLine === 'string' && p.riotIdTagLine ? `riot:${p.riotIdGameName}#${p.riotIdTagLine}` : undefined,
    typeof p.summonerName === 'string' && p.summonerName ? `legacy:${p.summonerName}` : undefined,
  ].filter((s): s is string => s !== undefined);
  const players = playerlist.map(obj).filter((p): p is Json => p !== undefined);
  for (const key of identity(a)) {
    const matches = players.filter((p) => identity(p).includes(key) && (!key.startsWith('legacy:') || !identity(a).some((s) => s.startsWith('riot:')) || !identity(p).some((s) => s.startsWith('riot:'))));
    if (matches.length !== 1) continue;
    const [entry] = Object.entries(playersByChampion(matches));
    if (!entry) return undefined;
    const [alias, player] = entry;
    const level = a.level;
    const ranks = ranksFromLive(a.abilities);
    return { alias, ...player, ...(typeof level === 'number' && Number.isInteger(level) && level >= 3 && level <= MAYHEM_MAX_LEVEL ? { level } : {}), ...(level === 1 || level === 2 ? { belowThree: true as const } : {}), ...(ranks ? { ranks } : {}) };
  }
  return undefined;
}

export function snapshotFromLive(active: unknown, playerlist: unknown): LiveSnapshot | null {
  if (!Array.isArray(playerlist)) return null;
  const own = activeFromLive(active, playerlist);
  const enemyTeam = own?.team === 'ORDER' ? 'CHAOS' : own?.team === 'CHAOS' ? 'ORDER' : undefined;
  return { players: playersByChampion(playerlist), active: own, ...(enemyTeam ? { enemies: playersByChampion(playerlist.filter((p) => obj(p)?.team === enemyTeam)) } : {}) };
}

/** Two narrow official endpoints; identities are used transiently for matching and never returned or saved. */
export async function liveSnapshot(): Promise<LiveSnapshot | null> {
  const call = lcuCaller({ port: 2999, password: '' });
  const [list, active] = await Promise.all([
    call('GET', '/liveclientdata/playerlist').catch(() => null),
    call('GET', '/liveclientdata/activeplayer').catch(() => null),
  ]);
  return snapshotFromLive(active, list);
}

/** Each player's held item ids by his champion's alias (rawChampionName "game_character_displayname_MissFortune" -> MissFortune); the display name is in the client's language. */
export function itemsByChampion(playerlist: unknown): Record<string, number[]> {
  return Object.fromEntries(Object.entries(playersByChampion(playerlist)).map(([alias, p]) => [alias, p.items]));
}

/** The players' items now, or null when no match is running (the API answers only in game). */
export async function liveItems(): Promise<Record<string, number[]> | null> {
  const players = await livePlayers();
  return players ? Object.fromEntries(Object.entries(players).map(([alias, p]) => [alias, p.items])) : null;
}

export async function livePlayers(): Promise<Record<string, LivePlayer> | null> {
  const call = lcuCaller({ port: 2999, password: '' });
  const list = await call('GET', '/liveclientdata/playerlist').catch(() => null);
  return Array.isArray(list) ? playersByChampion(list) : null;
}
