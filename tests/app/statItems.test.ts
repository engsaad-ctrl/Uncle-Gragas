import { describe, expect, it } from 'vitest';
import { canon, clash, statItems } from '../../src/app/statItems.js';
import { adaptItems } from '../../src/app/augmentTree.js';
import { CARD_CRIT, CARD_CRIT_FROM, CARD_STAT, ITEM_TAGS } from '../../src/ai/cardStatData.js';

// T427 (owner 2026-12-07 «اعتمد»): items follow the stat a held card grows with. His Miss Fortune game: Don't Blink (1% damage per 10 move
// speed over the target) and Giant Slayer (move speed x1.2); he built Youmuu's Ghostblade, the app's line had no move speed item.
const MF = ["Berserker's Greaves", 'Infinity Edge', 'The Collector', "Serylda's Grudge", 'Bloodthirster', "Death's Dance"];
const DONT_BLINK = 1026, GIANT_SLAYER = 1195, BOOM = 3078, SOUL_SIPHON = 1077;

describe('card stat items (T427)', () => {
  it('Don\'t Blink pulls move speed: a move speed item of the same kind replaces the weakest item after the first', () => {
    expect(CARD_STAT[String(DONT_BLINK)]).toEqual([['ms', expect.any(Number)]]);
    const r = statItems(MF, [BOOM, SOUL_SIPHON, DONT_BLINK, GIANT_SLAYER]);
    expect(r.items).toEqual(["Berserker's Greaves", 'Infinity Edge', 'The Collector', "Youmuu's Ghostblade", 'Bloodthirster', "Death's Dance"]);
    expect(r.swaps).toEqual([{ out: "Serylda's Grudge", in: "Youmuu's Ghostblade", why: 'بطاقتك تكبر مع السرعة:', stat: 'ms' }]);
  });
  it('the first item and attack-speed boots stay (boots keep their kind)', () => {
    const r = statItems(MF, [DONT_BLINK]);
    expect(r.items[0]).toBe("Berserker's Greaves");
    expect(r.items[1]).toBe('Infinity Edge');
  });
  it('no card with a stat, or a stat the line already gives: no change', () => {
    expect(statItems(MF, [BOOM]).items).toEqual(MF);
    expect(statItems(MF, []).items).toEqual(MF);
    expect(statItems(MF, [SOUL_SIPHON]).swaps).toEqual([]); // crit: Infinity Edge and The Collector already give it
  });
  it('a locked item (a card\'s own item, an enemy counter) is never replaced', () => {
    const r = statItems(MF, [DONT_BLINK], new Set(["Serylda's Grudge"]));
    expect(r.items).toContain("Serylda's Grudge");
    expect(r.swaps.every((s) => s.out !== "Serylda's Grudge")).toBe(true);
  });
  it('a card never turns the damage kind: an AP pull on a line with no AP brings no AP item', () => {
    const apPull = Object.entries(CARD_STAT).find(([, row]) => row.some(([s]) => s === 'ap') && !row.some(([s]) => s !== 'ap'));
    expect(apPull).toBeDefined();
    const r = statItems(MF, [Number(apPull![0])]);
    expect(r.items).toEqual(MF);
  });
  it('Codex review 1: a card that removes its source stat pulls it far less, or not at all', () => {
    const w = (id: number, s: string) => CARD_STAT[String(id)]?.find(([k]) => k === s)?.[1] ?? 0;
    expect(w(1205, 'ad')).toBeCloseTo(0.193, 2); // ADAPt: bonus AD becomes AP (x1.15), AD itself goes
    expect(w(1206, 'ap')).toBeCloseTo(0.11, 2); // escAPADe
    expect(CARD_STAT['2018']).toBeUndefined(); // Purist - Caster: attack speed becomes haste and is lost: no pull
  });
  it('Codex review 1: the first non-boot item, and an item that is the line\'s only source of a stat, stay', () => {
    const bootsFirst = statItems(MF, [DONT_BLINK]);
    expect(bootsFirst.items[1]).toBe('Infinity Edge');
    // Serylda's Grudge stays when it is the only lethality source (The Collector removed from the line)
    const noCollector = ["Berserker's Greaves", 'Infinity Edge', "Serylda's Grudge", 'Bloodthirster', "Death's Dance", 'Mercurial Scimitar'];
    // ... or leaves only for an item that also gives lethality
    for (const s of statItems(noCollector, [DONT_BLINK]).swaps) if (s.out === "Serylda's Grudge") expect(ITEM_TAGS[s.in]?.lethality ?? 0).toBeGreaterThan(0);
  });
  it('the same card held under two ids counts once', () => {
    const once = statItems(MF, [DONT_BLINK]), twice = statItems(MF, [DONT_BLINK, DONT_BLINK]);
    expect(twice).toEqual(once);
  });
  it('Codex review 2: an upgraded form is the item bought (one unique group)', () => {
    expect(canon('Muramana')).toBe('Manamune');
    expect(clash('Muramana', 'Manamune')).toBe(true);
    expect(clash("Seraph's Embrace", 'Manamune')).toBe(true); // the Tear group
    expect(clash('Fimbulwinter', "Archangel's Staff")).toBe(true);
    expect(clash('Muramana', 'Infinity Edge')).toBe(false);
  });
  it('Codex review 2: conditions halve the pull (Don\'t Blink needs a speed edge on the target)', () => {
    expect(CARD_STAT[String(DONT_BLINK)]![0]![1]).toBeCloseTo(0.4167, 3);
  });
  it('Codex review 2: crit a held card gives counts toward the 100% cap', () => {
    expect(CARD_CRIT['1048']).toBe(25); // Jeweled Gauntlet
    expect(CARD_CRIT_FROM['1048']?.[0]?.[0]).toBe('ap'); // Codex review 3: its AP into crit counts toward the cap, and pulls AP only under 100%
  });
});

describe('adaptItems with the stat pass (T427, Codex review 2)', () => {
  const me = { damage: 'physical', frontline: false };
  it('an enemy counter already in the line stays', () => {
    // 3+ tanks: Lord Dominik's Regards is the counter for a crit physical line; Don't Blink must not take it out
    const line = ["Berserker's Greaves", 'Bloodthirster', "Lord Dominik's Regards", "Death's Dance", 'The Collector', "Sterak's Gage"];
    expect(adaptItems(line, me, undefined, [], { held: [DONT_BLINK] }).items).not.toContain("Lord Dominik's Regards"); // no enemy: it may go
    const r = adaptItems(line, me, { tanks: 3, cc: 0 }, [], { held: [DONT_BLINK] });
    expect(r.items).toContain("Lord Dominik's Regards");
  });
  it('Codex review 3: in the stat pass a quest lifts the limit only between its own items', () => {
    const q = new Set(['Profane Hydra', 'Ravenous Hydra', 'Titanic Hydra']);
    expect(clash('Profane Hydra', 'Titanic Hydra', q)).toBe(false);
    expect(clash('Stridebreaker', 'Titanic Hydra', q)).toBe(true);
  });
  it('Codex review 5: the stat pass runs after the cleanup and changes nothing without a stat card (the cleanup is as shipped)', () => {
    const line = ["Berserker's Greaves", 'Bloodthirster', "Seraph's Embrace", 'Infinity Edge', "Death's Dance", 'Maw of Malmortius'];
    const foes = { tanks: 0, cc: 0, magic: 3 };
    expect(adaptItems(line, me, foes, [], { held: [] }).items).toEqual(adaptItems(line, me, foes, []).items);
  });
  it('Codex review 6: no swap for crit the build cannot use; a two-boots line keeps its boots', () => {
    const r = statItems(['Profane Hydra', 'Voltaic Cyclosword', "Zhonya's Hourglass", 'Blackfire Torch', 'Void Staff'], [1048, 2009, 1328]);
    expect(r.swaps.some((s) => s.stat === 'crit')).toBe(false);
    const b = statItems(['Boots', 'Boots of Swiftness', 'Bloodthirster', 'Infinity Edge'], [1026, 1195, 1225]);
    expect(b.items.slice(0, 2)).toEqual(['Boots', 'Boots of Swiftness']);
  });
  it('the stat pass brings in no item that clashes with the line, under any name', () => {
    const line = ["Berserker's Greaves", 'Infinity Edge', 'Muramana', 'Bloodthirster', "Death's Dance", 'The Collector'];
    const r = statItems(line, [DONT_BLINK]);
    for (const s of r.swaps) for (const x of r.items) if (x !== s.in) expect(clash(s.in, x)).toBe(false);
    expect(canon('Seraph\'s Embrace')).toBe("Archangel's Staff");
  });
});
