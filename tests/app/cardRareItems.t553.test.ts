import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CARD_RARE_ITEMS } from '../../src/ai/cardRareItemsData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
import { RARE_ITEMS } from '../../src/ai/rareItemsData.js';
import { ITEM_WIN } from '../../src/ai/itemWinData.js';
import { ALT_CARDS, ALT_CARD_AT } from '../../src/ai/altTreeData.js';
import { adaptItems, buildLine, CARD_RARE, neededItems } from '../../src/app/augmentTree.js';

const items = (champion: number, held: number[]) => {
  const k = CHAMPION_KITS.find((x) => x.id === champion)!;
  return adaptItems(buildLine(AUGMENT_TREES[String(champion)], held)!.items, { damage: k.damage, frontline: k.traits.includes('frontline') }, undefined, neededItems(held.map((i) => ({ ids: [i], name: ALT_CARDS[ALT_CARD_AT[String(i)]]?.n ?? '' }))), { champion, held }, 0, []).items;
};

describe('T553: a held card may bring in an item that is rare on the champion', () => {
  it('every listed pair is positive and names champions with a tree', () => {
    for (const row of Object.values(CARD_RARE_ITEMS)) for (const p of Object.values(row)) { expect(p.v).toBeGreaterThanOrEqual(4); expect(p.on.length).toBeGreaterThan(0); }
  });
  it('the pair shows only with the card, only on its champions, and builds stay whole', () => {
    let shown = 0, tried = 0;
    for (const [card, row] of Object.entries(CARD_RARE_ITEMS)) for (const [item, p] of Object.entries(row)) for (const c of p.on.slice(0, 3)) {
      if (!AUGMENT_TREES[String(c)] || ITEM_WIN[String(c)]?.in.includes(item)) continue;
      tried++;
      const b = items(c, [Number(card)]);
      expect(b.length).toBe(6); expect(new Set(b).size).toBe(6);
      if (b.includes(item)) shown++;
      CARD_RARE.on = false; const off = items(c, [Number(card)]); CARD_RARE.on = true;
      if (!off.includes(item) && !RARE_ITEMS[String(c)]?.includes(item)) expect(items(c, [])).not.toContain(item); // T939: a champion's own rare item may stand there without the card
    }
    expect(tried).toBeGreaterThan(50); expect(shown).toBeGreaterThan(tried / 10);
  });
  it('a champion outside the pair\'s list keeps his build', () => {
    for (const [card, row] of Object.entries(CARD_RARE_ITEMS)) {
      const on = new Set(Object.values(row).flatMap((p) => p.on)), c = CHAMPION_KITS.find((k) => !on.has(k.id) && AUGMENT_TREES[String(k.id)])!.id;
      CARD_RARE.on = false; const off = items(c, [Number(card)]); CARD_RARE.on = true;
      expect(items(c, [Number(card)])).toEqual(off);
    }
  });
});
