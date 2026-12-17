import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { NEVER_OFFERED } from '../../src/ai/champCardsData.js';
import { offeredTo } from '../../src/renderer/fit.js';

describe('T524: the list holds the cards the game gives this champion', () => {
  const cards = [{ id: 2141 }, { id: 1390 }]; // Ultra Hydra, a mage card
  it('Ahri never gets Ultra Hydra; a held card stays', () => {
    expect(offeredTo(cards, 103).map((a) => a.id)).toEqual([1390]);
    expect(offeredTo(cards, 103, new Set([2141]))).toHaveLength(2);
    expect(offeredTo(cards, undefined)).toHaveLength(2);
  });
  it('every champion keeps more than 100 cards', () => {
    for (const [id, never] of Object.entries(NEVER_OFFERED)) expect(244 - never.length, id).toBeGreaterThan(100);
  });
  it('Mystic Guard carries the score of Fortified, the same card for armor', () => {
    for (const id of ['54', '89', '78']) expect(AUGMENT_TREES[id].a[3264][0]).toBe(AUGMENT_TREES[id].a[3265][0]);
  });
});
