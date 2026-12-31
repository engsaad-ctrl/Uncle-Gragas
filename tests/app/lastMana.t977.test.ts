import { describe, expect, it } from 'vitest';
import { adaptItems, buildLine, neededItems, T977 } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ALT_CARDS } from '../../src/ai/altTreeData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
import { buyOrder } from '../../src/app/buyOrder.js';
// The owner's rules: a mage opens with a mana item, Ezreal with Manamune. A swap may not take the only one the build has.
const MANA = /Luden|Blackfire|Archangel|Rod of Ages|Malignance|Manamune/;
const first = (id: number, held: number[]): string => {
  const c = CHAMPION_KITS.find((k) => k.id === id)!, need = neededItems(held.map((h) => ({ ids: [h], name: '' })));
  const f = adaptItems(buildLine(AUGMENT_TREES[String(id)]!, held)!.items, { damage: c.damage, frontline: c.traits.includes('frontline') }, undefined, need, { champion: id, held }, 0, []);
  return buyOrder(f.items, id, held).filter((x) => !/Boots|Shoes|Greaves|Treads|Steelcaps/.test(x))[0]!;
};
void ALT_CARDS;
describe('T977', () => {
  // Firebrand is left out: it gives Twisted Fate an attack build, which never had a mana item
  it('Taliyah, Syndra, Brand and Twisted Fate open with mana whatever single card they hold, unless the card brings its own item', () => {
    const bad: string[] = [], off: string[] = [];
    for (const id of [163, 134, 63, 4]) for (const h of [1006, 1025, 1073, 1105, 1116, 1301, 1326, 2026, 2043, 2116, 3036]) {
      if (!MANA.test(first(id, [h]))) bad.push(`${id}+${h}`);
      T977.on = false; try { if (!MANA.test(first(id, [h]))) off.push(`${id}+${h}`); } finally { T977.on = true; }
    }
    expect(off.length).toBeGreaterThan(0); expect(bad).toEqual([]);
  });
  it('Ezreal keeps Manamune with Ethereal Weapon', () => { expect(first(81, [1029])).toBe('Manamune'); T977.on = false; try { expect(first(81, [1029])).not.toBe('Manamune'); } finally { T977.on = true; } });
});
