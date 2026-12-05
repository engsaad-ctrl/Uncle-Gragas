import { describe, expect, it } from 'vitest';
import { PERFORMANCE } from '../../src/ai/performanceData.js';
import { isMayhemMatch, performanceOf, scoreWords, standing, type PerformanceTable } from '../../src/app/performance.js';
import { frontlineCount, matchPerformance } from '../../src/app/profilePage.js';
import { toEnemies, toMatches, withEnemies, type MatchRow } from '../../src/lcu/profile.js';

// Owner 2026-12-05: his number from 100 against players of the same champion and result.
const q = (from: number, to: number, n = 5) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
const TABLE: PerformanceTable = {
  v: 1, games: 10, feats: ['ka', 'deaths', 'dmg', 'tank', 'heal', 'cc'],
  champs: {
    7: {
      w: [0.5, 0.5], m: [1, -1], s: [1, 1],
      r: {
        // Each enemy frontline champion above the usual 1.5 adds 0.2 kill participation and 300 damage a minute.
        1: { n: 400, a: [0.2, 0, 300, 0, 0, 0], b: 1.5, c: q(-2, 2), f: [q(0, 2), q(-2, 0), q(1000, 3000), q(2000, 6000), [0, 0, 0, 0, 0], q(0, 4)] },
        0: { n: 300, a: [0.2, 0, 300, 0, 0, 0], b: 1.5, c: q(-3, 1), f: [q(0, 2), q(-2, 0), q(1000, 3000), q(2000, 6000), [0, 0, 0, 0, 0], q(0, 4)] },
      },
    },
  },
};
const stats = (o: Record<string, number> = {}) => ({ durationSec: 1200, kills: 10, deaths: 20, assists: 10, damage: 40000, taken: 50000, mitigated: 10000, heal: 0, cc: 20, ...o });

describe('where a value stands among quantiles', () => {
  it('reads between points, and 0 / 100 outside them', () => {
    expect(standing([0, 10, 20, 30, 40], 15)).toBe(38);
    expect(standing([0, 10, 20, 30, 40], -1)).toBe(0);
    expect(standing([0, 10, 20, 30, 40], 41)).toBe(100);
    expect(standing([0, 10, 20, 30, 40], 40)).toBe(100);
  });
  it('a value tied with many players stands in the middle of them', () => {
    expect(standing([0, 0, 0, 5, 10], 0)).toBe(25);
  });
});

describe('his number from 100', () => {
  it('counts kill participation and staying alive, against the same champion and result', () => {
    // ka = 20/20 = 1 (mean), deaths = -1 (mean): the counted number 0 sits in the middle of winners, higher among losers.
    const win = performanceOf(TABLE, 7, true, stats())!;
    const loss = performanceOf(TABLE, 7, false, stats())!;
    expect(win.score).toBe(50);
    expect(loss.score).toBe(75);
    expect(win.players).toBe(400);
    expect(win.parts.filter((p) => p.counted).map((p) => p.part)).toEqual(['ka', 'deaths']);
  });
  it('more kills and fewer deaths raise it; damage and the other side parts do not', () => {
    const base = performanceOf(TABLE, 7, true, stats())!.score;
    expect(performanceOf(TABLE, 7, true, stats({ kills: 20, deaths: 10 }))!.score).toBeGreaterThan(base);
    expect(performanceOf(TABLE, 7, true, stats({ damage: 90000, taken: 1 }))!.score).toBe(base);
  });
  it('leaves out a side part every player has the same (no healing in his kit) and one the client did not send', () => {
    const p = performanceOf(TABLE, 7, true, { durationSec: 1200, kills: 10, deaths: 20, assists: 10, damage: 40000, heal: 0, cc: 20 })!;
    expect(p.parts.map((x) => x.part)).toEqual(['ka', 'deaths', 'dmg', 'cc']);
  });
  it('the same game against more tanks than usual counts for less, against squishy enemies for more (owner 2026-12-05)', () => {
    const usual = performanceOf(TABLE, 7, true, stats())!;
    const tanks = performanceOf(TABLE, 7, true, stats({ enemyFront: 4 }))!;
    const squishy = performanceOf(TABLE, 7, true, stats({ enemyFront: 0 }))!;
    expect(performanceOf(TABLE, 7, true, stats({ enemyFront: 1.5 }))).toEqual(usual); // unknown reads as the usual count
    expect(tanks.score).toBeLessThan(usual.score);
    expect(squishy.score).toBeGreaterThan(usual.score);
    const dmg = (p: typeof usual) => p.parts.find((x) => x.part === 'dmg')!.pct;
    expect(dmg(tanks)).toBeLessThan(dmg(usual));
    expect(dmg(squishy)).toBeGreaterThan(dmg(usual));
  });
  it('gives no number for a short game or a champion the table lacks', () => {
    expect(performanceOf(TABLE, 7, true, stats({ durationSec: 500 }))).toBeUndefined();
    expect(performanceOf(TABLE, 8, true, stats())).toBeUndefined();
  });
  it('words for the number', () => {
    expect([90, 75, 50, 30, 10].map(scoreWords)).toEqual(['أداء ممتاز', 'أداء قوي', 'أداء عادي', 'أداء ضعيف', 'أداء ضعيف جداً']);
  });
});

describe('the built table and the match history', () => {
  it('holds most champions, each with many players per result', () => {
    const champs = Object.values(PERFORMANCE.champs);
    expect(champs.length).toBeGreaterThan(150);
    expect(PERFORMANCE.games).toBeGreaterThan(100_000);
    for (const c of champs) for (const r of Object.values(c.r)) {
      expect(r!.n).toBeGreaterThanOrEqual(100);
      expect(r!.c.every((x, i) => i === 0 || x >= r!.c[i - 1]!)).toBe(true);
    }
  });
  it('scores only Mayhem matches from the client history, with damage taken, mitigated and healing read when sent', () => {
    const answer = { games: { games: [{
      gameId: 1, gameCreation: 2, gameDuration: 1200, queueId: 2400, gameMode: 'KIWI',
      participantIdentities: [{ participantId: 1, player: { puuid: 'me' } }],
      participants: [{ participantId: 1, championId: 887, stats: { win: false, kills: 10, deaths: 12, assists: 30, totalDamageDealtToChampions: 60000, totalDamageTaken: 50000, damageSelfMitigated: 20000, totalHeal: 9000, timeCCingOthers: 15 } }],
    }] } };
    const [row] = toMatches(answer, 'me');
    expect(row).toMatchObject({ taken: 50000, mitigated: 20000, heal: 9000 });
    expect(isMayhemMatch(row!)).toBe(true);
    const p = matchPerformance(row!);
    expect(p?.score).toBeGreaterThanOrEqual(0);
    expect(p?.score).toBeLessThanOrEqual(100);
    expect(matchPerformance({ ...row!, queueId: 420, gameMode: 'CLASSIC' })).toBeUndefined();
  });
  it('reads the enemy champions from the full game, by his team', async () => {
    const game = {
      participantIdentities: [1, 2, 3].map((id) => ({ participantId: id, player: { puuid: id === 2 ? 'me' : `p${id}` } })),
      participants: [{ participantId: 1, teamId: 100, championId: 54 }, { participantId: 2, teamId: 100, championId: 887 }, { participantId: 3, teamId: 200, championId: 516 }],
    };
    expect(toEnemies(game, 'me')).toEqual([516]);
    expect(toEnemies(game, 'nobody')).toEqual([]);
    const five = { ...game, participants: [...game.participants, ...[1, 2, 3, 4].map((i) => ({ participantId: 10 + i, teamId: 200, championId: 10 + i }))] };
    const calls: string[] = [];
    const call = async (_m: string, path: string) => { calls.push(path); return five; };
    const cache = new Map<number, number[]>();
    const row = { gameId: 9, queueId: 2400, gameMode: 'KIWI' } as MatchRow;
    const [a] = await withEnemies(call, 'me', [row], cache, isMayhemMatch);
    const [b] = await withEnemies(call, 'me', [row], cache, isMayhemMatch);
    expect(a!.enemies).toEqual([516, 11, 12, 13, 14]);
    expect(b!.enemies).toEqual(a!.enemies);
    expect(calls).toEqual(['/lol-match-history/v1/games/9']); // read once
    expect(frontlineCount([54, 887, 516])).toBeGreaterThanOrEqual(2); // Malphite and Ornn are frontline
  });
});
