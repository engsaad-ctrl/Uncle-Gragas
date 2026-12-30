import { describe, expect, it } from 'vitest';
import { PageTeams } from '../../src/renderer/pageTeams.js';

type Teams = { game?: number; mine: number[]; enemy: number[] };
const old: Teams = { game: 2, mine: [1, 2, 3, 4, 5], enemy: [6, 7, 8, 9, 10] }, now: Teams = { game: 2, mine: [1, 2, 3], enemy: [11, 12, 13] };

describe('PageTeams (T861)', () => {
  it('drops the teams read before the match had its id, even for fewer players', async () => {
    const page = new PageTeams<Teams>();
    expect(page.use('2||131')).toBe(true); expect(await page.read(async () => old, 2)).toBe(true); expect(page.teams).toBe(old);
    expect(page.use('2||131')).toBe(false); expect(page.teams).toBe(old);
    expect(page.use('2|8|131')).toBe(true); expect(page.teams).toBeUndefined();
    expect(await page.read(async () => now, 2)).toBe(true); expect(page.teams).toBe(now);
  });
  it('drops an answer asked before the change, of another match, or overtaken by a newer one', async () => {
    const page = new PageTeams<Teams>(); page.use('2||131');
    let give!: (t: Teams) => void; const late = page.read(() => new Promise<Teams>((r) => { give = r; }), 2);
    page.use('2|8|131'); give(old); expect(await late).toBe(false); expect(page.teams).toBeUndefined();
    const slow = page.read(() => new Promise<Teams>((r) => { give = r; }), 2);
    expect(await page.read(async () => now, 2)).toBe(true); give(old); expect(await slow).toBe(false); expect(page.teams).toBe(now);
    expect(await page.read(async () => ({ ...old, game: 1 }), 2)).toBe(false); expect(page.teams).toBe(now);
  });
  it('teams asked for before the client listed the players are still missing, under the same roster (T863)', async () => {
    const page = new PageTeams<Teams>(); expect(page.missing).toBe(false); page.use('1|8|131'); expect(page.missing).toBe(true);
    await page.read(async () => null, 1); expect(page.missing).toBe(true);
    await page.read(async () => ({ ...now, game: 1 }), 1); expect(page.missing).toBe(true);
    await page.read(async () => ({ ...old, game: 1 }), 1); expect(page.missing).toBe(false); expect(page.teams?.enemy).toEqual(old.enemy);
    page.use(''); expect(page.missing).toBe(false);
  });
  it('a failed or empty read keeps the teams and says why only while there are none', async () => {
    const page = new PageTeams<Teams>(); page.use('2|8|131');
    expect(await page.read(async () => ({ error: 'x' }), 2)).toBe(false); expect(page.error).toBe('x');
    expect(await page.read(() => Promise.reject(new Error('gone')), 2)).toBe(false); expect(page.error).toBe('gone');
    await page.read(async () => now, 2); expect(page.error).toBeUndefined();
    await page.read(async () => null, 2); await page.read(async () => ({ error: 'x' }), 2); expect(page.teams).toBe(now);
  });
});
