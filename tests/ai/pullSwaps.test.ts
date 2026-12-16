import { describe, expect, it } from 'vitest';
import { CARD_PULL_STEP, pullSwaps } from '../../src/app/augmentTree.js';
import { CARD_PULL, PULL_GROUP } from '../../src/ai/cardPullData.js';

// T492 (owner 2026-12-15 «اعتمد»): the build leans to what the holders of his cards buy.
describe('pullSwaps', () => {
  const lucian = ['Berserker\'s Greaves', 'Essence Reaver', 'Infinity Edge', 'Axiom Arc', 'Lord Dominik\'s Regards', 'The Collector'];
  it('Lucian with Big Shot gets Phantom Dancer for Essence Reaver', () => {
    const r = pullSwaps(lucian, 236, [1041, 3018]);
    expect(r.swaps).toHaveLength(1);
    expect(r.swaps[0]).toMatchObject({ out: 'Essence Reaver', in: 'Phantom Dancer' });
    expect(r.items).toContain('Phantom Dancer');
    expect(r.items).toHaveLength(6);
  });
  it('changes nothing without cards, without a champion, or when switched off', () => {
    expect(pullSwaps(lucian, 236, []).swaps).toEqual([]);
    expect(pullSwaps(lucian, undefined, [3018]).swaps).toEqual([]);
    const keep = CARD_PULL_STEP.swaps; CARD_PULL_STEP.swaps = 0;
    try { expect(pullSwaps(lucian, 236, [3018]).swaps).toEqual([]); } finally { CARD_PULL_STEP.swaps = keep; }
  });
  it('never touches boots or a locked item, and never repeats an item', () => {
    const r = pullSwaps(lucian, 236, [3018], new Set(['Essence Reaver']));
    expect(r.items[0]).toBe('Berserker\'s Greaves');
    expect(r.items).toContain('Essence Reaver');
    expect(new Set(r.items).size).toBe(r.items.length);
    expect(pullSwaps([...lucian.slice(0, 5), 'Phantom Dancer'], 236, [3018]).swaps).toEqual([]);
  });
  it('one swap per card and at most CARD_PULL_STEP.swaps in total, for every champion and card in the data', () => {
    for (const [c, cards] of Object.entries(CARD_PULL)) {
      const ids = Object.keys(cards).map(Number).slice(0, 4);
      const r = pullSwaps(lucian, Number(c), ids);
      expect(r.swaps.length).toBeLessThanOrEqual(CARD_PULL_STEP.swaps);
      const keep = CARD_PULL_STEP.cross; CARD_PULL_STEP.cross = false;
      try { for (const s of pullSwaps(lucian, Number(c), ids).swaps) expect(PULL_GROUP[s.in]).toBe(PULL_GROUP[s.out]); } finally { CARD_PULL_STEP.cross = keep; }
    }
  });
  it('T495: Lillia with Titan\'s Resolve gets Jak\'Sho into her all-AP build', () => {
    const lillia = ['Sorcerer\'s Shoes', 'Liandry\'s Torment', 'Blackfire Torch', 'Rylai\'s Crystal Scepter', 'Riftmaker', 'Rabadon\'s Deathcap'];
    const r = pullSwaps(lillia, 876, [1001]);
    expect(r.swaps).toHaveLength(1);
    expect(r.swaps[0].in).toBe('Jak\'Sho, The Protean');
    expect(r.items[0]).toBe('Sorcerer\'s Shoes');
  });
  it('the data holds no boots and at most three items per card', () => {
    for (const cards of Object.values(CARD_PULL)) for (const rows of Object.values(cards)) {
      expect(rows.length).toBeLessThanOrEqual(3);
      for (const [item, ratio, share] of rows) { expect(item).not.toMatch(/Boots|Greaves|Treads|Steelcaps|Shoes/); expect(ratio).toBeGreaterThanOrEqual(1.3); expect(share).toBeGreaterThanOrEqual(0.05); }
    }
  });
});
