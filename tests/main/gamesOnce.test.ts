import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// T831 (owner 2026-12-28 «why is so slow f7 and laging so muchh»): his games file is 192 MB; reading it again a minute after the last time froze the app.
const reads = vi.hoisted(() => ({ n: 0, wait: undefined as Promise<void> | undefined, broken: false, gone: false }));
vi.mock('../../src/lcu/mayhemGames.js', async (original) => {
  const real = await original<typeof import('../../src/lcu/mayhemGames.js')>();
  return { ...real, readMayhemGames: (file: string) => { reads.n++; if (reads.gone) return fsp.utimes(file, new Date(), new Date(Date.now() + 60_000)).then(() => []); const wait = reads.wait, broken = reads.broken; const got = real.readMayhemGames(file); return broken ? got.then(() => [null] as never) : wait ? got.then((g) => wait.then(() => g)) : got; } };
});
const { createServices } = await import('../../src/main/services.js');

const player = (champion: number, win: boolean) => ({ champion, win, augments: [1001 + (champion % 4), 1010], items: [3031], stats: {} });
const game = (id: number) => ({ id, at: 1_793_278_800_000 + id, version: '16.24.1.1', players: Array.from({ length: 10 }, (_, i) => player(1 + ((i + id) % 20), i < 5)) });

afterEach(() => { vi.useRealTimers(); reads.n = 0; reads.wait = undefined; reads.broken = false; reads.gone = false; });

describe('the stored games are read once for each version of the file', () => {
  const make = () => {
    const cacheDir = mkdtempSync(join(tmpdir(), 'ug-games-')), file = join(cacheDir, 'mayhem-games.json');
    writeFileSync(file, JSON.stringify([1, 2, 3].map(game)));
    return { file, services: createServices({ cacheDir, fetchImpl: vi.fn(() => { throw new Error('no network'); }) as unknown as typeof fetch }) };
  };
  it('not again after a minute, and again once a match was added', async () => {
    const { file, services } = make();
    await services.teamSummary([1], [2]);
    vi.setSystemTime(Date.now() + 10 * 60_000);
    await services.teamSummary([1], [2]);
    expect(reads.n).toBe(1);
    await fsp.writeFile(file, JSON.stringify([1, 2, 3, 4].map(game)));
    utimesSync(file, new Date(), new Date(Date.now() + 5_000));
    await services.teamSummary([1], [2]);
    expect(reads.n).toBe(2);
  });
  it('a failed read is not kept: the last good list answers, and it is tried again after half a minute (T836)', async () => {
    const { file, services } = make();
    const good = await services.teamSummary([1], [2]);
    const at = new Date(Date.now() + 5_000);
    writeFileSync(file, '{ damaged'); utimesSync(file, at, at);
    expect(await services.teamSummary([1], [2])).toEqual(good);
    await services.teamSummary([1], [2]);
    expect(reads.n).toBe(2);
    vi.setSystemTime(Date.now() + 31_000);
    await services.teamSummary([1], [2]);
    expect(reads.n).toBe(3);
  });
  it('an older read that ends late does not replace the newer list, and a list that can\'t be worked out is a failed read (T839)', async () => {
    const { file, services } = make();
    let release = () => {};
    const side = () => services.teamSummary([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]);
    // champions 1 to 5 win every one of these
    const oneSided = Array.from({ length: 80 }, (_, i) => ({ ...game(100 + i), players: Array.from({ length: 10 }, (_, k) => ({ ...player(k + 1, k < 5), items: [3031 + i] })) }));
    reads.wait = new Promise<void>((r) => { release = r; });
    const first = side();
    await vi.waitFor(() => expect(reads.n).toBe(1));
    await new Promise((r) => setTimeout(r, 50)); // the first read has the old file in hand
    reads.wait = undefined;
    writeFileSync(file, JSON.stringify(oneSided)); utimesSync(file, new Date(), new Date(Date.now() + 5_000));
    const newer = await side();
    release();
    expect([(await first).side, newer.side]).toEqual(['even', 'stronger']);
    reads.broken = true;
    utimesSync(file, new Date(), new Date(Date.now() + 10_000));
    expect(await side()).toEqual(newer);
  });
  it('a game with missing parts is left out, and a file gone for a moment is no empty list (T843)', async () => {
    const { file, services } = make();
    const side = () => services.teamSummary([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]);
    const oneSided: unknown[] = Array.from({ length: 80 }, (_, i) => ({ ...game(100 + i), players: Array.from({ length: 10 }, (_, k) => ({ ...player(k + 1, k < 5), items: [3031 + i] })) }));
    writeFileSync(file, JSON.stringify([...oneSided, { ...game(500), players: [{ champion: 1, win: true }] }, { id: 501, version: '16.24.1.1' }, { ...game(502), at: game(502).at + 9e6, version: '16.25.1.1', players: [] }, { ...game(504), at: game(504).at + 9e6, version: '16.25.1.1', players: game(504).players.slice(0, 1) }, { ...game(505), at: Date.now() + 400 * 86_400_000, version: '16.25.1.1' }, { ...game(503), at: game(503).at + 9e6, version: '16.25.1.1', players: game(503).players.map((x) => ({ ...x, champion: 0 })) }]));
    const good = await side();
    expect(good.side).toBe('stronger');
    await fsp.rm(file);
    expect(await side()).toEqual(good);
  });
  it('a file that vanishes between the look and the read keeps the good list (T845)', async () => {
    const { file, services } = make();
    const good = await services.teamSummary([1], [2]);
    const at = new Date(Date.now() + 5_000); utimesSync(file, at, at);
    reads.gone = true;
    expect(await services.teamSummary([1], [2])).toEqual(good);
    reads.gone = false;
    vi.setSystemTime(Date.now() + 31_000);
    expect(await services.teamSummary([1], [2])).toEqual(good);
    expect(reads.n).toBe(3);
  });
  it('an emptied list is an empty list, however it is spaced (T847)', async () => {
    const { file, services } = make();
    const side = () => services.teamSummary([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]);
    writeFileSync(file, JSON.stringify(Array.from({ length: 80 }, (_, i) => ({ ...game(100 + i), players: Array.from({ length: 10 }, (_, k) => ({ ...player(k + 1, k < 5), items: [3031 + i] })) }))));
    expect((await side()).side).toBe('stronger');
    writeFileSync(file, '[\n      ]\n'); utimesSync(file, new Date(), new Date(Date.now() + 5_000));
    expect((await side()).side).not.toBe('stronger');
  });
  it('one read for requests that come together, and none left for F7 after the warm-up', async () => {
    const { services } = make();
    await services.warmGames();
    await Promise.all([services.teamSummary([1], [2]), services.teamSummary([3], [4])]);
    expect(reads.n).toBe(1);
  });
});
