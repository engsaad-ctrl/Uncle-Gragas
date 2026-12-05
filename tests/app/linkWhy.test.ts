import { describe, expect, it } from 'vitest';
import { LINK_NAME } from '../../src/ai/linkWhyData.js';
import { AUG_LINKS } from '../../src/ai/augmentWeightData.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { fitOffer } from '../../src/app/augmentTree.js';

// Owner 2026-12-05 «ابي كلمات مختصرة ... انا جاي العب»: a linked card names the held card it goes with, nothing more.
describe('a linked card names its partner', () => {
  it('every linked card has a name', () => {
    for (const [k, v] of Object.entries(AUG_LINKS)) {
      expect(LINK_NAME[k]).toBeTruthy();
      for (const [ids] of v) for (const x of ids) expect(LINK_NAME[String(x)]).toBeTruthy();
    }
  });
  it('the fit line is short: "يتركب مع X."', () => {
    const [a, list] = Object.entries(AUG_LINKS).find(([, v]) => v.some(([, pts]) => pts > 0))!;
    const b = list.find(([, pts]) => pts > 0)![0][0]!;
    const tree = Object.values(AUGMENT_TREES)[0]!;
    const fit = fitOffer(tree, [Number(a)], [b])[0]!;
    expect(fit.because).toContain(`يتركب مع ${LINK_NAME[String(b)]}.`);
    expect(fit.because.some((x) => x.includes('من أخذهما معًا'))).toBe(false);
  });
  it('borrowed rows say only where they come from', () => {
    const rows = Object.values(AUGMENT_TREES).flatMap((t) => Object.values(t.a).map((r) => r[1]));
    expect(rows.some((w) => w.startsWith('مستعارة من: '))).toBe(true);
    expect(rows.some((w) => w.includes('يُبنى لهم مثله') || w.includes('يشبهونه'))).toBe(false);
  });
});
