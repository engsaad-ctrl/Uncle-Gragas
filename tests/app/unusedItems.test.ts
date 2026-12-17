import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, buildLine, neededItems } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
import { CARD_UNUSED, championUnused } from '../../src/ai/unusedItemsData.js';

const build = (id: number, held: number[], bought: string[] = []) => {
  const kit = CHAMPION_KITS.find((k) => k.id === id);
  const line = buildLine(AUGMENT_TREES[String(id)], held)!;
  return adaptItems(line.items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, undefined, neededItems(held.map((i) => ({ ids: [i], name: '' }))), { champion: id, held }, ADAPT_FLEX.slots, bought);
};

describe('T525: no item nobody finishes on this champion or with a held card', () => {
  it("Draw Your Sword (melee) never shows Runaan's Hurricane", () => {
    expect(CARD_UNUSED['1134']).toContain("Runaan's Hurricane");
    for (const id of Object.keys(AUGMENT_TREES)) {
      const b = build(Number(id), [1134]);
      expect(b.items, id).not.toContain("Runaan's Hurricane");
      expect(new Set(b.items).size, id).toBe(6);
    }
  });
  it('also with a second card that keeps the build on one route', () => {
    for (const [id, card] of [[22, 1157], [17, 1157], [17, 2125]]) expect(build(id, [1134, card]).items).not.toContain("Runaan's Hurricane");
  });
  it("no build holds an item its champion's players never finish", () => {
    for (const id of Object.keys(AUGMENT_TREES)) {
      const never = new Set(championUnused(Number(id)));
      expect(build(Number(id), []).items.filter((n) => never.has(n)), id).toEqual([]);
    }
  });
  it('an item he already bought stays', () => {
    expect(build(222, [1134], ["Runaan's Hurricane"]).items).toContain("Runaan's Hurricane");
  });
});
