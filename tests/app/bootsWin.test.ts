import { describe, expect, it } from 'vitest';
import { BOOTS_WIN } from '../../src/ai/bootsWinData.js';
import { adaptItems, BOOTS_WIN_MIN, winBoots } from '../../src/app/augmentTree.js';

// Night 12-05 (phase 4c): the line's boots answer the enemy's magic count, from our games.
const KIND: Record<string, string> = { "Sorcerer's Shoes": 'ap', "Spellslinger's Shoes": 'ap', "Berserker's Greaves": 'ad', 'Gunmetal Greaves': 'ad' };
const pairFor = (many: boolean) => {
  for (const [c, r] of Object.entries(BOOTS_WIN)) {
    const t = many ? r.m : r.p;
    for (const a of r.in) for (const b of r.in) if (a !== b && !KIND[a] && !KIND[b] && (t[b] ?? 0) - (t[a] ?? 0) >= BOOTS_WIN_MIN + 1) return { c: Number(c), a, b };
  }
  throw new Error('no pair');
};

describe('boots by the enemy team', () => {
  it('swaps the boots to a better pair against few magic enemies', () => {
    const { c, a } = pairFor(false);
    const r = winBoots(['X', a, 'Y'], c, { tanks: 0, cc: 0, magic: 1 });
    expect(r.items[1]).not.toBe(a);
    expect(r.swaps[0]!.out).toBe(a);
    expect(r.swaps[0]!.why).toBe('أفضل ضد هذا الخصم:');
  });
  it('uses the magic table against 3+ magic enemies', () => {
    const { c, a } = pairFor(true);
    const r = winBoots(['X', a], c, { tanks: 0, cc: 0, magic: 3 });
    expect(r.swaps[0]!.why).toBe('أفضل ضد السحر:');
  });
  it('does nothing without the enemy team, and adaptItems keeps the old list then', () => {
    const { c, a } = pairFor(false);
    expect(winBoots(['X', a], c, undefined).swaps).toEqual([]);
    expect(adaptItems(['X', a], { damage: 'physical', frontline: false }, undefined, [], { champion: c, held: [] }).items).toContain(a);
  });
  it('keeps the boots kind: magic and attack-speed boots never leave or enter a line by this swap', () => {
    for (const [c, r] of Object.entries(BOOTS_WIN)) for (const a of r.in) for (const m of [1, 3]) {
      const s = winBoots([a], Number(c), { tanks: 0, cc: 0, magic: m }).swaps[0];
      if (s) expect(KIND[s.in] ?? 'none').toBe(KIND[a] ?? 'none');
    }
  });
});
