import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// T831 (owner 2026-12-28 «why is so slow f7 and laging so muchh»): his games file is 192 MB; reading it again a minute after the last time froze the app.
const reads = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../src/lcu/mayhemGames.js', async (original) => {
  const real = await original<typeof import('../../src/lcu/mayhemGames.js')>();
  return { ...real, readMayhemGames: (file: string) => (reads.n++, real.readMayhemGames(file)) };
});
const { createServices } = await import('../../src/main/services.js');

const player = (champion: number, win: boolean) => ({ champion, win, augments: [1001 + (champion % 4), 1010], items: [3031], stats: {} });
const game = (id: number) => ({ id, at: 1_793_278_800_000 + id, version: '16.24.1.1', players: Array.from({ length: 10 }, (_, i) => player(1 + ((i + id) % 20), i < 5)) });

afterEach(() => { vi.useRealTimers(); reads.n = 0; });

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
  it('one read for requests that come together, and none left for F7 after the warm-up', async () => {
    const { services } = make();
    await services.warmGames();
    await Promise.all([services.teamSummary([1], [2]), services.teamSummary([3], [4])]);
    expect(reads.n).toBe(1);
  });
});
