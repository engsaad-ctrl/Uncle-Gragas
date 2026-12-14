import { describe, expect, it } from 'vitest';
import { adaptItems, buildLine, fitOffer, isSwitched, neededItems, pickCount, ROUTE_SWITCH_STEP } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ITEM_ROUTE } from '../../src/ai/strongCardData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

// Review 2026-12-14 (fresh reviewer on the uncommitted tree code): cases that broke before the fixes.
const meOf = (champion: number) => { const k = CHAMPION_KITS.find((x) => x.id === champion); return { damage: k?.damage ?? 'mixed', frontline: !!k?.traits.includes('frontline') }; };
const built = (champion: number, held: number[]) => {
  const line = buildLine(AUGMENT_TREES[String(champion)]!, held)!;
  const need = neededItems(held.map((id) => ({ ids: [id], name: String(id) })));
  return { line, b: adaptItems(line.items, meOf(champion), undefined, need, { champion, held }, 0) };
};

describe('review fixes 2026-12-14', () => {
  it('a build switched to a route whose template is not that route by item count still keeps the route (Briar tank)', () => {
    // T474: such templates are no longer offered (tplCheck); the route keep is checked with the check off.
    expect(isSwitched(built(233, [2134, 1329, 1353, 2043]).line)).toBe(false);
    ROUTE_SWITCH_STEP.tplCheck = false;
    try {
      const { line, b } = built(233, [2134, 1329, 1353, 2043]);
      expect(isSwitched(line)).toBe(true);
      for (const s of b.swaps) if (!s.opt && !/يحتاج/.test(s.why)) expect(ITEM_ROUTE[s.in]).toBe('tank');
      expect(b.items).not.toContain('Infinity Edge');
    } finally { ROUTE_SWITCH_STEP.tplCheck = true; }
  });
  it('after a route switch no card completes the hidden direction line (Nunu tank over the AP direction)', () => {
    const tree = AUGMENT_TREES['20']!, held = [1348, 2111, 1402, 3263];
    const line = buildLine(tree, held)!;
    expect(isSwitched(line)).toBe(true);
    for (const f of fitOffer(tree, [1030, 1156], held)) expect(f.lines).not.toContain(line.name);
  });
  it('a note names the line\'s own item when a filler is swapped again (Sion)', () => {
    const { line, b } = built(14, [2001, 2140, 1006, 7006]);
    for (const s of b.swaps) if (!s.opt) { expect(line.items).toContain(s.out); expect(b.items).toContain(s.in); }
  });
  it('Weapon of Destiny\'s reason names an item of the build it is given', () => {
    const tree = AUGMENT_TREES['2']!, held = [12317], { b } = built(2, held);
    const why = fitOffer(tree, [3081], held, undefined, undefined, b.items)[0]!.because.filter((x) => x.includes('يقوى'));
    for (const w of why) expect(b.items.some((x) => w.includes(x))).toBe(true);
  });
  it('the pick count skips Pentakill and counts a twin once', () => {
    expect(pickCount([3176, 1001])).toBe(1);
    expect(pickCount([])).toBe(0);
  });
});
