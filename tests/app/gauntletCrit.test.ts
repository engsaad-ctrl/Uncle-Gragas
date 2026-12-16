// T511 (owner 2026-12-16, Zwag's Shaco): Jeweled Gauntlet first, then a crit chance card, keeps the AP build.
import { afterEach, describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { buildKind, buildLine, CRIT_AP, lineCards } from '../../src/app/augmentTree.js';

const GAUNTLET = 1048, CRITICAL = 1047, VULNERABILITY = 1092, DOUBLE_TAP = 2010;
const kind = (champ: number, held: number[]) => buildKind(buildLine(AUGMENT_TREES[String(champ)], held)!.items);

describe('Jeweled Gauntlet with crit chance cards', () => {
  afterEach(() => { CRIT_AP.on = true; });
  it("keeps Shaco's AP build after It's Critical and Vulnerability", () => {
    expect(kind(35, [GAUNTLET])).toBe('ap');
    expect(kind(35, [GAUNTLET, CRITICAL])).toBe('ap');
    expect(kind(35, [GAUNTLET, CRITICAL, VULNERABILITY])).toBe('ap');
    CRIT_AP.on = false;
    expect(kind(35, [GAUNTLET, CRITICAL])).toBe('ad');
  });
  it('a crit card taken before Jeweled Gauntlet keeps its lean', () => {
    expect(lineCards(AUGMENT_TREES['35'], [CRITICAL, GAUNTLET])).toEqual([CRITICAL, GAUNTLET]);
  });
  it('an attack card keeps its lean', () => {
    expect(lineCards(AUGMENT_TREES['35'], [GAUNTLET, DOUBLE_TAP])).toEqual([GAUNTLET, DOUBLE_TAP]);
  });
  it('Ashe and Miss Fortune, who win less with AP, still turn to crit', () => {
    for (const c of [22, 21]) expect(kind(c, [GAUNTLET, CRITICAL])).toBe('ad');
  });
});
