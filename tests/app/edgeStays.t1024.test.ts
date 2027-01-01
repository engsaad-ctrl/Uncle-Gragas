// T1024: a crit build keeps Infinity Edge and its armor penetration: no free swap ends with three or more crit items without them.
import { afterEach, describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems, T1024 } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES, ITEM_CRIT } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

/** Champions whose line is a crit build; every card of each. */
const CRIT_LINES: readonly number[] = [22, 11, 222, 202, 15, 41];
const build = (champion: number, held: number[]): { line: string[]; items: string[]; quest: boolean } => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion)!, line = buildLine(AUGMENT_TREES[champion]!, held)!, need = neededItems(held.map((id) => ({ ids: [id], name: '' })));
  return { line: line.items, quest: need.length > 0, items: adaptItems(line.items, { damage: kit.damage ?? 'mixed', frontline: !!kit.traits?.includes('frontline') }, undefined, need, { champion, held }, ADAPT_FLEX.slots).items };
};
const crit = (items: readonly string[]): number => items.filter((x) => (ITEM_CRIT as Record<string, number>)[x] !== undefined).length;
afterEach(() => { T1024.on = true; });
describe('T1024', () => {
  it('no card without a quest takes Infinity Edge out of a build that keeps three crit items', () => {
    const broken = (): string[] => CHAMPION_KITS.filter((k) => CRIT_LINES.includes(k.id)).flatMap((k) => { const t = AUGMENT_TREES[k.id]!;
      return Object.keys(t.a).map(Number).flatMap((h) => { if (!buildLine(t, [h])) return []; const b = build(k.id, [h]); return !b.quest && b.line.includes('Infinity Edge') && !b.items.includes('Infinity Edge') && crit(b.items) >= 3 ? [`${k.name} ${h}`] : []; }); });
    expect(broken()).toEqual([]);
    T1024.on = false; expect(broken().length).toBeGreaterThan(20);
  }, 60_000);
});
