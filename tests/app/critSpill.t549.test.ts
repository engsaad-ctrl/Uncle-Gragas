import { describe, expect, it } from 'vitest';
import { ALT_CHAMPS } from '../../src/ai/altTreeData.js';
import { AUGMENT_TREES, ITEM_CRIT } from '../../src/ai/augmentTreesData.js';
import { ADAPT_FLEX, adaptItems, buildLine, CRIT_SPILL } from '../../src/app/augmentTree.js';

const champ = (n: string) => Number(Object.entries(ALT_CHAMPS).find(([, c]) => c.n === n)![0]);
const shown = (name: string, held: number[]) => {
  const tree = AUGMENT_TREES[String(champ(name))];
  return adaptItems(buildLine(tree, held)!.items, { damage: 'physical', frontline: false }, undefined, [], { champion: champ(name), held }, ADAPT_FLEX.slots, []);
};
const crit = (items: string[]) => items.reduce((s, i) => s + (ITEM_CRIT[i] ?? 0), 0);

describe('T549: no whole crit item over 100%', () => {
  const held = [1092, 1047];
  it('swaps the wasted crit item for one without crit and says why', () => {
    CRIT_SPILL.on = false; const before = shown('Xayah', [1077]);
    CRIT_SPILL.on = true; const after = shown('Xayah', [1077]);
    expect(crit(after.items)).toBeLessThan(crit(before.items));
    expect(after.items.length).toBe(before.items.length);
    expect(after.items).toContain('Infinity Edge');
    expect(after.swaps.some((s) => s.why.includes('الحرجة وصلت 100%:'))).toBe(true);
  });
  it('leaves a build whose crit is not over 100% as it was', () => {
    CRIT_SPILL.on = false; const before = shown('Garen', held).items;
    CRIT_SPILL.on = true;
    expect(shown('Garen', held).items).toEqual(before);
  });
});
