import { describe, expect, it } from 'vitest';
import { adaptItems, neededItems } from '../../src/app/augmentTree.js';
import { CARD_ITEM_PAIRS } from '../../src/ai/cardItemPairsData.js';

// T312: a held card pulls the item measured stronger with it (CARD_ITEM_PAIRS), softly: after the cards' own items, kind-matched.
const CIRCLE = 1015, EUREKA = 1030, ETHEREAL = 1029, WOOGLET = 1156;
const ad = ['Infinity Edge', "Berserker's Greaves", 'The Collector', 'Bloodthirster', 'Black Cleaver', "Death's Dance"];
const apLine = ["Luden's Echo", "Sorcerer's Shoes", 'Shadowflame', "Zhonya's Hourglass", "Banshee's Veil", 'Void Staff'];

describe('items a held card is measured stronger with (T312)', () => {
  it('the data has the measured pairs, best first', () => {
    expect(CARD_ITEM_PAIRS[CIRCLE]).toEqual(["Heartsteel", "Warmog's Armor", 'Spirit Visage']);
    expect(CARD_ITEM_PAIRS[EUREKA]).toContain("Rabadon's Deathcap");
  });

  it('a card with no item of its own asks softly; a quest card keeps its hard need', () => {
    expect(neededItems([{ ids: [EUREKA], name: 'Eureka' }])).toEqual([{ card: 'Eureka', items: CARD_ITEM_PAIRS[EUREKA], soft: true }]);
    expect(neededItems([{ ids: [WOOGLET], name: "Wooglet's Witchcap" }])[0].soft).toBeUndefined();
  });

  it('puts the paired item in a build of its damage kind, not in the first slot', () => {
    const r = adaptItems(apLine, { damage: 'magic', frontline: false }, undefined, neededItems([{ ids: [EUREKA], name: 'Eureka' }]));
    expect(r.items).toContain("Rabadon's Deathcap");
    expect(r.items[0]).toBe(apLine[0]);
    expect(r.swaps.at(-1)?.why).toMatch(/Eureka/);
  });

  it('never puts a magic item into a physical build, picks the physical pair instead, and changes nothing when a pair is already there', () => {
    const r = adaptItems(ad, { damage: 'physical', frontline: false }, undefined, neededItems([{ ids: [EUREKA], name: 'Eureka' }]));
    expect(r.items).toEqual(ad);
    const e = adaptItems(ad, { damage: 'physical', frontline: false }, undefined, neededItems([{ ids: [ETHEREAL], name: 'Ethereal Weapon' }]));
    expect(e.swaps).toHaveLength(1);
    expect(e.swaps[0].in).toBe('Kraken Slayer'); // Dusk and Dawn is magic, the build is physical
    const has = [...apLine.slice(0, 5), "Rabadon's Deathcap"];
    expect(adaptItems(has, { damage: 'magic', frontline: false }, undefined, neededItems([{ ids: [EUREKA], name: 'Eureka' }])).swaps).toEqual([]);
  });

  it('a tie in the build is broken by the declared damage', () => {
    const tie = ['Sunfire Aegis', "Plated Steelcaps", 'Thornmail', 'Randuin\'s Omen', 'Force of Nature', 'Kaenic Rookern'];
    const phys = adaptItems(tie, { damage: 'physical', frontline: true }, undefined, neededItems([{ ids: [EUREKA], name: 'Eureka' }]));
    expect(phys.items).not.toContain("Rabadon's Deathcap");
    const mag = adaptItems(tie, { damage: 'magic', frontline: true }, undefined, neededItems([{ ids: [EUREKA], name: 'Eureka' }]));
    expect(mag.items).toContain("Rabadon's Deathcap");
  });

  it("a card's own item, an enemy counter and a pair another card already found are all kept", () => {
    const need = [...neededItems([{ ids: [WOOGLET], name: "Wooglet's Witchcap" }]), ...neededItems([{ ids: [CIRCLE], name: 'Circle of Death' }])];
    const r = adaptItems(apLine, { damage: 'magic', frontline: false }, { tanks: 3, cc: 0 }, need);
    expect(r.items).toEqual(expect.arrayContaining(["Zhonya's Hourglass", "Rabadon's Deathcap", 'Void Staff']));
    const found = [...apLine.slice(0, 5), 'Heartsteel'];
    const two = adaptItems(found, { damage: 'magic', frontline: false }, undefined, [...neededItems([{ ids: [CIRCLE], name: 'Circle of Death' }]), ...neededItems([{ ids: [EUREKA], name: 'Eureka' }])]);
    expect(two.items).toEqual(expect.arrayContaining(['Heartsteel', "Rabadon's Deathcap"]));
  });
});
