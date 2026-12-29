import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ADAPT_FLEX, adaptItems, beforeMerge, buildLine, lineForOwned, setAltTree, shownSlots } from '../../src/app/augmentTree.js';
import { composeItemList } from '../../src/app/itemList.js';
import type { ItemText } from '../../src/texts/items.js';

// T877, the owner's three reports of 2026-12-29: basic Boots in the build, one item left after a quest merge, nothing for the freed places.
const HYDRAS = ['Profane Hydra', 'Ravenous Hydra', 'Titanic Hydra'], BOOTS = /Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity/;
const need = (card: string, items: string[]) => [{ card, items, all: true }];
const show = (champ: number, held: number[], owned: string[], needs: ReturnType<typeof need> | [] = []) => {
  const tree = AUGMENT_TREES[String(champ)], line = lineForOwned(tree, buildLine(tree, held)!, owned)!;
  return adaptItems(line.items, { damage: champ === 16 ? 'magic' : 'physical', frontline: false }, undefined, needs, { champion: champ, held }, ADAPT_FLEX.slots, owned);
};
const places = (b: ReturnType<typeof show>) => shownSlots(b, (x) => x);

describe.each(['main', 'alt'])('the shown build, %s tree', (mode) => {
  const run = (f: () => void) => () => { setAltTree(mode === 'alt'); try { f(); } finally { setAltTree(false); } };
  it('the basic pair he bought never takes the place of the finished boots', run(() => {
    for (const champ of [16, 92, 99, 222]) { const b = show(champ, [], ['Boots']); expect(b.items).not.toContain('Boots'); expect(b.items.some((x) => BOOTS.test(x))).toBe(true); expect(b.items).toEqual(show(champ, [], []).items); }
  }));
  it('Soraka who made Wooglet\'s Witchcap: it is hers, its parts are not asked again, and six places are named', run(() => {
    const b = show(16, [1067, 1156], ['Moonstone Renewer', "Wooglet's Witchcap"], need("Wooglet's Witchcap", ["Rabadon's Deathcap", "Zhonya's Hourglass"]));
    expect(b.items).toHaveLength(6); expect(new Set(b.items).size).toBe(6); expect(b.merged).toBeUndefined();
    expect(b.items).toContain("Wooglet's Witchcap"); expect(b.items).toContain('Moonstone Renewer');
    expect(b.items).not.toContain("Rabadon's Deathcap"); expect(b.items).not.toContain("Zhonya's Hourglass");
  }));
  it('Riven with Ultra Hydra: the two places the merge frees show the next items, before it and after it', run(() => {
    const before = show(92, [2141], [], need('Ultra Hydra', HYDRAS));
    expect(before.items).toHaveLength(8); expect(before.merged?.[0].freed).toHaveLength(2); expect(places(before).every((p) => p.name)).toBe(true);
    const after = show(92, [2141], ['Ultra Hydra'], need('Ultra Hydra', HYDRAS));
    expect(after.items).toHaveLength(6); expect(after.items).toContain('Ultra Hydra'); for (const h of HYDRAS) expect(after.items).not.toContain(h);
  }));
});

const BOTH = ['main', 'alt'] as const, on = (mode: string, f: () => void) => { setAltTree(mode === 'alt'); try { f(); } finally { setAltTree(false); } };
const WITCH = need("Wooglet's Witchcap", ["Rabadon's Deathcap", "Zhonya's Hourglass"]), IMMOLATE = need("Icathia's Fall", ['Sunfire Aegis', 'Hollow Radiance']);
describe('after the outside review (T880)', () => {
  it.each(BOTH)('a merged item whose card he did not add still leaves six places, %s tree', (mode) => on(mode, () => {
    for (const [champ, into] of [[92, 'Ultra Hydra'], [16, "Wooglet's Witchcap"], [54, 'Void Immolation'], [16, 'Ultra Hydra']] as const) {
      const b = show(champ, [], [into]); expect(b.items, champ + into).toHaveLength(6); expect(new Set(b.items).size).toBe(6); expect(b.items).toContain(into);
    }
    const two = show(16, [1156], ['Ultra Hydra'], WITCH); expect(two.items.length - two.merged![0].slots).toBe(6); expect(two.items).toContain('Ultra Hydra');
  }));
  it.each(BOTH)('a full bag keeps every item he bought, %s tree', (mode) => on(mode, () => {
    const bag = ["Wooglet's Witchcap", 'Moonstone Renewer', 'Redemption', 'Ardent Censer', 'Staff of Flowing Water', 'Ionian Boots of Lucidity'];
    expect([...show(16, [1156], bag, WITCH).items].sort()).toEqual([...bag].sort());
    const barefoot = [...bag.slice(0, 5), 'Dawncore'];
    expect([...show(16, [1156], barefoot, WITCH).items].sort()).toEqual([...barefoot].sort());
    const hydra = ['Ultra Hydra', "Death's Dance", "Sterak's Gage", 'Black Cleaver', "Serylda's Grudge", 'Mercury\'s Treads'];
    expect([...show(92, [2141], hydra, need('Ultra Hydra', HYDRAS)).items].sort()).toEqual([...hydra].sort());
  }));
  it('the items bought after a merge change no card number: they are never the first item bought', () => {
    const line = buildLine(AUGMENT_TREES['10'], [1361])!, b = show(10, [1361], [], IMMOLATE);
    expect(b.items.length).toBeGreaterThan(line.items.length); expect(b.items.slice(line.items.length)).toEqual(b.merged![0].freed);
    expect(beforeMerge(b)).toEqual(b.items.slice(0, line.items.length));
    on('alt', () => { const c = show(23, [1361], [], IMMOLATE); expect(c.merged![0].freed).toHaveLength(1); expect(beforeMerge(c)).toHaveLength(c.items.length - 1); expect(beforeMerge(c)).not.toContain(c.merged![0].freed[0]); });
  });
  it('an optional swap never asks for an item the build already shows', () => {
    for (const champ of Object.keys(AUGMENT_TREES).map(Number)) { const b = show(champ, [1156], [], WITCH); for (const s of b.swaps.filter((x) => x.opt)) { expect(b.items, champ + s.in).not.toContain(s.in); expect(b.items, champ + s.out).toContain(s.out); } }
  });
});
it('Whispering Circlet, which only turns into Diadem of Songs by itself, is a finished item of the list', () => {
  const text = (enName: string) => ({ name: enName, enName, html: '', iconPath: '', categories: [], classes: [] }) as unknown as ItemText;
  const list = composeItemList([
    { id: 3114, gold: 800, purchasable: true, from: [1004], into: [2526] }, { id: 2526, gold: 2250, purchasable: true, from: [3114], into: [2530] }, { id: 2530, gold: 2250, purchasable: false, from: [], into: [] },
  ], new Map([[3114, text('Forbidden Idol')], [2526, text('Whispering Circlet')], [2530, text('Diadem of Songs')]]));
  expect(list.find((i) => i.enName === 'Whispering Circlet')?.group).toBe('legendary');
  expect(list.find((i) => i.enName === 'Forbidden Idol')?.group).toBe('epic');
});
