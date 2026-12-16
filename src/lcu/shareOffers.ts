// T502 (owner 2026-12-16 «نعم، أضفه وخلها يرسل الملفات القديمه اللي ع الجهاز، واذا ارسلها يحذفها»): shares the offer rounds of
// offer-log.jsonl with the players who turned sharing on. Every line already on the machine goes (old ones too), and a line the
// server took is removed from the file, so the file never grows. Only what toSharedOffer builds travels: no names, no accounts,
// not Riot's game id (the round carries the shared game's own number instead).
// A round waits until its game has been collected here, so it can be joined with the game's result; a round whose game never
// arrives goes after WAIT_FOR_GAME with no game number.

import { readFile, rename, writeFile } from 'node:fs/promises';
import { shareId } from './gameShape.js';
import type { MayhemGame } from './mayhemGames.js';
import { MAX_AGE, toSharedOffer, type SharedOffer } from './offerShape.js';

const BATCH = 100;
const NOT_READY = -1;
export const WAIT_FOR_GAME = 3 * 86_400_000;

type Fetch = typeof fetch;
type StoredGame = Pick<MayhemGame, 'id' | 'version' | 'players'>;

export interface ShareOffersOptions {
  now?: number;
  /** Runs the file's rewrite while nothing is appended to it (offerLog.exclusive); without it the rewrite runs at once. */
  exclusive?: <T>(fn: () => Promise<T>) => Promise<T>;
  /** Asked before every request: false (sharing was turned off meanwhile) stops the sending. */
  allowed?: () => boolean;
}

const readLines = async (file: string): Promise<string[]> => {
  const text = await readFile(file, 'utf8').catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'ENOENT') return '';
    throw err;
  });
  return text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim());
};

/**
 * Sends the rounds of `file` to `${url}/offers` and removes the sent lines from the file. `games` gives the games collected here
 * (read only when there is a round to send). A failure stops the sending; what the server already took is still removed.
 * A line leaves the file only when the server said it accepted it (Codex review P1): a batch it accepted in part is sent again
 * round by round, and a round it refuses stays. A round too old for the server to take (MAX_AGE) is removed unsent.
 */
export async function shareOffers(file: string, games: () => Promise<StoredGame[]>, url: string, fetchImpl: Fetch, opts: ShareOffersOptions = {}): Promise<{ sent: number; kept: number }> {
  const now = opts.now ?? Date.now();
  const lines = await readLines(file);
  if (!lines.length) return { sent: 0, kept: 0 };

  const parsed = lines.map((line) => {
    try {
      const raw = JSON.parse(line) as { gameId?: unknown; at?: unknown };
      return { line, raw, gameId: typeof raw.gameId === 'number' ? raw.gameId : undefined, at: typeof raw.at === 'string' ? Date.parse(raw.at) : NaN };
    } catch {
      return { line, raw: undefined, gameId: undefined, at: NaN };
    }
  });
  const shared = new Map<number, number>();
  for (const g of await games()) shared.set(g.id, shareId(g));

  const gone = new Map<string, number>();
  const drop = (line: string) => gone.set(line, (gone.get(line) ?? 0) + 1);
  const ready: { line: string; offer: SharedOffer }[] = [];
  for (const p of parsed) {
    if (!p.raw || p.gameId === undefined || !Number.isFinite(p.at)) continue; // not a round: left as it is
    if (now - p.at > MAX_AGE) { drop(p.line); continue; } // too old to be taken: it only takes room
    const game = shared.get(p.gameId);
    if (game === undefined && now - p.at < WAIT_FOR_GAME) continue; // its game may still be collected
    const offer = toSharedOffer(p.raw, game ?? 0, now, p.line);
    if (offer) ready.push({ line: p.line, offer });
  }

  let sent = 0;
  let failure: Error | undefined;
  /** How many of the rounds the server accepted; throws when it did not answer ok. */
  const post = async (offers: SharedOffer[]): Promise<number> => {
    const res = await fetchImpl(`${url}/offers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(offers) });
    // A server that does not take rounds yet (the app was released before the server): nothing is sent or removed, and it is no error.
    if (res.status === 404) return NOT_READY;
    if (!res.ok) throw new Error(`share offers: HTTP ${res.status}`);
    const body = (await res.json().catch(() => null)) as { accepted?: unknown } | null;
    return typeof body?.accepted === 'number' ? body.accepted : 0;
  };
  try {
    for (let i = 0; i < ready.length; i += BATCH) {
      if (opts.allowed && !opts.allowed()) break;
      const batch = ready.slice(i, i + BATCH);
      const took = await post(batch.map((b) => b.offer));
      if (took === NOT_READY) break;
      if (took === batch.length) {
        for (const b of batch) drop(b.line);
        sent += batch.length;
        continue;
      }
      // accepted in part: which ones is not told, so each goes alone (a repeat is kept once by the server)
      for (const b of batch) {
        if (opts.allowed && !opts.allowed()) break;
        if ((await post([b.offer])) === 1) { drop(b.line); sent++; }
      }
    }
  } catch (err) {
    failure = err instanceof Error ? err : new Error(String(err));
  }

  let kept = lines.length;
  if (gone.size) {
    // The file is read again under the lock: a round written while the rounds were on their way stays.
    const rewrite = async () => {
      const left = new Map(gone);
      const rest = (await readLines(file)).filter((line) => {
        const n = left.get(line) ?? 0;
        if (n > 0) left.set(line, n - 1);
        return n <= 0;
      });
      const tmp = `${file}.${process.pid}.share.tmp`;
      await writeFile(tmp, rest.length ? `${rest.join('\n')}\n` : '', 'utf8');
      await rename(tmp, file); // a crash mid-write leaves the old file whole
      kept = rest.length;
    };
    await (opts.exclusive ? opts.exclusive(rewrite) : rewrite());
  }
  if (failure) throw failure;
  return { sent, kept };
}
