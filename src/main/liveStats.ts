// The owner, 2026-12-24 («ايوه اضفه»): while a Mayhem match runs, his own champion's live numbers from the game's own Live Client Data API
// (src/lcu/liveGame.ts) are written to a small file on this machine, so the simulator's readings (how much an ability gives, and for how long)
// can be checked against the game itself. Only numbers of the game: no name, no player identifier, nothing sent anywhere, nothing shown.
// One file per match in <userData>/live-stats: a header line, then one line per change ({ t: seconds since the header, ...what changed }).
import { appendFile, mkdir, readdir, stat, unlink } from 'node:fs/promises';
import { Agent, request } from 'node:https';
import { join } from 'node:path';
import { ranksFromLive } from '../lcu/liveGame.js';

/** everyMs: how often the game is asked. slowEveryS: health and resource move all the time, so they are written at most this often.
 *  maxBytes: a match's file stops growing there. keepFiles: older matches' files are removed beyond this many. itemsEveryMs: how often his items are asked. */
export const LIVE_STATS = { everyMs: 250, slowEveryS: 1, maxBytes: 3_000_000, keepFiles: 40, itemsEveryMs: 10_000 } as const;
const SLOW = new Set(['currentHealth', 'resourceValue']);

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined);

export interface LiveSample { level?: number; ranks?: [number, number, number, number]; stats: Record<string, number> }

/** The numbers of /liveclientdata/activeplayer and nothing else: every finite number of championStats (rounded to 3 places), his level and his
 *  skill ranks. The response also holds his name and Riot id; they are never read here. */
export function sampleFromActive(active: unknown): LiveSample | undefined {
  const a = obj(active), cs = obj(a?.championStats);
  if (!a || !cs) return undefined;
  const stats: Record<string, number> = {};
  for (const [k, v] of Object.entries(cs)) if (typeof v === 'number' && Number.isFinite(v) && /^[a-zA-Z]{1,40}$/.test(k) && !Object.hasOwn(Object.prototype, k)) stats[k] = Math.round(v * 1000) / 1000;
  if (!Object.keys(stats).length) return undefined;
  const level = a.level, ranks = ranksFromLive(a.abilities);
  return {
    stats,
    ...(typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= 30 ? { level } : {}),
    ...(ranks ? { ranks: [ranks.Q!, ranks.W!, ranks.E!, ranks.R!] as [number, number, number, number] } : {}),
  };
}

type Flat = Record<string, number | string>;
const flatOf = (s: LiveSample, items: number[] | undefined): Flat => ({ ...s.stats, ...(s.level === undefined ? {} : { level: s.level }), ...(s.ranks ? { ranks: s.ranks.join(',') } : {}), ...(items ? { items: items.join(',') } : {}) });

/** What changed between two readings. A slow field (health, resource) is left out until `slowDue`; a field that vanished is not a change. */
export function changedFields(prev: Flat | undefined, next: Flat, slowDue: boolean): Flat {
  const out: Flat = {};
  for (const [k, v] of Object.entries(next)) if ((!prev || prev[k] !== v) && (slowDue || !SLOW.has(k))) out[k] = v;
  return out;
}

/** The files to remove so that only the newest `keep` stay. */
export function beyondKept(files: { name: string; mtimeMs: number }[], keep: number): string[] {
  return [...files].sort((a, b) => b.mtimeMs - a.mtimeMs || (a.name < b.name ? 1 : -1)).slice(Math.max(0, keep)).map((f) => f.name);
}

export interface LiveStatsDeps {
  dir: string;
  /** GET /liveclientdata/activeplayer, parsed; rejects or null when no match answers. */
  read: () => Promise<unknown>;
  /** His held item ids now, when known. */
  items?: () => Promise<number[] | undefined>;
  /** A Mayhem match is running now. */
  active: () => boolean;
  gameId: () => number | undefined;
  championId: () => number | undefined;
  now?: () => number;
  append?: (file: string, text: string) => Promise<void>;
  /** Called once per new match file: make the folder and remove files beyond LIVE_STATS.keepFiles. */
  prepare?: (dir: string) => Promise<void>;
  note?: (text: string) => void;
  /** A match file stops growing here (default LIVE_STATS.maxBytes). */
  maxBytes?: number;
}

const prepareDir = async (dir: string) => {
  await mkdir(dir, { recursive: true });
  const names = (await readdir(dir)).filter((n) => /^\d+-\d+\.jsonl$/.test(n));
  const files = await Promise.all(names.map(async (name) => ({ name, mtimeMs: (await stat(join(dir, name))).mtimeMs })));
  // One slot is left for the file about to be written.
  for (const name of beyondKept(files, LIVE_STATS.keepFiles - 1)) await unlink(join(dir, name)).catch(() => undefined);
};

export function createLiveStats(deps: LiveStatsDeps) {
  const clock = deps.now ?? Date.now, append = deps.append ?? ((file: string, text: string) => appendFile(file, text, 'utf8')), prepare = deps.prepare ?? prepareDir, maxBytes = deps.maxBytes ?? LIVE_STATS.maxBytes;
  let key = '', file = '', t0 = 0, last: Flat | undefined, lastSlowAt = -Infinity, bytes = 0, busy = false, failed = '';
  let items: number[] | undefined, itemsAt = -Infinity;
  /** One reading. Never throws; a second call while one is waiting does nothing. */
  const tick = async (): Promise<void> => {
    if (busy || !deps.active()) return;
    const gameId = deps.gameId(), championId = deps.championId();
    if (!gameId || !championId) return;
    busy = true;
    try {
      const sample = sampleFromActive(await deps.read().catch(() => null));
      // The wait may have crossed the end of the match or the start of the next one: such a reading belongs to no file.
      if (!sample || !deps.active() || deps.gameId() !== gameId || deps.championId() !== championId) return;
      const now = clock();
      let text = '';
      if (key !== `${gameId}-${championId}`) {
        await prepare(deps.dir);
        key = `${gameId}-${championId}`; file = join(deps.dir, `${key}.jsonl`);
        t0 = now; last = undefined; lastSlowAt = -Infinity; bytes = 0; items = undefined; itemsAt = -Infinity;
        text = `${JSON.stringify({ v: 1, gameId, championId, at: new Date(now).toISOString() })}\n`;
      }
      if (bytes >= maxBytes) return;
      if (deps.items && now - itemsAt >= LIVE_STATS.itemsEveryMs) { itemsAt = now; items = (await deps.items().catch(() => undefined)) ?? items; }
      const flat = flatOf(sample, items), slowDue = (now - lastSlowAt) / 1000 >= LIVE_STATS.slowEveryS - 1e-9;
      const changed = changedFields(last, flat, slowDue);
      if (Object.keys(changed).length) {
        text += `${JSON.stringify({ t: Math.round(now - t0) / 1000, ...changed })}\n`;
        if (Object.keys(changed).some((k) => SLOW.has(k))) lastSlowAt = now;
        last = { ...last, ...changed };
      }
      if (!text) return;
      await append(file, text);
      bytes += Buffer.byteLength(text);
      failed = '';
    } catch (e) {
      // One note per kind of failure, not four a second.
      const text = e instanceof Error ? e.message : String(e);
      if (text !== failed) { failed = text; deps.note?.(`live stats not saved: ${text}`); }
    } finally {
      busy = false;
    }
  };
  return { tick };
}

/** GET /liveclientdata/activeplayer on this machine, over one kept connection (four readings a second would otherwise open four). */
export function activePlayerReader(): () => Promise<unknown> {
  const agent = new Agent({ keepAlive: true, maxSockets: 1 });
  return () => new Promise((resolve, reject) => {
    const req = request(
      // The game serves a Riot self-signed certificate, on this machine only (as src/lcu/client.ts).
      { host: '127.0.0.1', port: 2999, path: '/liveclientdata/activeplayer', method: 'GET', agent, rejectUnauthorized: false, timeout: 1000, headers: { Accept: 'application/json' } },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => { text += chunk; if (text.length > 200_000) req.destroy(new Error('live stats: answer too long')); });
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Error(`live stats: status ${res.statusCode}`));
          try { resolve(JSON.parse(text)); } catch (e) { reject(e instanceof Error ? e : new Error(String(e))); }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('live stats: timeout')));
    req.on('error', reject);
    req.end();
  });
}
