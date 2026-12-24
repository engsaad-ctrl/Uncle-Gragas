import { describe, expect, it } from 'vitest';
import { beyondKept, changedFields, createLiveStats, sampleFromActive } from '../../src/main/liveStats.js';

const active = (stats: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  riotId: 'Somebody#TAG', riotIdGameName: 'Somebody', summonerName: 'Somebody', level: 9,
  abilities: { Q: { abilityLevel: 4 }, W: { abilityLevel: 1 }, E: { abilityLevel: 3 }, R: { abilityLevel: 1 }, Passive: { displayName: 'x' } },
  championStats: stats, fullRunes: { keystone: { id: 1 } }, ...extra,
});

describe('sampleFromActive', () => {
  it('keeps the numbers of the game and no name or identifier', () => {
    const s = sampleFromActive(active({ attackSpeed: 1.23456789, attackDamage: 201, resourceType: 'MANA', currentHealth: 1500.4 }));
    expect(s).toEqual({ level: 9, ranks: [4, 1, 3, 1], stats: { attackSpeed: 1.235, attackDamage: 201, currentHealth: 1500.4 } });
    expect(JSON.stringify(s)).not.toMatch(/Somebody|TAG|keystone/);
  });
  it('gives nothing without championStats, and drops odd keys and values', () => {
    expect(sampleFromActive(null)).toBeUndefined();
    expect(sampleFromActive({ level: 3 })).toBeUndefined();
    expect(sampleFromActive(active({ attackSpeed: Number.NaN, 'bad key': 1, __proto__: 2, constructor: 3 }))).toBeUndefined();
    expect(sampleFromActive(active({ armor: 50 }, { level: 'x', abilities: { Q: { abilityLevel: 1 } } }))).toEqual({ stats: { armor: 50 } });
  });
});

describe('changedFields', () => {
  it('writes everything first, then only what changed, and holds health back until it is due', () => {
    expect(changedFields(undefined, { attackSpeed: 1, currentHealth: 900 }, true)).toEqual({ attackSpeed: 1, currentHealth: 900 });
    expect(changedFields({ attackSpeed: 1, currentHealth: 900 }, { attackSpeed: 1.4, currentHealth: 880 }, false)).toEqual({ attackSpeed: 1.4 });
    expect(changedFields({ attackSpeed: 1.4, currentHealth: 900 }, { attackSpeed: 1.4, currentHealth: 880 }, true)).toEqual({ currentHealth: 880 });
    expect(changedFields({ attackSpeed: 1.4, armor: 3 }, { attackSpeed: 1.4 }, true)).toEqual({});
  });
});

describe('beyondKept', () => {
  it('names the oldest files beyond the kept count', () => {
    const files = [{ name: 'a', mtimeMs: 1 }, { name: 'b', mtimeMs: 3 }, { name: 'c', mtimeMs: 2 }];
    expect(beyondKept(files, 2)).toEqual(['a']);
    expect(beyondKept(files, 0).sort()).toEqual(['a', 'b', 'c']);
    expect(beyondKept(files, 5)).toEqual([]);
  });
});

function desk(over: Partial<Parameters<typeof createLiveStats>[0]> = {}) {
  const state = { now: 1_000_000, on: true, gameId: 77 as number | undefined, championId: 145 as number | undefined, reading: active({ attackSpeed: 1, currentHealth: 900 }) as unknown, items: [3006] as number[] | undefined };
  const written: { file: string; text: string }[] = [], prepared: string[] = [], notes: string[] = [];
  const stats = createLiveStats({
    dir: 'D:/x/live-stats', read: async () => state.reading, items: async () => state.items, active: () => state.on, gameId: () => state.gameId, championId: () => state.championId,
    now: () => state.now, append: async (file, text) => { written.push({ file, text }); }, prepare: async (dir) => { prepared.push(dir); }, note: (t) => notes.push(t), ...over,
  });
  const lines = () => written.flatMap((w) => w.text.trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>));
  return { state, stats, written, prepared, notes, lines };
}

describe('createLiveStats', () => {
  it('opens one file per match with a header, then writes only changes with the time since the header', async () => {
    const d = desk();
    await d.stats.tick();
    expect(d.prepared).toEqual(['D:/x/live-stats']);
    expect(d.written[0].file.replace(/\\/g, '/')).toBe('D:/x/live-stats/77-145.jsonl');
    expect(d.lines()).toEqual([
      { v: 1, gameId: 77, championId: 145, at: new Date(1_000_000).toISOString() },
      { t: 0, attackSpeed: 1, currentHealth: 900, level: 9, ranks: '4,1,3,1', items: '3006' },
    ]);
    d.state.now += 250;
    await d.stats.tick();
    expect(d.written).toHaveLength(1); // nothing changed, nothing written
    d.state.now += 250; d.state.reading = active({ attackSpeed: 1.6, currentHealth: 850 });
    await d.stats.tick();
    expect(d.lines()[2]).toEqual({ t: 0.5, attackSpeed: 1.6 }); // health waits for its second
    d.state.now += 500;
    await d.stats.tick();
    expect(d.lines()[3]).toEqual({ t: 1, currentHealth: 850 });
    expect(d.prepared).toHaveLength(1);
  });

  it('starts a new file for the next match and never writes outside a running Mayhem match', async () => {
    const d = desk();
    await d.stats.tick();
    d.state.gameId = 78; d.state.now += 60_000;
    await d.stats.tick();
    expect(d.written[1].file.replace(/\\/g, '/')).toBe('D:/x/live-stats/78-145.jsonl');
    expect(d.lines()[2]).toMatchObject({ v: 1, gameId: 78 });
    expect(d.lines()[3]).toMatchObject({ t: 0, attackSpeed: 1 });
    d.state.on = false; d.state.reading = active({ attackSpeed: 2 });
    await d.stats.tick();
    d.state.on = true; d.state.gameId = undefined;
    await d.stats.tick();
    d.state.gameId = 78; d.state.championId = undefined;
    await d.stats.tick();
    expect(d.written).toHaveLength(2);
  });

  it('drops a reading whose wait crossed the end of the match', async () => {
    const d = desk();
    let release: (v: unknown) => void = () => undefined;
    const stats = createLiveStats({
      dir: 'D:/x/live-stats', read: () => new Promise((r) => { release = r; }), active: () => d.state.on, gameId: () => d.state.gameId, championId: () => d.state.championId,
      now: () => d.state.now, append: async (file, text) => { d.written.push({ file, text }); }, prepare: async () => undefined,
    });
    const first = stats.tick();
    await stats.tick(); // a second call while the first waits does nothing
    d.state.gameId = 99;
    release(active({ attackSpeed: 1 }));
    await first;
    expect(d.written).toHaveLength(0);
  });

  it('stops growing at the size limit and survives a failed read or write', async () => {
    const d = desk({ read: async () => { throw new Error('refused'); } });
    await d.stats.tick();
    expect(d.written).toHaveLength(0);
    expect(d.notes).toEqual([]);

    let fail = true;
    const e = desk({ append: async () => { if (fail) throw new Error('disk full'); } });
    await e.stats.tick(); e.state.now += 250; e.state.reading = active({ attackSpeed: 3 });
    await e.stats.tick();
    expect(e.notes).toEqual(['live stats not saved: disk full']); // one note for the same failure
    fail = false;

    const big = desk({ maxBytes: 400 });
    for (let i = 1; i <= 40; i++) { big.state.now += 250; big.state.reading = active({ attackSpeed: i }); await big.stats.tick(); }
    const size = big.written.reduce((n, w) => n + w.text.length, 0);
    expect(big.written.length).toBeLessThan(40);
    expect(size).toBeGreaterThanOrEqual(400);
    expect(size).toBeLessThan(600);
  });
});
