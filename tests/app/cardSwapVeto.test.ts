import { describe, expect, it } from 'vitest';
import { buildLine, cardSwaps, CARD_SWAP } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

// T476 (owner 2026-12-15 «زميلي لعب ايكو ولم يقترح عليه دسك ان داون»): Multishot's card x item numbers alone (Lich Bane +2.1, Dusk and
// Dawn -1.2) swapped Ekko's Dusk and Dawn out, though Dusk and Dawn stands 2.8 points over Lich Bane on Ekko. The champion's own item
// number now vetoes a card swap (never makes one).
describe('card swaps: the champion own item number can stop a swap', () => {
  const ekko = AUGMENT_TREES[245]!, MULTISHOT = 2055, SPELL_SPLIT = 2072, MARKSMAGE = 1129, DIVINE = 1301; // T939: under the RD2 table Spell Split alone shows the veto, Marksmage + Divine Intervention beat the gap
  it('Ekko keeps Dusk and Dawn after Multishot', () => {
    const line = buildLine(ekko, [MULTISHOT])!;
    expect(line.items).toContain('Dusk and Dawn');
    const r = cardSwaps(line.items, 245, [MULTISHOT]);
    expect(r.items).toContain('Dusk and Dawn');
    expect(r.swaps.map((s) => s.in)).not.toContain('Lich Bane');
  });
  it('Spell Split keeps Dusk and Dawn; without the veto it swaps it for Lich Bane (the old behaviour)', () => {
    const line = buildLine(ekko, [SPELL_SPLIT])!;
    expect(cardSwaps(line.items, 245, [SPELL_SPLIT]).items).toContain('Dusk and Dawn');
    CARD_SWAP.veto = false;
    try { expect(cardSwaps(line.items, 245, [SPELL_SPLIT]).swaps.map((s) => s.in)).toContain('Lich Bane'); } finally { CARD_SWAP.veto = true; }
  });
  it('two cards that favour Lich Bane by about 5 points still beat the gap, and the shown number is the cards\' own', () => {
    const held = [MARKSMAGE, DIVINE], line = buildLine(ekko, held)!;
    const s = cardSwaps(line.items, 245, held).swaps.find((x) => x.in === 'Lich Bane');
    expect(s?.out).toBe('Dusk and Dawn');
    expect(s?.why).toContain('+5%');
  });
});
