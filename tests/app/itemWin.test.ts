import { describe, expect, it } from 'vitest';
import { ITEM_WIN } from '../../src/ai/itemWinData.js';
import { ITEM_GROUPS, ITEM_KIND } from '../../src/ai/augmentTreesData.js';
import { ITEM_WIN_STEP, adaptItems, winItems } from '../../src/app/augmentTree.js';

// T413 (owner 2026-12-05 «تقترح افضل ايتمات على بناء التعزيزات»): the line's items, with up to two swaps for items that win more on the
// champion with the held cards.
const champ = Object.keys(ITEM_WIN).map(Number).find((c) => ITEM_WIN[String(c)]!.in.length >= 6)!;
const row = ITEM_WIN[String(champ)]!;
const BOOT = 'Plated Steelcaps';

describe('items that win more with his cards', () => {
  it('the table covers most champions, each with items it may swap in', () => {
    expect(Object.keys(ITEM_WIN).length).toBeGreaterThan(150);
    for (const r of Object.values(ITEM_WIN)) for (const it of r.in) expect(r.b[it]).toBeTypeOf('number');
  });
  it('swaps at most two items, only for an item of the same kind that wins at least the step more, never boots', () => {
    // The champion's six least winning items it may swap in, plus boots: the best candidates of the same kind replace them.
    const worst = [...row.in].sort((a, b) => row.b[a]! - row.b[b]!).slice(0, 5);
    const r = winItems([BOOT, ...worst], champ, []);
    expect(r.swaps.length).toBeLessThanOrEqual(ITEM_WIN_STEP.swaps + 1);
    expect(r.items[0]).toBe(BOOT);
    for (const s of r.swaps) {
      expect(ITEM_KIND[s.in] ?? '-').toBe(ITEM_KIND[s.out] ?? '-');
      expect(row.b[s.in]! - row.b[s.out]!).toBeGreaterThanOrEqual(ITEM_WIN_STEP.min);
      expect(row.in).toContain(s.in);
      expect(s.why).toMatch(/^أقوى (مع بطاقاتك|على بطلك):$/);
    }
    for (const g of ITEM_GROUPS) expect(r.items.filter((x) => g.includes(x)).length).toBeLessThanOrEqual(1);
  });
  it('reads the held cards: a card that moves an item changes its value', () => {
    const [card, items] = Object.entries(row.c).find(([, v]) => Object.keys(v).length > 0)!;
    const [it, v] = Object.entries(items)[0]!;
    expect(v).not.toBe(row.b[it]);
    // with the card held, the item's own value is the card's value, so a list of just that item never swaps it for something weaker
    const r = winItems([it], champ, [Number(card)]);
    for (const s of r.swaps) expect(s.out).toBe(it);
  });
  it('leaves the list alone for a champion with no table, and adaptItems only swaps when asked', () => {
    expect(winItems(['Infinity Edge'], 999999, [1]).swaps).toEqual([]);
    const worst = [...row.in].sort((a, b) => row.b[a]! - row.b[b]!).slice(0, 5);
    const me = { damage: 'physical', frontline: false };
    expect(adaptItems(worst, me).items).toEqual(adaptItems(worst, me, undefined, [], undefined).items);
    expect(adaptItems(worst, me, undefined, [], { champion: champ, held: [] }).swaps.length).toBe(winItems(worst, champ, []).swaps.length);
  });
});
