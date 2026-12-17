import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, buildLine, neededItems } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

describe('T527: a card never puts an item the shop does not sell in the build', () => {
  it("Upgrade Zhonya's asks for Zhonya's Hourglass, not Wooglet's Witchcap", () => {
    const need = neededItems([{ ids: [1318], name: "Upgrade Zhonya's" }]);
    for (const [id, tree] of Object.entries(AUGMENT_TREES)) {
      const b = adaptItems(buildLine(tree, [1318])!.items, { damage: 'magic', frontline: false }, undefined, need, { champion: Number(id), held: [1318] }, ADAPT_FLEX.slots);
      expect(b.items, id).toContain("Zhonya's Hourglass");
      expect(b.items, id).not.toContain("Wooglet's Witchcap");
      expect(b.swaps.map((s) => s.why).join(), id).not.toContain('Wooglet');
    }
  });
});
