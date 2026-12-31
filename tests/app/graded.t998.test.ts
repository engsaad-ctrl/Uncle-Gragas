import { describe, expect, it } from 'vitest';
import { STATS_CAP, T998, adaptItems, buildLine, critHeld, dirCards, lineRoute, statsPoints } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ITEM_WIN } from '../../src/ai/itemWinData.js';

describe('T998: the win tables in proportion, one crit count, attack items trade', () => {
  it('a card worth much more gets more points, and none passes the cap', () => {
    expect(statsPoints(120) - statsPoints(40)).toBeGreaterThan(5);
    expect(statsPoints(500)).toBeLessThanOrEqual(STATS_CAP.points);
    expect(statsPoints(-40)).toBeCloseTo(-statsPoints(40), 9);
  });
  it("Yasuo's and Yone's crit counts double, and the shown items count when they are known", () => {
    const y = AUGMENT_TREES['777']!, j = AUGMENT_TREES['222']!;
    expect(critHeld(y, [], ['Infinity Edge', 'Phantom Dancer'])).toBe(100);
    expect(critHeld(j, [], ['Infinity Edge', 'Phantom Dancer'])).toBe(50);
  });
  it('a losing attack-speed item gives way to an attack damage one only when it wins 1.5 points more', () => {
    const b = (on: boolean) => { T998.on = on; try { return adaptItems(buildLine(AUGMENT_TREES['133']!, [])!.items, { damage: 'physical', frontline: false }, undefined, [], { champion: 133, held: [] }, 0, []).items; } finally { T998.on = true; } };
    const inn = b(true).filter((x) => !b(false).includes(x)), out = b(false).filter((x) => !b(true).includes(x));
    expect(inn).toEqual(["Runaan's Hurricane"]); expect(out).toEqual(['The Collector']);
    expect(ITEM_WIN['133']!.b[inn[0]!]! - ITEM_WIN['133']!.b[out[0]!]!).toBeGreaterThanOrEqual(1.5);
  });
  it('a card that names no side leaves a healing support on the healing build; an ability power card may turn it', () => {
    const t = AUGMENT_TREES['902']!, healing = (h: number[]) => lineRoute(buildLine(t, h)!.items) === 'supp';
    expect(healing([])).toBe(true);
    const flips = Object.keys(t.a).map(Number).filter((id) => dirCards(t, [id]).length === 0);
    expect(flips.length).toBeGreaterThan(5);
    for (const id of flips) expect(healing([id]), String(id)).toBe(true);
    T998.supp = false; try { expect(flips.some((id) => !healing([id]))).toBe(true); } finally { T998.supp = true; }
  });
  it('the direction cache is not changed by a caller, and an optional swap keeps a mage\'s last mana item (Codex)', () => {
    const t = AUGMENT_TREES['902']!, held = [37]; const first = dirCards(t, held); held.push(1030); expect(dirCards(t, [37])).toEqual([37]); expect(first).not.toBe(dirCards(t, [37]));
    const r = adaptItems(buildLine(AUGMENT_TREES['4']!, [1022])!.items, { damage: 'magic', frontline: false }, undefined, [], { champion: 4, held: [1022] }, 0, []);
    expect(r.items).toContain("Luden's Echo"); expect(r.swaps.filter((s) => s.opt && s.out === "Luden's Echo")).toEqual([]);
  });
});
