// T1003: «كل ساحر يبدأ بغرض مانا سحري» holds for LeBlanc, Kassadin, Elise and Nidalee too: assassin mages whose players mostly finish a mana item first.
import { describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems } from '../../src/app/augmentTree.js';
import { buyOrder, MANA_MAGES } from '../../src/app/buyOrder.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

const MANA = /Luden's|Blackfire|Malignance|Archangel|Rod of Ages/;
const shown = (champion: number, held: number[]): string[] => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion)!, line = buildLine(AUGMENT_TREES[champion]!, held)!;
  const need = neededItems(held.map((id) => ({ ids: [id], name: '' })));
  const items = adaptItems(line.items, { damage: kit.damage ?? 'mixed', frontline: !!kit.traits?.includes('frontline') }, undefined, need, { champion, held }, ADAPT_FLEX.slots).items;
  return buyOrder(items, champion, held).filter((x) => !/Shoes|Boots|Greaves|Treads|Steelcaps/.test(x));
};

describe('T1003 an assassin mage starts with a mana item', () => {
  for (const [name, id] of [['LeBlanc', 7], ['Kassadin', 38], ['Elise', 60], ['Nidalee', 76]] as const)
    it(`${name} starts with one before any card`, () => { expect(shown(id, [])[0]).toMatch(MANA); });
  it('LeBlanc starts with one when Typhoon is held', () => { expect(shown(7, [1029])[0]).toMatch(MANA); });
  it('Evelynn, Fizz and Ekko are not in the rule: their players mostly start with something else', () => { for (const id of [28, 105, 245]) expect(MANA_MAGES.has(id)).toBe(false); });
});
