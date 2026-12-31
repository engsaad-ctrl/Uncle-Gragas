import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
import { adaptItems, buildLine, shopName, winItems } from '../../src/app/augmentTree.js';

// T949 (review T948): one item under two names is one item, and Bandlepipes is a magic resist item.
describe('T949 names and defence', () => {
  it('the names shown are the shop names', () => {
    expect(shopName('Diadem of Songs')).toBe('Whispering Circlet');
    expect(shopName('Rite Of Ruin')).toBe('Rite of Ruin');
    expect(shopName('Rite of Ruin')).toBe('Rite of Ruin');
  });
  it('a build with Diadem of Songs never gets Whispering Circlet beside it', () => {
    for (const id of Object.keys(AUGMENT_TREES)) {
      const line = buildLine(AUGMENT_TREES[id]!, []); if (!line?.items.includes('Diadem of Songs')) continue;
      expect(winItems(line.items, Number(id), []).items.filter((x) => shopName(x) === 'Whispering Circlet').length).toBeLessThanOrEqual(1);
    }
  });
  it('Galio with card 1002 keeps an item with magic resist', () => {
    const k = CHAMPION_KITS.find((c) => c.id === 3)!, l = buildLine(AUGMENT_TREES['3']!, [1002])!;
    const items = adaptItems(l.items, { damage: k.damage, frontline: true }, undefined, [], { champion: 3, held: [1002] }, 0, []).items;
    expect(items.some((x) => ['Bandlepipes', 'Kaenic Rookern', 'Spirit Visage', "Jak'Sho, The Protean", 'Hollow Radiance', 'Force of Nature', 'Abyssal Mask', 'Locket of the Iron Solari', "Zeke's Convergence"].includes(x))).toBe(true);
  });
});
