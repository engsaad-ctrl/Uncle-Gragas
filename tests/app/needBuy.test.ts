import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, buildLine, neededItems } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

const ALL_AUGMENT_IDS = [1996];

describe("T528: Upgrade Sheen brings the Sheen item the champion's players buy", () => {
  it.each([[3, 'Lich Bane'], [21, 'Essence Reaver'], [86, 'Trinity Force']])('champion %i: %s', (id, item) => {
    const need = neededItems([{ ids: ALL_AUGMENT_IDS, name: 'Upgrade Sheen' }]);
    const b = adaptItems(buildLine(AUGMENT_TREES[String(id)], [ALL_AUGMENT_IDS[0]!])!.items, { damage: 'mixed', frontline: false }, undefined, need, { champion: id, held: [ALL_AUGMENT_IDS[0]!] }, ADAPT_FLEX.slots);
    expect(b.items).toContain(item);
  });
  it('T529: a Sheen item he already bought answers the card', () => {
    const need = neededItems([{ ids: ALL_AUGMENT_IDS, name: 'Upgrade Sheen' }]);
    const b = adaptItems(buildLine(AUGMENT_TREES['17'], [ALL_AUGMENT_IDS[0]!])!.items, { damage: 'magic', frontline: false }, undefined, need, { champion: 17, held: [ALL_AUGMENT_IDS[0]!] }, ADAPT_FLEX.slots, ['Dusk and Dawn']);
    expect(b.items).toContain('Dusk and Dawn');
    expect(b.items).not.toContain('Lich Bane');
  });
  it('T530: the Sheen item he bought takes the place of the one in the line', () => {
    const need = neededItems([{ ids: ALL_AUGMENT_IDS, name: 'Upgrade Sheen' }]);
    const b = adaptItems(["Mercury's Treads", 'Trinity Force', 'Sundered Sky', 'Frozen Heart', "Death's Dance", 'Spirit Visage'], { damage: 'physical', frontline: true }, undefined, need, { champion: 75, held: [ALL_AUGMENT_IDS[0]!] }, ADAPT_FLEX.slots, ['Iceborn Gauntlet']);
    expect(b.items).toContain('Iceborn Gauntlet');
    expect(b.items).not.toContain('Trinity Force');
  });
});
