// Shares Mayhem games between the players who turned it on: sends the games collected here, takes those of the others.
// Only what validGame allows travels: no names, no accounts. Runs after a collection, in the same queue, so the two
// never write the games file at once.

import { readFile, rename, writeFile } from 'node:fs/promises';
import { anonymous, shareId, validGame, validShared } from './gameShape.js';
import { readMayhemGames, type MayhemGame } from './mayhemGames.js';

const BATCH = 100;
const PAGES_PER_RUN = 5;
// shortcut: the whole file is read into memory, so taking stops here; dropping old patches from the file would lift it.
// Review 2026-12-05: only the two newest patches count. The stats read the newest patch alone, and counting every patch would
// have stopped taking friends' games about 1,300 games before the next patch.
export const MAX_STORED = 30_000;

const patchOf = (version: string) => version.split('.').slice(0, 2).join('.');
const patchOrder = (a: string, b: string) => {
  const [x, y] = [a, b].map((p) => p.split('.').map(Number));
  return x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0);
};
/** Games of the two newest patches in the file: what counts toward MAX_STORED. */
export function recentCount(games: { version: string }[]): number {
  const patches = [...new Set(games.map((g) => patchOf(g.version)))].filter((p) => /^\d+\.\d+$/.test(p)).sort(patchOrder).slice(-2);
  const keep = new Set(patches);
  return games.filter((g) => keep.has(patchOf(g.version))).length;
}

type Fetch = typeof fetch;

export async function shareGames(file: string, url: string, fetchImpl: Fetch, seen?: (games: MayhemGame[]) => void): Promise<{ sent: number; taken: number }> {
  const marks = `${file}.shared.json`;
  const saved = (await readFile(marks, 'utf8').then(JSON.parse, () => null)) as { sent?: number; after?: number } | null;
  let sentUpTo = saved?.sent ?? 0;
  let after = saved?.after ?? 0;
  const stored = await readMayhemGames(file);
  seen?.(stored); // T502: the offer rounds look their games up in this list instead of reading the file again
  const save = () => writeFile(marks, JSON.stringify({ sent: sentUpTo, after }));

  // A failure stops here with the marks saved: the next run goes on from them.
  let sent = 0;
  for (; sentUpTo < stored.length; sentUpTo = Math.min(sentUpTo + BATCH, stored.length)) {
    const games = stored.slice(sentUpTo, sentUpTo + BATCH).filter((g) => validGame(g)).map(anonymous);
    if (!games.length) continue;
    const res = await fetchImpl(`${url}/games`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(games) });
    if (!res.ok) {
      await save();
      throw new Error(`share: HTTP ${res.status}`);
    }
    sent += games.length;
    await save();
  }

  const have = new Set(stored.map(shareId));
  const taken: MayhemGame[] = [];
  const recent = recentCount(stored);
  for (let page = 0; page < PAGES_PER_RUN && recent + taken.length < MAX_STORED; page++) {
    const res = await fetchImpl(`${url}/games?after=${after}`);
    if (!res.ok) break;
    const body = (await res.json()) as { games?: unknown; last?: unknown };
    if (!Array.isArray(body.games) || !body.games.length || typeof body.last !== 'number') break;
    for (const g of body.games) {
      if (validShared(g) && !have.has(g.id)) {
        have.add(g.id);
        taken.push(g);
      }
    }
    after = body.last;
  }
  if (taken.length) {
    const tmp = `${file}.${process.pid}.share.tmp`;
    await writeFile(tmp, JSON.stringify([...stored, ...taken]));
    await rename(tmp, file); // a crash mid-write leaves the old file whole
    sentUpTo = stored.length + taken.length; // these came from the server: not sent back
  }
  await save();
  return { sent, taken: taken.length };
}
