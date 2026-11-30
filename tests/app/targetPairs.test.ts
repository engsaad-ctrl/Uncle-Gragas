import { describe, expect, it } from 'vitest';
import { championPairs, heldLine, targetHints } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_PAIRS, TARGET_PAIRS } from '../../src/ai/targetPairsData.js';

// T329/T330: target pair per line and the champion's measured pairs, hints only (fitOffer still ranks).
const TWITCH = 29, tree = AUGMENT_TREES[String(TWITCH)];

describe('target pairs and champion pairs (T329, T330)', () => {
  it('lists up to 12 measured pairs per champion, every card rated by the tree', () => {
    const list = CHAMPION_PAIRS[String(TWITCH)];
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(12);
    for (const [a, b] of list) { expect(tree.a[a]).toBeDefined(); expect(tree.a[b]).toBeDefined(); }
  });

  it('marks a pair half-held and puts it first, and done when both are held', () => {
    const [a, b] = CHAMPION_PAIRS[String(TWITCH)].at(-1)!;
    const half = championPairs(TWITCH, [a]);
    expect(half.find((p) => p.a === a && p.b === b)?.state).toBe('half');
    expect(half[0].state).toBe('half'); // half-held pairs come first
    expect(championPairs(TWITCH, [a, b]).find((p) => p.a === a && p.b === b)?.state).toBe('done');
    expect(championPairs(TWITCH, [], [b]).find((p) => p.a === a && p.b === b)?.offeredNow).toEqual([b]);
    expect(championPairs(undefined, [])).toEqual([]);
  });

  it("with nothing held, shows up to 3 lines' targets; with a line followed, only that line's, and a finished pair disappears", () => {
    const aim = targetHints(tree, TWITCH, []);
    expect(aim.length).toBeGreaterThan(0);
    expect(aim.length).toBeLessThanOrEqual(3);
    expect(aim.every((h) => h.state === 'aim')).toBe(true);
    const line0 = TARGET_PAIRS[String(TWITCH)]?.['0'];
    if (line0) {
      const [a, b] = line0;
      const next = targetHints(tree, TWITCH, [a]);
      const name = heldLine(tree, [a])?.name;
      expect(next.every((h) => h.line === name)).toBe(true);
      if (next[0]?.a === a) expect(next[0]).toMatchObject({ state: 'next', have: a, missing: [b] });
      expect(targetHints(tree, TWITCH, [a, b]).some((h) => h.a === a && h.b === b)).toBe(false);
    }
  });
});
