// T1004: three of the owner's fixed cases on the main tree (17 Karthus, 34 Sivir, 40 Twisted Fate).
import { afterEach, describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems, T1004 } from '../../src/app/augmentTree.js';
import { buyOrder } from '../../src/app/buyOrder.js';
import { AUGMENT_TREES, ITEM_KIND } from '../../src/ai/augmentTreesData.js';
import { ALT_CARDS, ALT_CARD_AT } from '../../src/ai/altTreeData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

const BOOTS = /Shoes|Boots|Greaves|Treads|Steelcaps/;
const shown = (champion: number, held: number[]): string[] => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion)!, line = buildLine(AUGMENT_TREES[champion]!, held)!;
  const items = adaptItems(line.items, { damage: kit.damage ?? 'mixed', frontline: !!kit.traits?.includes('frontline') }, undefined, neededItems(held.map((id) => ({ ids: [id], name: '' }))), { champion, held }, ADAPT_FLEX.slots).items;
  return buyOrder(items, champion, held).filter((x) => !BOOTS.test(x));
};
const ETHEREAL = 1029, BEES = 3086, SNIPER = 1113, MISSILE = 1133, SCOPIEST = 1115, HASTE = 1098, ADAPT = 1205, BASICS = 1004;
afterEach(() => { T1004.on = true; });
describe('T1004 the owner\'s words on the main tree', () => {
  it('Karthus with Ethereal Weapon: a mana item, then Lich Bane', () => { const b = shown(30, [ETHEREAL, BEES]); expect(b[0]).toBe('Blackfire Torch'); expect(b[1]).toBe('Lich Bane'); });
  it('a mage without Lich Bane in the line gets one with Ethereal Weapon (Lux)', () => { expect(shown(99, [ETHEREAL])[1]).toBe('Lich Bane'); expect(shown(99, [])).not.toContain('Lich Bane'); });
  it('a healer keeps the support build with Ethereal Weapon (Soraka)', () => { expect(shown(16, [ETHEREAL])).not.toContain('Lich Bane'); });
  it('Katarina with Goliath and Cho\'Gath with Tank Engine and Pressure Cooker build Heartsteel', () => {
    const id = (n: string) => Number(Object.entries(ALT_CARD_AT).find(([, i]) => ALT_CARDS[i]?.n === n)![0]);
    expect(shown(55, [id('Goliath')])).toContain('Heartsteel'); expect(shown(31, [id('Tank Engine'), id('Pressure Cooker')])).toContain('Heartsteel'); expect(shown(55, [])).not.toContain('Heartsteel');
  });
  it('Sivir: Essence Reaver first only when Skilled Sniper is the first card', () => { expect(shown(15, [SNIPER, MISSILE])[0]).toBe('Essence Reaver'); expect(shown(15, [MISSILE, SNIPER])[0]).not.toBe('Essence Reaver'); });
  it('Twisted Fate with ADAPt and an attack card stays ability power', () => {
    const ap = (b: string[]) => b.filter((x) => ITEM_KIND[x] === 'ap').length, held = [SCOPIEST, HASTE, ADAPT, BASICS];
    const b = shown(4, held); expect(ap(b)).toBeGreaterThanOrEqual(3); expect(b.slice(0, 3)).toContain('Lich Bane');
    T1004.on = false; expect(ap(shown(4, held))).toBeLessThan(3);
  });
});
