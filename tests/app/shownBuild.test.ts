import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, buildLine, neededItems } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

// T455 (Codex T454 review cases): one plan for the shown build: quests stay whole, no item twice under two names, no step undoes another,
// a card under two ids gives one build, and every note names an item that is in the build (optional ones replace an item that is).
const shown = (champion: number, cards: { ids: number[]; name: string }[], me = { damage: 'physical', frontline: true }) => {
  const held = cards.map((c) => c.ids[0]!); const line = buildLine(AUGMENT_TREES[String(champion)]!, held)!;
  return adaptItems(line.items, me, undefined, neededItems(cards), { champion, held }, ADAPT_FLEX.slots);
};
const notesOk = (r: { items: string[]; swaps: { in: string; out: string; opt?: boolean }[] }) => {
  for (const s of r.swaps) if (s.opt) { expect(r.items).toContain(s.out); expect(r.items).not.toContain(s.in); } else expect(r.items).toContain(s.in);
};
describe('the shown build is one plan (T455)', () => {
  it('Urgot with Upgrade Infinity Edge and Ultra Hydra keeps all three Hydras', () => {
    const r = shown(6, [{ ids: [1336], name: 'Upgrade Infinity Edge' }, { ids: [2141], name: 'Ultra Hydra' }]);
    for (const h of ['Profane Hydra', 'Ravenous Hydra', 'Titanic Hydra']) expect(r.items).toContain(h);
    notesOk(r);
  });
  it('Olaf with Icathia\'s Fall: both quest items, no Stridebreaker beside a Hydra, notes match the build', () => {
    const r = shown(2, [{ ids: [1361, 393], name: "Icathia's Fall" }]);
    expect(r.items).toContain('Sunfire Aegis'); expect(r.items).toContain('Hollow Radiance');
    expect(r.items.includes('Stridebreaker') && r.items.some((x) => /Hydra/.test(x))).toBe(false);
    notesOk(r);
  });
  it('Sona with Jeweled Gauntlet never holds Archangel\'s Staff and Seraph\'s Embrace together', () => {
    const r = shown(37, [{ ids: [1048], name: 'Jeweled Gauntlet' }], { damage: 'magic', frontline: false });
    expect(r.items.includes("Archangel's Staff") && r.items.includes("Seraph's Embrace")).toBe(false);
    notesOk(r);
  });
  it('Deft as 22 or 1022 gives Olaf the same build', () => {
    const a = shown(2, [{ ids: [1022, 22], name: 'Deft' }]), b = shown(2, [{ ids: [22, 1022], name: 'Deft' }]);
    expect(b.items).toEqual(a.items);
  });
});
