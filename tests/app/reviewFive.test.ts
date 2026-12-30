import { describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems, winItems, cardSwaps, T480 } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

// T480 (Codex review 5): build errors found by replaying cases (knowledge/codex-claude/T479-review-5, T480-review5-fixes).
const shown = (champ: number, held: { id: number; name: string }[], me = { damage: 'magic', frontline: false }) => {
  const ids = held.map((h) => h.id), line = buildLine(AUGMENT_TREES[champ]!, ids)!;
  return adaptItems(line.items, me, undefined, neededItems(held.map((h) => ({ ids: [h.id], name: h.name }))), { champion: champ, held: ids }, ADAPT_FLEX.slots);
};
describe('T480 review 5 fixes', () => {
  it('Upgrade Sheen needs a finished Spellblade item, never the Sheen part (Ekko keeps Dusk and Dawn)', () => {
    expect(neededItems([{ ids: [1996], name: 'Upgrade Sheen' }])[0]!.items).toContain('Lich Bane');
    const r = shown(245, [{ id: 1996, name: 'Upgrade Sheen' }]);
    expect(r.items).not.toContain('Sheen');
    expect(r.items).toContain('Dusk and Dawn');
  });
  it('the win tables read Manamune under Muramana (Ezreal keeps Manamune with Bouncing Bees; T939: the case under the RD2 table)', () => {
    const held = [3048], line = buildLine(AUGMENT_TREES[81]!, held)!;
    expect(line.items).toContain('Manamune');
    expect(cardSwaps(line.items, 81, held).swaps.map((s) => s.out)).not.toContain('Manamune');
    T480.alias = false;
    // T946: the tables hold one row for both forms, under the name the shop sells, so this no longer hangs on the alias
    try { expect(cardSwaps(line.items, 81, held).swaps.map((s) => s.out)).not.toContain('Manamune'); } finally { T480.alias = true; }
  });
  it('the one-basis comparison exists but stays off: on 52k held-out games its swaps lost (K4 -1.75 [-2.9, -0.6])', () => {
    const items = ["Mercury's Treads", "Warmog's Armor", 'Heartsteel', 'Spirit Visage', 'Thornmail', 'Unending Despair'];
    expect(T480.basis).toBe(false);
    // T663: under the RD table Mundo's swaps are the same either way; Jax's Heartsteel swap differs (off: Jak'Sho; on: Wit's End)
    expect(winItems(items, 24, [3063]).swaps.find((s) => s.out === 'Heartsteel')?.in).toBe("Jak'Sho, The Protean");
    T480.basis = true;
    try { expect(winItems(items, 24, [3063]).swaps.find((s) => s.out === 'Heartsteel')?.in).not.toBe("Jak'Sho, The Protean"); } finally { T480.basis = false; }
  });
  it('no note names a replaced item that is still in the shown build (Galio with Wooglet\'s Witchcap)', () => {
    const r = shown(3, [{ id: 1156, name: "Wooglet's Witchcap" }], { damage: 'magic', frontline: true });
    for (const s of r.swaps.filter((x) => !x.opt)) expect(r.items).not.toContain(s.out);
  });
});
