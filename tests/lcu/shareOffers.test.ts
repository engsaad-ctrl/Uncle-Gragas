import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { handle, type Env } from '../../server/worker.js';
import { shareId } from '../../src/lcu/gameShape.js';
import type { MayhemGame } from '../../src/lcu/mayhemGames.js';
import { offerId, toSharedOffer, validSharedOffer } from '../../src/lcu/offerShape.js';
import { shareOffers, WAIT_FOR_GAME } from '../../src/lcu/shareOffers.js';
import { createOfferLog } from '../../src/main/offerLog.js';

// the worker checks against the real clock, so the fixtures follow it (Codex review P3)
const now = Date.now();
const HOUR = 3_600_000;
const player = (champion: number, win: boolean) => ({ champion, win, augments: [1054], items: [3084] });
const game = (n: number): MayhemGame => ({ id: 8000000000 + n, at: now - 5000, duration: 900, version: '16.24.712.4567', players: [...Array(5).fill(0).map(() => player(n, true)), ...Array(5).fill(0).map(() => player(n + 1, false))] });
/** One line of offer-log.jsonl as the app writes it. */
const line = (n: number, over: Record<string, unknown> = {}) => ({ v: 1, at: new Date(now - 60_000).toISOString(), gameId: 8000000000 + n, championId: 236, held: [1390], offered: [1138, 1097, 1105], picked: 1105, fit: [{ id: 1138, pct: 67 }, { id: 1097, pct: 58 }, { id: 1105, pct: 92 }], ...over });
const text = (rows: unknown[]) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

/** The worker's database, in memory, one list per table. */
function memoryDb(key?: string) {
  const tables: Record<string, { seq: number; id: number; body: string }[]> = { games: [], offers: [] };
  const table = (sql: string) => tables[/(?:INTO|FROM) (\w+)/.exec(sql)![1]];
  const statement = (sql: string, args: unknown[] = []) => ({
    bind: (...v: unknown[]) => statement(sql, v),
    all: async () => ({ results: table(sql).filter((r) => r.seq > (args[0] as number)).slice(0, args[1] as number) }),
    run: async () => {
      const rows = table(sql);
      if (!rows.some((r) => r.id === args[0])) rows.push({ seq: rows.length + 1, id: args[0] as number, body: args[1] as string });
    },
  });
  type S = ReturnType<typeof statement>;
  return { tables, ADMIN_KEY: key, DB: { prepare: (sql: string) => statement(sql), batch: async (list: S[]) => (await Promise.all(list.map((s) => s.run())), []) } } as unknown as Env & { tables: typeof tables };
}
/** A fetch that reaches the worker in memory. */
const sized = (url: string, init?: RequestInit) => new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...(typeof init?.body === 'string' ? { 'content-length': String(Buffer.byteLength(init.body)) } : {}) } });
const toWorker = (env: Env): typeof fetch => ((url: string, init?: RequestInit) => handle(sized(url, init), env)) as typeof fetch;
const file = async (rows: unknown[]) => {
  const f = join(await mkdtemp(join(tmpdir(), 'offers-')), 'offer-log.jsonl');
  await writeFile(f, text(rows), 'utf8');
  return f;
};

describe('T502 the shape of a shared offer round', () => {
  it('carries the shared game number, the hour and the cards, never Riot\'s game id or the exact time', () => {
    const o = toSharedOffer(line(1, { sub: 'mini:abc', reads: [[1138, 1097, 1105]], hy: [{ id: 1138, pct: 50.1 }], scorer: 'tree' }), 777, now)!;
    expect(o).toEqual({ v: 1, id: o.id, at: (now - 60_000) - ((now - 60_000) % HOUR), game: 777, champion: 236, held: [1390], offered: [1138, 1097, 1105], picked: 1105, fit: line(1).fit, scorer: 'tree' });
    expect(JSON.stringify(o)).not.toContain('800000000');
    expect(validSharedOffer(o, now)).toBe(true);
  });
  it('refuses a name, an unknown key, a wrong id, a pick outside the offer and a held card offered again', () => {
    const o = toSharedOffer(line(1), 777, now)!;
    expect(validSharedOffer({ ...o, name: 'Saad' }, now)).toBe(false);
    expect(validSharedOffer({ ...o, gameId: 8000000001 }, now)).toBe(false);
    expect(validSharedOffer({ ...o, id: o.id + 1 }, now)).toBe(false);
    expect(validSharedOffer({ ...o, at: o.at + 1 }, now)).toBe(false);
    expect(validSharedOffer({ ...o, fit: [{ id: 1138, pct: 67, puuid: 'x' }, ...o.fit!.slice(1)] }, now)).toBe(false);
    const re = (x: object) => { const y = { ...o, ...x }; return { ...y, id: offerId(y) }; };
    expect(validSharedOffer(re({ picked: 9999 }), now)).toBe(false);
    expect(validSharedOffer(re({ held: [1138] }), now)).toBe(false);
    expect(validSharedOffer(re({ keys: { 1138: 'R' } }), now)).toBe(false);
    expect(validSharedOffer(re({ keys: { 1138: 'Q' } }), now)).toBe(true);
    expect(validSharedOffer(re({ at: o.at + 3 * 86_400_000 }), now)).toBe(false);
    expect(validSharedOffer(re({ scorer: 'Saad' }), now)).toBe(false);
    expect(validSharedOffer(re({ scorer: '8000000001' }), now)).toBe(false);
    expect(validSharedOffer(re({ scorer: 'T488-2' }), now)).toBe(true);
    expect(validSharedOffer(re({ n: 5 }), now)).toBe(false); // only a round with no game carries n
    expect(validSharedOffer(re({ game: 0 }), now)).toBe(false);
    expect(validSharedOffer(re({ game: 0, n: 5 }), now)).toBe(true);
  });
  it('gives the same number to the same round and another to another game', () => {
    expect(toSharedOffer(line(1), 777, now)!.id).toBe(toSharedOffer(line(1, { held: [1390], offered: [1105, 1097, 1138] }), 777, now)!.id);
    expect(toSharedOffer(line(1), 777, now)!.id).not.toBe(toSharedOffer(line(1), 778, now)!.id);
    // no game: two players' look-alike rounds differ, one player's repeat does not
    expect(toSharedOffer(line(1), 0, now)!.id).not.toBe(toSharedOffer(line(2), 0, now)!.id);
    expect(toSharedOffer(line(1), 0, now)!.id).toBe(toSharedOffer(line(1), 0, now)!.id);
    expect(toSharedOffer(line(1, { scorer: 'Saad', hy: [] }), 777, now)!.scorer).toBeUndefined();
  });
  it('is undefined for a line that is not a round', () => {
    expect(toSharedOffer({ at: 'yesterday' }, 0, now)).toBeUndefined();
    expect(toSharedOffer(line(1, { picked: 5 }), 0, now)).toBeUndefined();
    expect(toSharedOffer('x', 0, now)).toBeUndefined();
  });
});

describe('T502 shareOffers', () => {
  it('sends every old line whose game is here, with the shared game number, and removes it from the file', async () => {
    const env = memoryDb();
    const f = await file([line(1), line(2, { picked: 1097 })]);
    const r = await shareOffers(f, async () => [game(1), game(2)], 'https://x', toWorker(env), { now });
    expect(r).toEqual({ sent: 2, kept: 0 });
    expect(await readFile(f, 'utf8')).toBe('');
    const stored = env.tables.offers.map((x) => JSON.parse(x.body) as { game: number });
    expect(stored.map((o) => o.game)).toEqual([shareId(game(1)), shareId(game(2))]);
    expect(env.tables.offers.every((x) => !x.body.includes('800000000'))).toBe(true);
  });
  it('keeps a round whose game is not collected yet, and sends it with no game number once it waited long enough', async () => {
    const env = memoryDb();
    const f = await file([line(1), line(5)]);
    expect(await shareOffers(f, async () => [game(1)], 'https://x', toWorker(env), { now })).toEqual({ sent: 1, kept: 1 });
    expect((await readFile(f, 'utf8')).trim()).toBe(JSON.stringify(line(5)));
    expect(await shareOffers(f, async () => [game(1)], 'https://x', toWorker(env), { now: now + WAIT_FOR_GAME + 120_000 })).toEqual({ sent: 1, kept: 0 });
    expect((JSON.parse(env.tables.offers[1].body) as { game: number }).game).toBe(0);
  });
  it('removes nothing when the server refuses, and leaves a line that is not a round alone', async () => {
    const f = await file([line(1), { note: 'x' }]);
    const before = await readFile(f, 'utf8');
    const down = (async () => new Response('no', { status: 503 })) as unknown as typeof fetch;
    await expect(shareOffers(f, async () => [game(1)], 'https://x', down, { now })).rejects.toThrow('HTTP 503');
    expect(await readFile(f, 'utf8')).toBe(before);
    const env = memoryDb();
    expect(await shareOffers(f, async () => [game(1)], 'https://x', toWorker(env), { now })).toEqual({ sent: 1, kept: 1 });
    expect((await readFile(f, 'utf8')).trim()).toBe(JSON.stringify({ note: 'x' }));
  });
  it('keeps a round written while the others were on their way', async () => {
    const env = memoryDb();
    const f = await file([line(1)]);
    const late = `${JSON.stringify(line(2))}\n`;
    const slow = (async (url: string, init?: RequestInit) => {
      await writeFile(f, text([line(1)]) + late, 'utf8');
      return handle(sized(url, init), env);
    }) as typeof fetch;
    expect(await shareOffers(f, async () => [game(1)], 'https://x', slow, { now })).toEqual({ sent: 1, kept: 1 });
    expect(await readFile(f, 'utf8')).toBe(late);
  });
  it('rewrites the file through the offer log\'s own queue, so a pick written at that moment is not lost', async () => {
    const env = memoryDb();
    const f = await file([line(1)]);
    const log = createOfferLog({ file: f, gameId: () => 8000000009, epoch: () => 1, champion: () => 236, active: () => true, knownAugment: async () => true, now: () => new Date(now) });
    const sharing = shareOffers(f, async () => [game(1)], 'https://x', toWorker(env), { now, exclusive: (fn) => log.exclusive(fn) });
    const pick = log.record({ game: 1, championId: 236, held: [], offered: [1138, 1097], picked: 1097 });
    await Promise.all([sharing, pick]);
    const left = (await readFile(f, 'utf8')).trim().split('\n').map((l) => JSON.parse(l) as { gameId: number });
    expect(left.map((l) => l.gameId)).toEqual([8000000009]);
  });
  it('removes a line only when the server accepted it: a batch accepted in part goes again round by round', async () => {
    const env = memoryDb();
    const f = await file([line(1), line(2)]);
    // this server refuses every round of game 2
    const picky = (async (url: string, init?: RequestInit) => {
      const list = (JSON.parse(init!.body as string) as { game: number }[]).filter((o) => o.game !== shareId(game(2)));
      return handle(sized(url, { ...init, body: JSON.stringify(list) }), env).then(async (r) => new Response(JSON.stringify(await r.json())));
    }) as typeof fetch;
    expect(await shareOffers(f, async () => [game(1), game(2)], 'https://x', picky, { now })).toEqual({ sent: 1, kept: 1 });
    expect((await readFile(f, 'utf8')).trim()).toBe(JSON.stringify(line(2)));
    expect(env.tables.offers).toHaveLength(1);
  });
  it('stops when sharing is turned off meanwhile, and removes a round too old to be taken without sending it', async () => {
    const env = memoryDb();
    const f = await file([line(1)]);
    expect(await shareOffers(f, async () => [game(1)], 'https://x', toWorker(env), { now, allowed: () => false })).toEqual({ sent: 0, kept: 1 });
    expect(env.tables.offers).toHaveLength(0);
    const old = await file([line(1, { at: new Date(now - 401 * 86_400_000).toISOString() }), line(2)]);
    expect(await shareOffers(old, async () => [game(2)], 'https://x', toWorker(env), { now })).toEqual({ sent: 1, kept: 0 });
    expect(env.tables.offers).toHaveLength(1);
  });
  it('keeps everything, with no error, while the server does not take rounds yet', async () => {
    const f = await file([line(1), line(2)]);
    const before = await readFile(f, 'utf8');
    let calls = 0;
    const old = (async () => (calls++, new Response('{"error":"not found"}', { status: 404 }))) as unknown as typeof fetch;
    expect(await shareOffers(f, async () => [game(1), game(2)], 'https://x', old, { now })).toEqual({ sent: 0, kept: 2 });
    expect(await readFile(f, 'utf8')).toBe(before);
    expect(calls).toBe(1);
  });
  it('does nothing without a file', async () => {
    const f = join(await mkdtemp(join(tmpdir(), 'offers-')), 'none.jsonl');
    expect(await shareOffers(f, async () => { throw new Error('not read'); }, 'https://x', (async () => { throw new Error('not called'); }) as unknown as typeof fetch, { now })).toEqual({ sent: 0, kept: 0 });
  });
});

describe('T502 worker /offers', () => {
  const fresh = () => toSharedOffer(line(1, { at: new Date(Date.now() - 60_000).toISOString() }), 777)!;
  const post = (env: Env, body: unknown) => handle(sized('https://x/offers', { method: 'POST', body: JSON.stringify(body) }), env);
  it('keeps a valid round once and refuses the rest', async () => {
    const env = memoryDb();
    const o = fresh();
    expect(await (await post(env, [o, o, { ...o, name: 'Saad' }, 5])).json()).toEqual({ accepted: 2, rejected: 2 });
    expect(env.tables.offers).toHaveLength(1);
    expect((await post(env, { not: 'a list' })).status).toBe(400);
    expect((await post(env, Array(101).fill(o))).status).toBe(400);
    expect((await handle(sized('https://x/offers', { method: 'POST', body: '{' }), env)).status).toBe(400);
    expect((await handle(new Request('https://x/offers', { method: 'POST', body: '[]' }), env)).status).toBe(411);
  });
  it('hands the rounds out only with the owner\'s key', async () => {
    const env = memoryDb('secret');
    await post(env, [fresh()]);
    expect((await handle(new Request('https://x/offers'), env)).status).toBe(403);
    expect((await handle(new Request('https://x/offers', { headers: { authorization: 'Bearer wrong' } }), env)).status).toBe(403);
    expect((await handle(new Request('https://x/offers'), memoryDb())).status).toBe(403);
    const res = await handle(new Request('https://x/offers?after=0', { headers: { authorization: 'Bearer secret' } }), env);
    const body = (await res.json()) as { offers: { picked: number }[]; last: number };
    expect(body.offers.map((o) => o.picked)).toEqual([1105]);
    expect(body.last).toBe(1);
    expect((await handle(new Request('https://x/offers', { method: 'DELETE' }), env)).status).toBe(405);
  });
});
