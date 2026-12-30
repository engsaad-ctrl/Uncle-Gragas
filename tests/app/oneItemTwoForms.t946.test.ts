import { describe, expect, it } from 'vitest';
import { ITEM_WIN } from '../../src/ai/itemWinData.js';
import { CARD_ITEM_WIN } from '../../src/ai/cardItemWinData.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { adaptItems, buildLine } from '../../src/app/augmentTree.js';

// T946: an item that grows into another (Winter's Approach into Fimbulwinter) is one item in the win tables, under the name the shop sells.
const GROWN = ['Muramana', "Seraph's Embrace", 'Fimbulwinter', 'Diadem of Songs'];
describe('T946 one item, two forms', () => {
  it('no win table names a grown form', () => {
    for (const r of Object.values(ITEM_WIN)) for (const g of GROWN) { expect(r.in).not.toContain(g); expect(r.b[g]).toBeUndefined(); }
    for (const r of Object.values(CARD_ITEM_WIN)) for (const g of GROWN) expect(r[g]).toBeUndefined();
  });
  it('Ryze keeps the winning mana item, not the losing Frozen Heart', () => {
    const l = buildLine(AUGMENT_TREES['13'], [])!, items = adaptItems(l.items, { damage: 'magic', frontline: false }, undefined, [], { champion: 13, held: [] }, 0, []).items;
    expect(items).toContain("Winter's Approach"); expect(items).not.toContain('Frozen Heart');
  });
});
