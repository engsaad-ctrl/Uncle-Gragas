import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems } from '../../src/app/augmentTree.js';

// T448 (Codex T446 root audit): the screens keep the line's items; enemy counters and swaps stay as optional suggestions.
describe('one plan: the line stays, changes become suggestions (T448)', () => {
  const line = ["Sorcerer's Shoes", "Luden's Echo", 'Shadowflame', "Rabadon's Deathcap", 'Void Staff', "Zhonya's Hourglass"];
  const me = { damage: 'magic', frontline: false };
  const enemy = { tanks: 0, cc: 0, magic: 0, healers: 3 };
  it('the screens pass ADAPT_FLEX.slots = 0', () => expect(ADAPT_FLEX.slots).toBe(0));
  it('with no flex, an enemy counter is suggested, not put in the build', () => {
    const all = adaptItems(line, me, enemy, [], undefined);
    expect(all.items).toContain('Morellonomicon');
    const kept = adaptItems(line, me, enemy, [], undefined, 0);
    expect(kept.items).toEqual(line);
    const s = kept.swaps.find((x) => x.in === 'Morellonomicon');
    expect(s?.opt).toBe(true);
  });
  it('a held card\'s own item still goes in', () => {
    const r = adaptItems(line, me, undefined, [{ card: 'Q', items: ['Liandry\'s Torment'] }], undefined, 0);
    expect(r.items).toContain("Liandry's Torment");
    expect(r.swaps.find((x) => x.in === "Liandry's Torment")?.opt).toBeUndefined();
  });
});
