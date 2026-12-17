import { describe, expect, it } from 'vitest';
import { buyOrder, MANA_MAGES, STACKING } from '../../src/app/buyOrder.js';
import { AUGMENT_TREES, ITEM_KIND } from '../../src/ai/augmentTreesData.js';
import { ITEM_BASE, ITEM_TAGS } from '../../src/ai/cardStatData.js';

const mana = (n: string) => ((ITEM_TAGS[n] ?? ITEM_TAGS[ITEM_BASE[n] ?? n])?.mana ?? 0) > 0;
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const bootPlaces = (l: readonly string[]) => l.map((n, i) => (BOOTS.test(n) ? `${i}:${n}` : '')).filter(Boolean).join();
const apLean = (core: string[]) => { const k = core.map((n) => ITEM_KIND[n]); return k.filter((x) => x === 'ap' || x === 'both').length > k.filter((x) => x === 'ad' || x === 'both').length; };

describe('the owner\'s buy order on the shown items (T429, 2026-12-07)', () => {
  it('Heartsteel goes to the first item place; boots stay (the second place: T534)', () => {
    expect(buyOrder(['Plated Steelcaps', 'Spirit Visage', 'Trinity Force', 'Heartsteel', 'Thornmail'], 75).slice(0, 2))
      .toEqual(['Plated Steelcaps', 'Heartsteel']);
  });
  it('boots keep their place wherever they sit (Codex review 2)', () => {
    expect(buyOrder(['Spirit Visage', 'Plated Steelcaps', 'Heartsteel'], 75)).toEqual(['Heartsteel', 'Plated Steelcaps', 'Spirit Visage']);
  });
  it('Heartsteel leads over another stacking item; else the first stacking item leads', () => {
    expect(buyOrder(["Mercury's Treads", 'Spirit Visage', 'Rod of Ages', 'Heartsteel'], 50).slice(0, 2)).toEqual(["Mercury's Treads", 'Heartsteel']);
    expect(buyOrder(["Sorcerer's Shoes", 'Blackfire Torch', "Liandry's Torment", 'Rod of Ages'], 136).slice(0, 2)).toEqual(["Sorcerer's Shoes", 'Rod of Ages']);
  });
  it('a mana mage on an AP line starts with its first mana item', () => {
    expect(MANA_MAGES.has(1)).toBe(true);
    expect(buyOrder(["Sorcerer's Shoes", "Rabadon's Deathcap", "Zhonya's Hourglass", 'Malignance', 'Shadowflame'], 1).slice(0, 2))
      .toEqual(["Sorcerer's Shoes", 'Malignance']);
  });
  it('no change for a champion who is not a mana mage, or a line that already starts right', () => {
    const l = ["Sorcerer's Shoes", "Rabadon's Deathcap", "Zhonya's Hourglass", 'Malignance', 'Shadowflame'];
    expect(buyOrder(l, 8)).toEqual(l); // Vladimir: mage without mana
    expect(buyOrder(l, 2)).toEqual(l); // Olaf: not a mage
    expect(buyOrder(l)).toEqual(l);
    const right = ["Sorcerer's Shoes", "Luden's Echo", "Rabadon's Deathcap"];
    expect(buyOrder(right, 1)).toEqual(right);
  });
  it('every published line keeps its items and boot places, and afterwards follows both rules', () => {
    let moved = 0;
    for (const [id, t] of Object.entries(AUGMENT_TREES)) for (const [name, , items] of t.lines ?? []) {
      const out = buyOrder(items, Number(id)), core = out.filter((n) => !BOOTS.test(n));
      expect([...out].sort()).toEqual([...items].sort());
      expect(bootPlaces(out)).toBe(bootPlaces(items));
      if (out.join() !== items.join()) moved++;
      // expected from the INPUT line (Codex review 3): its stacking item highest in STACKING's priority
      const top = STACKING.find((s) => items.includes(s));
      if (top) { expect(core[0], `${id} ${name}`).toBe(top); continue; }
      if (MANA_MAGES.has(Number(id)) && apLean(core) && core.some(mana)) expect(mana(core[0]), `${id} ${name}`).toBe(true);
    }
    expect(moved).toBeGreaterThan(60);
  });
  it('Karma\'s support line starts with its mana item (the owner names Karma among the mages)', () => {
    const line = AUGMENT_TREES['43']?.lines.find(([, , items]) => items.includes('Diadem of Songs') && items.includes('Moonstone Renewer'));
    expect(line).toBeDefined();
    const core = buyOrder(line![2], 43).filter((n) => !BOOTS.test(n)); expect(mana(core[0])).toBe(true);
  });
  it('a timer item completes before a Tear item; a Tear item counts under its finished name (Codex review 3)', () => {
    expect(buyOrder(["Sorcerer's Shoes", "Liandry's Torment", "Archangel's Staff", 'Rod of Ages'], 34).slice(0, 2)).toEqual(["Sorcerer's Shoes", 'Rod of Ages']);
    expect(buyOrder(['Ionian Boots of Lucidity', 'Moonstone Renewer', 'Diadem of Songs'], 37)).toEqual(['Ionian Boots of Lucidity', 'Diadem of Songs', 'Moonstone Renewer']);
  });
});

describe('Weapon of Destiny first item (T436, 2026-12-09)', () => {
  const line = ["Berserker's Greaves", 'Infinity Edge', 'The Collector', 'Blade of The Ruined King', "Lord Dominik's Regards"];
  it('as the first card, the best-measured item goes first; boots and the item set stay', () => {
    expect(buyOrder(line, 11, [3081]).slice(0, 2)).toEqual(["Berserker's Greaves", "Lord Dominik's Regards"]);
    expect([...buyOrder(line, 11, [3081])].sort()).toEqual([...line].sort());
    expect(buyOrder(['Infinity Edge', 'Blade of The Ruined King'], 11, [3081, 9999])).toEqual(['Blade of The Ruined King', 'Infinity Edge']);
  });
  it('taken later, without it, or with a stacking item, the old order stands', () => {
    expect(buyOrder(line, 11, [9999, 3081])).toEqual(buyOrder(line, 11));
    expect(buyOrder(['Infinity Edge', "Lord Dominik's Regards", 'Heartsteel'], 11, [3081])).toEqual(['Heartsteel', 'Infinity Edge', "Lord Dominik's Regards"]);
  });
});
// champion 0 has no first-item counts (T533), so only the Weapon of Destiny rule is at work here
describe('Weapon of Destiny as the 2nd or 3rd card (T436, 2026-12-09)', () => {
  const line = ["Berserker's Greaves", 'Kraken Slayer', 'The Collector', 'Infinity Edge', "Runaan's Hurricane"];
  it('the first item stays; Runaan\'s Hurricane, else Infinity Edge, takes the 2nd place', () => {
    expect(buyOrder(line, 0, [9999, 3081])).toEqual(["Berserker's Greaves", 'Kraken Slayer', "Runaan's Hurricane", 'The Collector', 'Infinity Edge']);
    expect(buyOrder(line.slice(0, 4), 0, [9998, 9999, 3081])).toEqual(["Berserker's Greaves", 'Kraken Slayer', 'Infinity Edge', 'The Collector']);
  });
  it('as the first card, or not held, this rule does nothing; an item already 2nd stays', () => {
    expect(buyOrder(line, 0, [9999])).toEqual(line);
    expect(buyOrder(['Kraken Slayer', "Runaan's Hurricane", 'Infinity Edge'], 0, [9999, 3081])).toEqual(['Kraken Slayer', "Runaan's Hurricane", 'Infinity Edge']);
  });
});
describe('Weapon of Destiny late with a legendary already bought (T441, Codex A4)', () => {
  it('the bought legendary keeps the 1st place; the DESTINY_SECOND item goes after it', () => {
    const senna = ["Berserker's Greaves", 'Infinity Edge', 'Rapid Firecannon', 'The Collector', 'Statikk Shiv', 'Blade of The Ruined King'];
    expect(buyOrder(senna, 0, [9999, 3081], 'Statikk Shiv')).toEqual(["Berserker's Greaves", 'Statikk Shiv', 'Infinity Edge', 'Rapid Firecannon', 'The Collector', 'Blade of The Ruined King']);
    expect(buyOrder(senna, 0, [9999, 3081], 'Kraken Slayer')).toEqual(buyOrder(senna, 0, [9999, 3081]));
    expect(buyOrder(senna, 0, [9999], 'Statikk Shiv')).toEqual(senna);
  });
});
describe('T533: the item his players start with', () => {
  it('leads when it is clearly more common than ours; the items stay the same', () => {
    expect(buyOrder(["Sorcerer's Shoes", 'Shadowflame', 'Lich Bane', 'Void Staff'], 805)).toEqual(["Sorcerer's Shoes", 'Lich Bane', 'Shadowflame', 'Void Staff']);
  });
  it('a stacking item keeps the first place', () => {
    expect(buyOrder(['The Collector', 'Infinity Edge', 'Hubris'], 202)[0]).toBe('Hubris');
    expect(buyOrder(['Moonstone Renewer', 'Whispering Circlet'], 16)[0]).toBe('Whispering Circlet');
  });
  it('a mage still starts with mana', () => {
    expect(buyOrder(['Shadowflame', 'Blackfire Torch', "Luden's Echo"], 161)[0]).toBe("Luden's Echo");
  });
  it('Weapon of Destiny as the first card keeps its own first item', () => {
    expect(buyOrder(['Infinity Edge', 'The Collector', "Lord Dominik's Regards"], 21, [3081])[0]).toBe("Lord Dominik's Regards");
  });
});
describe('T534: the second item is the one his players have next to the first', () => {
  it('Jinx after Yun Tal Wildarrows; boots and the item set stay', () => {
    expect(buyOrder(["Berserker's Greaves", 'Yun Tal Wildarrows', 'Infinity Edge', "Lord Dominik's Regards", "Runaan's Hurricane"], 222))
      .toEqual(["Berserker's Greaves", 'Yun Tal Wildarrows', "Runaan's Hurricane", 'Infinity Edge', "Lord Dominik's Regards"]);
  });
  it('Weapon of Destiny as the 2nd card still sets the second place', () => {
    expect(buyOrder(['Hubris', 'The Collector', 'Infinity Edge'], 202, [9999, 3081])).toEqual(['Hubris', 'Infinity Edge', 'The Collector']);
  });
});
describe('T535: the third item, and the items he already bought', () => {
  it('Ezreal after Manamune and Trinity Force', () => {
    expect(buyOrder(['Manamune', 'Trinity Force', "Serylda's Grudge", 'Spear of Shojin', 'Endless Hunger'], 81).slice(0, 3)).toEqual(['Manamune', 'Trinity Force', 'Spear of Shojin']);
  });
  it('what he bought leads; a stacking item he has not bought is next', () => {
    const out = buyOrder(['Manamune', 'Trinity Force', "Serylda's Grudge", 'Spear of Shojin', 'Endless Hunger'], 81, [], undefined, ['Trinity Force', 'Spear of Shojin']);
    expect(out.slice(0, 2).sort()).toEqual(['Spear of Shojin', 'Trinity Force']);
    expect(out[2]).toBe('Manamune');
  });
  it('the second place is chosen next to the item he really bought first', () => {
    const line = ['Yun Tal Wildarrows', 'Infinity Edge', "Lord Dominik's Regards", "Runaan's Hurricane"];
    expect(buyOrder(line, 222, [], undefined, ['Yun Tal Wildarrows']).slice(0, 2)).toEqual(['Yun Tal Wildarrows', "Runaan's Hurricane"]);
  });
});
