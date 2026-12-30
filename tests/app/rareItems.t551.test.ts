import { describe, expect, it } from 'vitest';
import { ALT_CARDS, ALT_CARD_AT, ALT_ITEMS } from '../../src/ai/altTreeData.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
import { ITEM_WIN } from '../../src/ai/itemWinData.js';
import { RARE_ITEMS } from '../../src/ai/rareItemsData.js';
import { adaptItems, buildLine, neededItems, RARE_STEP } from '../../src/app/augmentTree.js';

const champ = (n: string) => CHAMPION_KITS.find((k) => k.name === n)!.id;
const card = (n: string) => Number(Object.keys(ALT_CARD_AT).filter((id) => ALT_CARDS[ALT_CARD_AT[id]].n === n).sort((a, b) => Number(b) - Number(a))[0]);
const items = (n: string, held: number[] = []) => {
  const id = champ(n), k = CHAMPION_KITS.find((x) => x.id === id)!;
  return adaptItems(buildLine(AUGMENT_TREES[String(id)], held)!.items, { damage: k.damage, frontline: k.traits.includes('frontline') }, undefined, neededItems(held.map((i) => ({ ids: [i], name: ALT_CARDS[ALT_CARD_AT[String(i)]].n }))), { champion: id, held }, 0, []).items;
};
const has = (b: string[], tag: string) => b.slice(1).some((x) => ALT_ITEMS[x]?.includes(tag));

describe('T551: rare items whose win lead held on separate game sets may come in', () => {
  it('the list holds only items outside the players\' list', () => {
    for (const [id, list] of Object.entries(RARE_ITEMS)) for (const it of list) { expect(ITEM_WIN[id].in).not.toContain(it); expect(ITEM_WIN[id].b[it] ?? 0).toBeGreaterThanOrEqual(0); }
  });
  it('tank Malphite takes Frozen Heart and keeps a magic-resist item (T663: under the RD table its two win swaps go to Frozen Heart and Sunfire Aegis; Iceborn Gauntlet keeps its carried row, 2.1, and comes third — told the owner 12-27)', () => {
    expect(RARE_ITEMS[String(champ('Malphite'))]).toContain('Iceborn Gauntlet');
    for (const held of [[], [card('Armored Impact')], [card('Fortified')], [card('Tank Engine')], [card('Steel Your Heart')]]) {
      const b = items('Malphite', held);
      if (held[0] !== card('Steel Your Heart')) expect(b).toContain('Frozen Heart'); // T939: there the card's own Overlord's Bloodmail and the kept magic-resist item take the two places
      expect(has(b, 'armor')).toBe(true);
      expect(b.length).toBe(6); expect(new Set(b).size).toBe(6);
    }
    expect(items('Malphite', [card('Steel Your Heart')])).toContain('Heartsteel');
  });
  // T939: the win swaps took his only magic-resist item in 3 of these 5 builds; tankGuard939 keeps one
  it('tank Malphite keeps a magic-resist item in every build (T939: the guard; without it 3 of 5 had none)', () => {
    for (const held of [[], [card('Tank Engine')], [card('Steel Your Heart')]]) expect(has(items('Malphite', held), 'mr')).toBe(true);
  });
  it('Volibear takes Riftmaker', () => {
    expect(items('Volibear')).toContain('Riftmaker');
    expect(items('Volibear', [card('Goliath')])).toContain('Riftmaker');
  });
  it('T552: attack-damage ability users take Endless Hunger, Lucian also Axiom Arc, with whole builds', () => {
    for (const n of ['Zed', 'Gangplank', 'Naafiri', 'Corki']) { const b = items(n); expect(b).toContain('Endless Hunger'); expect(b.length).toBe(6); expect(new Set(b).size).toBe(6); }
    expect(items('Lucian')).toContain('Axiom Arc');
    RARE_STEP.on = false; const off = items('Zed'); RARE_STEP.on = true;
    expect(off).not.toContain('Endless Hunger');
  });
  it('switched off, and on champions with no rare item, builds are the old ones', () => {
    RARE_STEP.on = false; const off = items('Malphite'), lux0 = items('Lux'); RARE_STEP.on = true;
    // T663: the RD item table (T632 role groups) lists Frozen Heart among Malphite's players' items, so it comes by the normal route; Iceborn Gauntlet stays the rare one (its row carried on the owner's word)
    expect(off).not.toContain('Iceborn Gauntlet');
    expect(items('Lux')).toEqual(lux0);
  });
});
