// T1022: Infinity Edge never stands as the only crit item after a free swap, and a pull across damage kinds reads both names of an item and his other cards.
import { afterEach, describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems, T1022 } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES, ITEM_CRIT, ITEM_KIND } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

const shown = (champion: number, held: number[]): string[] => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion)!, line = buildLine(AUGMENT_TREES[champion]!, held)!;
  return adaptItems(line.items, { damage: kit.damage ?? 'mixed', frontline: !!kit.traits?.includes('frontline') }, undefined, neededItems(held.map((id) => ({ ids: [id], name: '' }))), { champion, held }, ADAPT_FLEX.slots).items;
};
const lone = (b: readonly string[]): boolean => b.includes('Infinity Edge') && b.filter((x) => (ITEM_CRIT[x] ?? 0) > 0).length < 2;
const SNIPER = 1113, VULNERABILITY = 1092, OVERFLOW = 1311;
afterEach(() => { T1022.on = true; });
describe('T1022', () => {
  it('Jayce with Skilled Sniper: no lone Infinity Edge', () => {
    expect(lone(shown(126, [SNIPER]))).toBe(false);
    T1022.on = false; expect(lone(shown(126, [SNIPER]))).toBe(true);
  });
  it("Ashe with Vulnerability keeps Runaan's Hurricane, not Liandry's Torment", () => {
    const b = shown(22, [VULNERABILITY]); expect(b).toContain("Runaan's Hurricane"); expect(b).not.toContain("Liandry's Torment");
  });
  it("Kog'Maw on ability power gets no Muramana from Overflow's buyers", () => {
    const b = shown(96, [OVERFLOW]); expect(b.filter((x) => ITEM_KIND[x] === 'ap').length).toBeGreaterThanOrEqual(4); expect(b).not.toContain('Muramana'); expect(b).not.toContain('Manamune');
  });
  it('Yasuo may hold Infinity Edge alone: his kit doubles crit', () => { expect(shown(157, [])).toContain('Infinity Edge'); });
});
