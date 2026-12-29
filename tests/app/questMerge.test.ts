import { describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, mergeNote, neededItems, T481 } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { buildRowHtml, groupSlots, mergeNotes } from '../../src/renderer/questSlots.js';

// T481 (web research 2026-12-15; owner «اعتمد», «تمام»): a merging quest frees slots, shown as one frame and empty dashed slots.
const shown = (champ: number, held: { id: number; name: string }[], me = { damage: 'magic', frontline: false }) => {
  const ids = held.map((h) => h.id), line = buildLine(AUGMENT_TREES[champ]!, ids)!;
  return adaptItems(line.items, me, undefined, neededItems(held.map((h) => ({ ids: [h.id], name: h.name }))), { champion: champ, held: ids }, ADAPT_FLEX.slots);
};
const WOOGLET = { id: 1156, name: "Wooglet's Witchcap" }, HYDRA = { id: 2141, name: 'Ultra Hydra' }, ICATHIA = { id: 1361, name: "Icathia's Fall" };
describe('T481 quest merge', () => {
  it('Lux with Wooglet\'s Witchcap: Rabadon\'s and Zhonya\'s merge, one slot freed, and it names the next item (T877)', () => {
    const on = shown(99, [WOOGLET]);
    expect(on.merged).toEqual([{ card: "Wooglet's Witchcap", items: ["Rabadon's Deathcap", "Zhonya's Hourglass"], into: "Wooglet's Witchcap", slots: 1, freed: [on.items.at(-1)] }]);
    T481.on = false; try { const off = shown(99, [WOOGLET]); expect(on.items.slice(0, -1)).toEqual(off.items); expect(off.items).not.toContain(on.items.at(-1)); expect(off.merged).toBeUndefined(); } finally { T481.on = true; }
    expect(T481.fill).toBe('win');
  });
  it('Ultra Hydra frees two slots; Icathia\'s Fall merges into Void Immolation', () => {
    const hydra = shown(23, [HYDRA], { damage: 'physical', frontline: false });
    expect(hydra.merged?.[0]).toMatchObject({ into: 'Ultra Hydra', slots: 2 }); expect(hydra.merged![0].freed).toHaveLength(2); expect(new Set(hydra.items).size).toBe(8);
    expect(shown(54, [ICATHIA], { damage: 'magic', frontline: true }).merged?.[0]).toMatchObject({ into: 'Void Immolation', items: ['Sunfire Aegis', 'Hollow Radiance'], slots: 1 });
  });
  it('the row groups the merge where its first item stands and puts the empty freed slots last', () => {
    const b = { items: ['Boots', 'A', "Rabadon's Deathcap", 'B', "Zhonya's Hourglass"], merged: [{ card: 'W', items: ["Rabadon's Deathcap", "Zhonya's Hourglass"], into: "Wooglet's Witchcap", slots: 1, freed: [] }] };
    expect(groupSlots(b, (x) => x)).toEqual([{ kind: 'item', name: 'Boots' }, { kind: 'item', name: 'A' }, { kind: 'merge', names: ["Rabadon's Deathcap", "Zhonya's Hourglass"], into: "Wooglet's Witchcap" }, { kind: 'item', name: 'B' }, { kind: 'freed', name: '' }]);
    const html = buildRowHtml(b, (x) => x, (n) => `<i>${n}</i>`);
    expect(html).toContain('<span class="q-merge">');
    expect(html.match(/q-freed/g)).toHaveLength(1);
    expect(groupSlots({ items: ['A'] }, (x) => x)).toEqual([{ kind: 'item', name: 'A' }]);
  });
  it('the note says what merges and how many slots stay free', () => {
    expect(mergeNote({ card: 'W', items: ["Rabadon's Deathcap", "Zhonya's Hourglass"], into: "Wooglet's Witchcap", slots: 1, freed: [] })).toBe("المهمة تدمج Rabadon's Deathcap وZhonya's Hourglass في قطعة واحدة (Wooglet's Witchcap)، فتبقى لك خانة إضافية.");
    expect(mergeNotes(shown(23, [HYDRA], { damage: 'physical', frontline: false }))[0]).toContain('Ultra Hydra');
    expect(mergeNotes({ items: [] })).toEqual([]);
  });
});
