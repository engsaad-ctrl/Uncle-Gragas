import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, cardSwaps, winItems } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CARD_ITEM_WIN } from '../../src/ai/cardItemWinData.js';

// T450/T451: the build answers the held cards (measured on FRESH games), and measured win swaps stay in the shown build.
describe('build from the held cards (T450, T451)', () => {
  const me = { damage: 'mixed', frontline: false };
  it('no held card, no card swap', () => {
    const [cid, tree] = Object.entries(AUGMENT_TREES)[0]!;
    expect(cardSwaps(tree.lines[0]![2], Number(cid), []).swaps).toEqual([]);
  });
  it('some champion and card get a card swap; it stays in the shown build and is not optional', () => {
    let found = false;
    for (const [cid, tree] of Object.entries(AUGMENT_TREES)) {
      for (const card of Object.keys(CARD_ITEM_WIN)) {
        const line = tree.lines[0]![2]; const cs = cardSwaps(line, Number(cid), [Number(card)]);
        if (!cs.swaps.length) continue;
        const shown = adaptItems(line, me, undefined, [], { champion: Number(cid), held: [Number(card)] }, ADAPT_FLEX.slots);
        expect(shown.items).toContain(cs.swaps[0]!.in);
        expect(shown.swaps.find((s) => s.in === cs.swaps[0]!.in)?.opt).toBeUndefined();
        found = true; break;
      }
      if (found) break;
    }
    expect(found).toBe(true);
  });
  it('a measured win swap stays in the shown build', () => {
    let found = false;
    for (const [cid, tree] of Object.entries(AUGMENT_TREES)) {
      const line = tree.lines[0]![2]; const w = winItems(line, Number(cid), []);
      if (!w.swaps.length) continue;
      const shown = adaptItems(line, me, undefined, [], { champion: Number(cid), held: [] }, ADAPT_FLEX.slots);
      expect(shown.items).toContain(w.swaps[0]!.in);
      found = true; break;
    }
    expect(found).toBe(true);
  });
});
