// T989: a pair the screen calls proven also moves the card's number.
import { expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { fitOffer } from '../../src/app/augmentTree.js';
const move = (c: string, held: number, card: number) => fitOffer(AUGMENT_TREES[c]!, [card], [held])[0]!.fit - fitOffer(AUGMENT_TREES[c]!, [card], [])[0]!.fit;
it('Ultimate Revolution + Ultimate Awakening and Infinite Recursion + Thread the Needle lift each other on Annie', () => {
  const [rev, awake, rec, needle] = [1088, 1349, 1388, 1084] as const;
  for (const [h, c] of [[rev, awake], [awake, rev], [rec, needle], [needle, rec]] as const) expect(move('1', h, c), `${h} then ${c}`).toBeGreaterThan(2);
});
