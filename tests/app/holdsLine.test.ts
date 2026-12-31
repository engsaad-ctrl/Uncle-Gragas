import { describe, expect, it } from 'vitest';
import { buildLine, buildWhy, holdsLine, lineTitle } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

// T520: «خطك مع بطاقاتك» and the line's own sentence are only said when he holds one of the line's cards.
describe('the build speaks of his cards only when he holds one of them (T520)', () => {
  it('holds for every champion and every single card', () => {
    let without = 0; const wrong: string[] = [];
    for (const [id, tree] of Object.entries(AUGMENT_TREES)) for (const card of Object.keys(tree.a).map(Number)) {
      const held = [card], line = buildLine(tree, held); if (!line || holdsLine(tree, held, line)) continue;
      without++;
      if (lineTitle(tree, held).includes('بطاقاتك')) wrong.push(`${id} ${card}`);
      if (!/^يبنيه \d/.test(line.why) && !buildWhy(line, line.items, tree, held).startsWith('إذا جاءتك بطاقاته: ')) wrong.push(`${id} ${card} why`);
    }
    expect(without).toBeGreaterThan(100); expect(wrong).toEqual([]);
  }, 240_000);
  it('keeps the title and the sentence when one of its cards is held', () => {
    const tree = AUGMENT_TREES['43']!, line = { name: tree.lines[0]![0], why: tree.lines[0]![1], items: tree.lines[0]![2] };
    const own = Number(Object.keys(tree.a).find((c) => tree.a[c]![2].includes(0)));
    expect(holdsLine(tree, [own], line)).toBe(true);
    expect(buildWhy(line, line.items, tree, [own])).toBe(line.why);
    expect(buildWhy(line, line.items, tree, [])).toBe(`إذا جاءتك بطاقاته: ${line.why}`);
  });
});
