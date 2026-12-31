import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { fitOffer, fitPercent, shownParts } from '../../src/app/augmentTree.js';

// T404 (owner 2026-12-04 «اضف نقاط التوفق والعقوبات بالنقص»): the card's number shown as its points and penalties, adding up exactly.
describe('fit parts (T404)', () => {
  const champs = Object.keys(AUGMENT_TREES).slice(0, 40);
  it('the parts add up to the fit, and the shown whole points add up to the shown 0-100 number', () => {
    let checked = 0;
    for (const c of champs) {
      const tree = AUGMENT_TREES[c];
      const ids = Object.keys(tree.a).map(Number);
      const helds = [[], ids.slice(0, 1), ids.slice(1, 3), ids.slice(0, 4)];
      for (const held of helds) {
        for (const id of ids.slice(0, 25)) {
          const f = fitOffer(tree, [id], held, { tanks: 3, cc: 3, magic: 3, healers: 2 })[0];
          expect(f.parts.reduce((s, p) => s + p.n, 0)).toBeCloseTo(f.fit, 6);
          const s = shownParts(f.parts);
          expect(s.total).toBe(fitPercent(tree, id, held, { tanks: 3, cc: 3, magic: 3, healers: 2 }));
          expect(s.parts.reduce((t, p) => t + p.n, 0)).toBe(s.total);
          expect(s.parts.every((p) => Number.isInteger(p.n))).toBe(true);
          // each shown part is its own value rounded up or down, never moved further
          for (const p of s.parts) { const own = f.parts.find((q) => q.t === p.t); if (own) expect(Math.abs(p.n - own.n)).toBeLessThan(1); }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  }, 240_000); // loops every champion and offer; 1.4 s alone, past 10 s under the full parallel run
  it('the base comes first; a penalty is negative', () => {
    expect(shownParts([{ n: 45, t: 'أساس' }, { n: 10, t: 'خط' }, { n: -8, t: 'نوع' }])).toEqual({ parts: [{ n: 45, t: 'أساس' }, { n: 10, t: 'خط' }, { n: -8, t: 'نوع' }], total: 47 });
    expect(shownParts([{ n: 95, t: 'أساس' }, { n: 20, t: 'خط' }]).parts.at(-1)).toEqual({ n: -15, t: 'الرقم محصور بين 0 و100' });
  });
});
