import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { cardRows, shortLabel } from '../../src/app/cardRows.js';

// T404 mini read: the cards page rows (preview 6): best first, short chips that add up to the shown number, the line's items.
describe('card rows (T404 mini read)', () => {
  const SHORT = new Set(['أساس', 'يكمل خطك', 'خارج خطك', 'مع بطاقاتك', 'سلاح القدر', 'المواقع', 'مرتبط ببطاقتك', 'يتعارض مع بطاقتك', 'الفريقان', 'نفس الإحصائية', 'كريت فوق 100', 'المهارة', 'نوع ضرر لا يناسب', 'بلا مانا', 'بلا كريت', 'شرطها لا يتحقق', 'سقف 100']);
  const trees = Object.entries(AUGMENT_TREES).slice(0, 25);

  it('every row: base chip first, short labels only, chips add up to the number, at most six items, best first', () => {
    let checked = 0;
    for (const [champ, tree] of trees) {
      const ids = Object.keys(tree.a).map(Number);
      for (let k = 0; k + 4 <= Math.min(ids.length, 24); k += 4) {
        const held = ids.slice(k, k + 1), offer = ids.slice(k + 1, k + 4);
        const rows = cardRows(tree, offer, held, undefined, Number(champ));
        expect(rows.map((r) => r.id).sort()).toEqual([...offer].sort());
        for (let i = 1; i < rows.length; i++) expect(rows[i - 1].total).toBeGreaterThanOrEqual(rows[i].total);
        for (const r of rows) {
          expect(r.chips[0].base).toBe(true);
          expect(r.chips[0].label).toBe('أساس');
          for (const c of r.chips) expect(SHORT.has(c.label), c.label).toBe(true);
          expect(r.chips.reduce((s, c) => s + c.n, 0)).toBe(r.total);
          expect(r.total).toBeGreaterThanOrEqual(0);
          expect(r.total).toBeLessThanOrEqual(100);
          expect(r.items.length).toBeLessThanOrEqual(6);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('no cards: no rows; an unknown reason keeps its own words', () => {
    const [, tree] = trees[0];
    expect(cardRows(tree, [], [], undefined, undefined)).toEqual([]);
    expect(shortLabel('سبب جديد')).toBe('سبب جديد');
  });
});
