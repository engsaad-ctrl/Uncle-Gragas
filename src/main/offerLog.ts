// T308 (owner 2026-11-30 «نعم، ابدأ»): the offer log. When he presses «اخترته» on an offer he typed into F7, main appends one line to
// offer-log.jsonl beside the collected games: the match's game id, his champion, the cards he held, the cards offered, the one he took,
// the tree's fit for each offered card and the Q/W/E he set on chosen-ability cards. Joined later with the collected games by game id, it
// shows whether the tree's advice matched his pick and how those games ended (the client's match history never holds the offers).
// No player name, account id or puuid is written: every id written must be a Mayhem augment main knows. Only during an active Mayhem match,
// for the champion and match counter main follows now, with a known game id.
// Codex review fixes: the page's match counter is checked (a stale page can't write into a newer match), ids are checked against the
// augment list, and a repeat that arrives while the first write is pending shares its result instead of being dropped.
import { appendFile } from 'node:fs/promises';
import { MAX_READS } from '../app/cardRound.js';

export const OFFER_LOG_VERSION = 1;
// Some maps offer four cards a round (T196d); T404's reader adds each reroll's new cards to the round, up to eight.
const MAX_OFFER = 8;
const MAX_HELD = 6;
const KEYS = new Set(['Q', 'W', 'E']);

export interface OfferEntry {
  v: number; at: string; gameId: number; championId: number;
  held: number[]; offered: number[]; picked: number;
  fit?: { id: number; pct: number }[]; keys?: Record<string, 'Q' | 'W' | 'E'>;
  /** T488: the shown win chance of each offered card (0-100) and the scorer that made it ("T488-2" for the hybrid, "tree" without it). */
  hy?: { id: number; pct: number }[]; scorer?: string;
  /** T404: each screen read of the round in order (the first offer, then each reroll), when the cards came from the reader. */
  reads?: number[][];
  /** T404: the reader round's own key (a random id, set by main, never from the page), so a round is never written twice across restarts. */
  sub?: string;
  /** Cards of the round he added by hand because the read missed them (owner 2026-12-05). */
  manual?: number[];
}
export interface OfferLogDeps {
  file: string;
  /** The running match's game id from the client; undefined when unknown. */
  gameId: () => number | undefined;
  /** The match counter main follows (MatchEpoch.value); the page sends the one it was built for. */
  epoch: () => number;
  /** The champion main follows now. */
  champion: () => number | undefined;
  /** A Mayhem match is running now. */
  active: () => boolean;
  /** True for a Mayhem augment id (so nothing but card ids reaches the file). */
  knownAugment: (id: number) => Promise<boolean>;
  now?: () => Date;
  append?: (file: string, line: string) => Promise<void>;
}

const rejected = (why: string) => new Error(`offer-rejected: ${why}`);
const isId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const ids = (v: unknown, max: number): number[] | undefined => {
  if (!Array.isArray(v) || v.length > max || !v.every(isId)) return undefined;
  return new Set(v).size === v.length ? [...v] : undefined;
};

/** T537: the cards he held after the last round the log has for this match and champion (that round's held cards, then the one he took). */
export function heldInLog(text: string, gameId: number, championId: number): number[] {
  let last: number[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let e: { gameId?: unknown; championId?: unknown; held?: unknown; picked?: unknown };
    try { e = JSON.parse(line) as typeof e; } catch { continue; }
    if (e?.gameId !== gameId || e.championId !== championId || !Array.isArray(e.held) || !isId(e.picked)) continue;
    last = [...new Set([...e.held.filter(isId), e.picked])];
  }
  return last;
}

/** Checks the page's entry against the match main sees; throws offer-rejected with the reason, never writes a partial line. */
export function parseOffer(raw: unknown, deps: Pick<OfferLogDeps, 'gameId' | 'champion' | 'active' | 'epoch'>, at: Date): OfferEntry {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : undefined;
  if (!r) throw rejected('bad entry');
  if (!deps.active()) throw rejected('no active Mayhem match');
  const gameId = deps.gameId(), championId = deps.champion();
  if (!isId(gameId) || !isId(championId)) throw rejected('match unknown');
  if (r.game !== deps.epoch()) throw rejected('another match');
  if (r.championId !== championId) throw rejected('another champion');
  const offered = ids(r.offered, MAX_OFFER), held = ids(r.held, MAX_HELD);
  // A typed offer is a choice (2+); a reader round may hold one card when only one was read (Codex review, mini read P1).
  if (!offered || offered.length < (r.reads === undefined ? 2 : 1)) throw rejected('offer needs 2 to 8 distinct cards');
  if (!held) throw rejected('bad held cards');
  if (!isId(r.picked) || !offered.includes(r.picked)) throw rejected('picked card not in the offer');
  if (offered.some((id) => held.includes(id))) throw rejected('an offered card is already held');
  const entry: OfferEntry = { v: OFFER_LOG_VERSION, at: at.toISOString(), gameId, championId, held, offered, picked: r.picked };
  if (r.fit !== undefined) {
    if (!Array.isArray(r.fit)) throw rejected('bad fit');
    const fit = r.fit.map((f) => (f && typeof f === 'object' ? (f as Record<string, unknown>) : {}));
    if (fit.length !== offered.length || !fit.every((f) => isId(f.id) && offered.includes(f.id) && typeof f.pct === 'number' && f.pct >= 0 && f.pct <= 100)
      || new Set(fit.map((f) => f.id)).size !== fit.length) throw rejected('bad fit');
    entry.fit = fit.map((f) => ({ id: f.id as number, pct: Math.round(f.pct as number) }));
  }
  if (r.hy !== undefined) {
    if (!Array.isArray(r.hy)) throw rejected('bad hy');
    const hy = r.hy.map((f) => (f && typeof f === 'object' ? (f as Record<string, unknown>) : {}));
    if (hy.length !== offered.length || !hy.every((f) => isId(f.id) && offered.includes(f.id) && typeof f.pct === 'number' && f.pct >= 0 && f.pct <= 100)
      || new Set(hy.map((f) => f.id)).size !== hy.length) throw rejected('bad hy');
    if (typeof r.scorer !== 'string' || !/^[A-Za-z0-9.-]{1,16}$/.test(r.scorer)) throw rejected('bad scorer');
    entry.hy = hy.map((f) => ({ id: f.id as number, pct: Math.round((f.pct as number) * 10) / 10 }));
    entry.scorer = r.scorer;
  }
  if (r.keys !== undefined) {
    if (!r.keys || typeof r.keys !== 'object' || Array.isArray(r.keys)) throw rejected('bad keys');
    const keys: Record<string, 'Q' | 'W' | 'E'> = {};
    for (const [k, v] of Object.entries(r.keys as Record<string, unknown>)) {
      const id = Number(k);
      if (!offered.includes(id) || typeof v !== 'string' || !KEYS.has(v)) throw rejected('bad keys');
      keys[String(id)] = v as 'Q' | 'W' | 'E'; // the canonical card id, not the page's spelling of it
    }
    if (Object.keys(keys).length) entry.keys = keys;
  }
  // Hand-added cards (a reader round only): offered cards, each once.
  const manual = r.manual === undefined ? [] : ids(r.manual, MAX_OFFER);
  if (!manual || (manual.length && r.reads === undefined) || manual.some((id) => !offered.includes(id))) throw rejected('bad manual');
  if (r.reads !== undefined) {
    // Every read holds offered cards only, and together with the hand-added cards they hold every offered card. A round of hand-added
    // cards only has no read.
    const reads = Array.isArray(r.reads) && r.reads.length <= MAX_READS ? r.reads.map((x) => ids(x, MAX_OFFER)) : undefined;
    if (!reads || (!reads.length && !manual.length) || reads.some((x) => !x || !x.length || x.some((id) => !offered.includes(id)))
      || offered.some((id) => !manual.includes(id) && !reads.some((x) => x!.includes(id)))) throw rejected('bad reads');
    entry.reads = reads as number[][];
  }
  if (manual.length) entry.manual = manual;
  return entry;
}

export function createOfferLog(deps: OfferLogDeps) {
  const append = deps.append ?? ((file: string, line: string) => appendFile(file, line, 'utf8'));
  /** Rounds written, or being written: a repeat waits for the same write instead of writing again. */
  const rounds = new Map<string, Promise<void>>();
  let writing: Promise<unknown> = Promise.resolve();
  /** The entry checked against the match now (and every id a known augment): what write() puts in the file, later if need be. */
  const check = async (raw: unknown): Promise<OfferEntry> => {
    const e = parseOffer(raw, deps, (deps.now ?? (() => new Date()))());
    const all = [...new Set([...e.held, ...e.offered])];
    if (!(await Promise.all(all.map((id) => deps.knownAugment(id)))).every(Boolean)) throw rejected('unknown augment');
    return e;
  };
  /** Appends a checked entry once per key; a repeat waits for the same write. The match is not checked again, so a retry after
   *  the match ended still writes the round as it was checked (Codex review 3). */
  const write = async (e: OfferEntry, key: string): Promise<{ saved: boolean }> => {
    const before = rounds.get(key);
    if (before) { await before; return { saved: false }; }
    const line = `${JSON.stringify(e)}\n`;
    // One write at a time, so two quick picks never interleave inside the file.
    const done = writing.then(() => append(deps.file, line));
    writing = done.catch(() => undefined);
    rounds.set(key, done);
    try { await done; } catch (err) { rounds.delete(key); throw err; }
    return { saved: true };
  };
  return {
    check,
    write,
    /** T502: runs fn while no line is being appended and holds later appends until it ends (sharing rewrites the file after sending). */
    exclusive<T>(fn: () => Promise<T>): Promise<T> {
      const done = writing.then(fn);
      writing = done.catch(() => undefined);
      return done;
    },
    /** Appends one checked line. A repeat of the same round (same match, held cards, offer and pick) is not written twice. */
    async record(raw: unknown): Promise<{ saved: boolean }> {
      const e = await check(raw);
      return write(e, JSON.stringify([e.gameId, [...e.held].sort(), [...e.offered].sort(), e.picked]));
    },
  };
}
export type OfferLog = ReturnType<typeof createOfferLog>;
