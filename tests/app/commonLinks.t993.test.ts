// T993: no support build without a heal or shield for allies; champions written without card links have the common ones.
import { expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { T993, buildLine } from '../../src/app/augmentTree.js';
const SUPPORT = ['Moonstone Renewer', 'Echoes of Helia', 'Sword of Blossoming Dawn'];
const SCOPIEST = [1115], BREAD_AND_JAM = [1150];
it('Yunara with Scopiest Weapons and Bread And Jam stays a marksman', () => {
  const t = AUGMENT_TREES['804']!;
  const id = (why: number[]) => why.find((i) => t.a[i])!;
  const cards = [id(SCOPIEST), id(BREAD_AND_JAM)];
  expect(buildLine(t, cards)!.items.some((n) => SUPPORT.includes(n))).toBe(false);
  T993.on = false; expect(buildLine(t, cards)!.items.some((n) => SUPPORT.includes(n))).toBe(true); T993.on = true;
});
it('Camille, Kled and Rek\'Sai have card links like the others', () => { for (const c of ['164', '240', '421']) expect(AUGMENT_TREES[c]!.after.length, c).toBeGreaterThan(80); });
