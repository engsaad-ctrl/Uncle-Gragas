// T1015: «كل ساحر يبدأ بغرض مانا سحري» also where a card's line brings no mana item at all.
import { describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems, T1015 } from '../../src/app/augmentTree.js';
import { buyOrder } from '../../src/app/buyOrder.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
const MANA = /Luden's|Blackfire|Malignance|Archangel|Rod of Ages/;
const shown = (champion: number, held: number[], cards: string[] = []): string[] => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion)!, line = buildLine(AUGMENT_TREES[champion]!, held)!;
  const need = neededItems(held.map((id, i) => ({ ids: [id], name: cards[i] ?? '' })));
  return buyOrder(adaptItems(line.items, { damage: kit.damage ?? 'mixed', frontline: !!kit.traits?.includes('frontline') }, undefined, need, { champion, held }, ADAPT_FLEX.slots).items, champion, held).filter((x) => !/Shoes|Boots|Greaves|Treads|Steelcaps/.test(x));
};
const all = (champion: number): number[] => Object.keys(AUGMENT_TREES[champion]!.a).map(Number);
describe('T1015 a mage line without a mana item gets one', () => {
  it('LeBlanc starts with a mana item under every single card whose build is ability power', () => { const none = all(7).filter((c) => !shown(7, [c]).some((x) => MANA.test(x))); expect(none).toEqual([]); });
  it('the rule is what does it', () => { T1015.on = false; try { expect(all(7).some((c) => !shown(7, [c]).some((x) => MANA.test(x)))).toBe(true); } finally { T1015.on = true; } });
  it("Azir keeps his own start: his players begin with Nashor's Tooth", () => { expect(shown(268, [])).toContain("Nashor's Tooth"); expect(shown(268, []).some((x) => MANA.test(x))).toBe(false); });
  it('a build never holds an item twice and keeps its size', () => { for (const c of all(7)) { const b = shown(7, [c]); expect(new Set(b).size).toBe(b.length); } });
});
