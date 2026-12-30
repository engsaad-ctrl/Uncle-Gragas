import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, T516, adaptItems, buildLine } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

// T516 (owner 2026-12-17 «ايوه ادخله وانشره»): a win or card swap keeps support items and damage items apart.
const build = (champion: number, held: number[]) => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion);
  return adaptItems(buildLine(AUGMENT_TREES[String(champion)]!, held)!.items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, undefined, [], { champion, held }, ADAPT_FLEX.slots).items;
};
describe('support and damage items stay apart (T516)', () => {
  it("Seraphine's damage build keeps Blackfire Torch instead of a support item (T663: under the RD table the swap would bring Staff of Flowing Water and Ardent Censer, not Moonstone Renewer)", () => {
    const held = [53, 1038, 68, 3132], now = build(147, held);
    expect(now).toContain('Blackfire Torch'); expect(now).not.toContain('Moonstone Renewer'); expect(now).not.toContain('Staff of Flowing Water'); expect(now).not.toContain('Ardent Censer');
    T516.on = false;
    try { expect(build(147, held)).toContain('Staff of Flowing Water'); } finally { T516.on = true; }
  });
  it('a champion with no support items is untouched', () => {
    const on = build(236, [1041, 3018]); T516.on = false;
    try { expect(build(236, [1041, 3018])).toEqual(on); } finally { T516.on = true; }
  });
});
