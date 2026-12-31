import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, T518, T998, adaptItems, buildLine } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ITEM_TAGS } from '../../src/ai/cardStatData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

// T518: a swap never leaves a crit build (3+ crit items) with fewer than 3.
const crit = (xs: string[]) => xs.filter((x) => (ITEM_TAGS[x]?.crit ?? 0) > 0).length;
const build = (champion: number, held: number[]) => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion), line = buildLine(AUGMENT_TREES[String(champion)]!, held)!;
  return { line: line.items, items: adaptItems(line.items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, undefined, [], { champion, held }, ADAPT_FLEX.slots).items };
};
describe('a crit build keeps three crit items (T518)', () => {
  it('holds for every champion before any card, and Quinn keeps The Collector', () => {
    const low = Object.keys(AUGMENT_TREES).filter((id) => { const b = build(Number(id), []); return crit(b.line) >= 3 && crit(b.items) < 3; });
    expect(low).toEqual([]);
    expect(build(133, []).items).toContain("Runaan's Hurricane"); // T998: it wins 2 points more on her than The Collector, and it is a crit item too
    T998.on = false; // without that trade: The Collector stays only because of T518
    try { expect(build(133, []).items).toContain('The Collector'); T518.on = false; expect(build(133, []).items).not.toContain('The Collector'); } finally { T518.on = true; T998.on = true; }
  });
});
