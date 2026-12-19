import { describe, expect, it } from 'vitest';
import { augmentPart, AUG_WEIGHTS } from '../../src/app/augmentTree.js';
import { AUG_LINKS } from '../../src/ai/augmentWeightData.js';
import { REASONED_LINKS } from '../../src/ai/reasonedLinkData.js';
import { TOP_PLAYER_LINKS } from '../../src/ai/topPlayerLinkData.js';

describe('links read from what the cards do (T541)', () => {
  it('Get Jinxed and Do not Blink raise each other on any champion', () => {
    expect(augmentPart(1026, [3004]).link).toBeCloseTo(AUG_WEIGHTS.link * 2.5, 6);
    expect(augmentPart(3004, [1026]).link).toBeCloseTo(AUG_WEIGHTS.link * 2.5, 6);
    expect(augmentPart(3004, [1026]).linked).toEqual([1026]);
  });
  it('a card that switches another off lowers it', () => {
    const off = Object.entries(REASONED_LINKS).flatMap(([id, list]) => list.filter(([, v]) => v < 0).map(([ids]) => [Number(id), ids[0]] as const));
    expect(off.length).toBeGreaterThan(0);
    for (const [id, held] of off) expect(augmentPart(id, [held]).link).toBeLessThan(augmentPart(id, []).link);
  });
  it('every link goes both ways with the same points', () => {
    for (const [id, list] of Object.entries(REASONED_LINKS)) for (const [ids, v] of list) for (const p of ids) expect((REASONED_LINKS[String(p)] ?? []).some(([back, w]) => back.includes(Number(id)) && w === v)).toBe(true);
  });
  it('never repeats a link the games already hold, and names a pair once', () => {
    for (const [id, list] of Object.entries(REASONED_LINKS)) {
      for (const [ids] of list) expect((AUG_LINKS[id] ?? []).some(([have]) => have.some((x) => ids.includes(x)))).toBe(false);
      const partners = list.flatMap(([ids]) => ids);
      expect(new Set(partners).size).toBe(partners.length);
    }
  });
  it('the pairs of the best players (T542) repeat no link of the other two tables and go both ways', () => {
    expect(Object.keys(TOP_PLAYER_LINKS).length).toBeGreaterThan(0);
    for (const [id, list] of Object.entries(TOP_PLAYER_LINKS)) for (const [ids, v] of list) {
      for (const table of [AUG_LINKS, REASONED_LINKS]) expect((table[id] ?? []).some(([have]) => have.some((x) => ids.includes(x)))).toBe(false);
      expect(Math.abs(v)).toBeGreaterThanOrEqual(2);
      for (const p of ids) expect((TOP_PLAYER_LINKS[String(p)] ?? []).some(([back, w]) => back.includes(Number(id)) && w === v)).toBe(true);
      expect(augmentPart(Number(id), [ids[0]]).link).toBeCloseTo(AUG_WEIGHTS.link * v, 6);
    }
  });
});
