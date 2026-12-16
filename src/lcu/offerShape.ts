// T502 (owner 2026-12-16 «نعم، أضفه»): what a shared offer round may contain. An offer round is one line of offer-log.jsonl: the cards
// a player was offered and the one taken. Checked by the app before sending and by the server before storing, since anyone can send
// anything: only known keys pass, so a name or an account id cannot travel inside a round. Riot's game id never leaves the machine:
// the round carries the shared game's own number (shareId), or 0 when the game was never collected here.

import { hash53 } from './gameShape.js';

export interface SharedOffer {
  v: 1;
  /** The round's own number, from what it holds: a repeat is kept once. */
  id: number;
  /** When the card was taken, to the hour. */
  at: number;
  /** The shared number of the game it was played in (gameShape.shareId), or 0 when unknown. */
  game: number;
  champion: number;
  held: number[];
  offered: number[];
  picked: number;
  /** The app's fit for each offered card (0-100). */
  fit?: { id: number; pct: number }[];
  keys?: Record<string, 'Q' | 'W' | 'E'>;
  /** Which scorer made the shown numbers: one of the app's own names, never free text. */
  scorer?: string;
  /** Only with game 0: a number made from the sender's own line, so two players' look-alike rounds with no game are both kept
   *  (Codex review P2). It says nothing about the sender. */
  n?: number;
}

const KEYS = new Set(['v', 'id', 'at', 'game', 'champion', 'held', 'offered', 'picked', 'fit', 'keys', 'scorer', 'n']);
const SCORER = /^(?:tree|T\d{3}-\d{1,2})$/;
export const MAX_AGE = 400 * 86_400_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const MAX_OFFER = 8;
const MAX_HELD = 6;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) < 1_000_000;
const idList = (v: unknown, max: number): v is number[] => Array.isArray(v) && v.length <= max && v.every(isId) && new Set(v).size === v.length;
const sorted = (v: number[]) => [...v].sort((a, b) => a - b);

/** The round's number: the same for the same round whoever sends it and however often. */
export const offerId = (o: Pick<SharedOffer, 'game' | 'at' | 'champion' | 'held' | 'offered' | 'picked' | 'n'>): number =>
  hash53(JSON.stringify([o.game, o.at, o.champion, sorted(o.held), sorted(o.offered), o.picked, o.n ?? 0]));

export function validSharedOffer(o: unknown, now = Date.now()): o is SharedOffer {
  if (!isObject(o) || !Object.keys(o).every((k) => KEYS.has(k))) return false;
  if (o.v !== 1) return false;
  if (typeof o.at !== 'number' || !Number.isSafeInteger(o.at) || o.at % HOUR !== 0 || o.at < now - MAX_AGE || o.at > now + DAY) return false;
  if (!Number.isSafeInteger(o.game) || (o.game as number) < 0) return false;
  if (!isId(o.champion) || o.champion > 5000) return false;
  if (!idList(o.held, MAX_HELD) || !idList(o.offered, MAX_OFFER) || !o.offered.length) return false;
  const offered = o.offered, held = o.held;
  if (!isId(o.picked) || !offered.includes(o.picked) || offered.some((id) => held.includes(id))) return false;
  if (o.fit !== undefined) {
    if (!Array.isArray(o.fit) || o.fit.length !== offered.length) return false;
    const seen = new Set<number>();
    for (const f of o.fit) {
      if (!isObject(f) || Object.keys(f).length !== 2 || !isId(f.id) || !offered.includes(f.id) || seen.has(f.id)) return false;
      if (!Number.isInteger(f.pct) || (f.pct as number) < 0 || (f.pct as number) > 100) return false;
      seen.add(f.id);
    }
  }
  if (o.keys !== undefined) {
    if (!isObject(o.keys) || !Object.keys(o.keys).length) return false;
    for (const [k, v] of Object.entries(o.keys)) {
      if (!/^[1-9]\d{0,5}$/.test(k) || !offered.includes(Number(k)) || (v !== 'Q' && v !== 'W' && v !== 'E')) return false;
    }
  }
  if (o.scorer !== undefined && !(typeof o.scorer === 'string' && SCORER.test(o.scorer))) return false;
  if (o.n !== undefined && (o.game !== 0 || !Number.isInteger(o.n) || (o.n as number) < 1 || (o.n as number) > 0xffffffff)) return false;
  if (o.game === 0 && o.n === undefined) return false;
  return o.id === offerId(o as unknown as SharedOffer);
}

/** One line of the local offer log as it may leave the machine, or undefined when the line is not a round. `game` is the shared
 *  number of its game (0 when unknown): Riot's game id, the exact time and the reader's own keys stay here. */
export function toSharedOffer(line: unknown, game: number, now = Date.now(), text = JSON.stringify(line)): SharedOffer | undefined {
  if (!isObject(line)) return undefined;
  const at = typeof line.at === 'string' ? Date.parse(line.at) : NaN;
  if (!Number.isFinite(at)) return undefined;
  const o: Record<string, unknown> = { v: 1, at: at - (at % HOUR), game, champion: line.championId, held: line.held, offered: line.offered, picked: line.picked };
  if (Array.isArray(line.fit)) o.fit = line.fit.map((f) => (isObject(f) ? { id: f.id, pct: typeof f.pct === 'number' ? Math.round(f.pct) : f.pct } : f));
  if (isObject(line.keys) && Object.keys(line.keys).length) o.keys = line.keys;
  if (typeof line.scorer === 'string' && SCORER.test(line.scorer)) o.scorer = line.scorer;
  if (game === 0) o.n = (hash53(text) % 0xffffffff) + 1;
  if (!idList(o.held, MAX_HELD) || !idList(o.offered, MAX_OFFER) || !isId(o.picked) || !isId(o.champion) || !Number.isSafeInteger(game) || game < 0) return undefined;
  o.id = offerId(o as unknown as SharedOffer);
  return validSharedOffer(o, now) ? o : undefined;
}
