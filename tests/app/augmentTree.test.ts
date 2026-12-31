import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adaptItems, neededItems, buildLine, enemyCounts, ENEMY_STEP, STAT_STEP, CRIT_CAP_STEP, critHeld, abilityFits, abilityShift, ABILITY_STEP, fitOffer, fitPercent, AUG_WEIGHTS, augmentPart, fitRaw, heldLine, altLine, buildKind, cardKind, KIND_STEP, KIND_CAP, DESTINY_STEP, WEAPON_OF_DESTINY, NO_MANA_STEP, NO_CRIT_STEP, NO_COND_STEP, treeFor, LINE_STEP, OFF_LINE, strongLine, strongestLine, popularLine, strongEdge, lineStrengthScores, lineTitle, MIN_STRONG_EDGE, type CompactTree, START_ROUTE } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { AUG_LINKS, CARD_STRENGTH } from '../../src/ai/augmentWeightData.js';
import { SITE_CARD } from '../../src/ai/siteCardData.js';
import { SITE_WEIGHTS, STATS_CAP, statsPoints, isSiteWhy, sitePoints, lineRoute, strongTag, DIRECTION, strongShown, ltRows, hiddenIndex, dirCards, LINE_LOGIC } from '../../src/app/augmentTree.js';
import { DIRECTION_TWIN } from '../../src/ai/augmentTreesData.js';
import { LINE_STRENGTH } from '../../src/ai/lineStrengthData.js';
import { ITEM_ROUTE, STRONG_CARD, STRONG_MAIN } from '../../src/ai/strongCardData.js';

const tree: CompactTree = {
  lines: [['Burn', 'burns tick', ['Liandry']], ['Crit', 'abilities crit', ['IE']]],
  a: { 1: [50, 'a', [0]], 2: [50, 'b', [0]], 3: [50, 'c', [1]], 4: [50, 'd', [0]], 5: [60, 'e', []] },
  after: [[5, 3, 20, 'combo']],
};

// The champion-free augment part (AUG_WEIGHTS) is off here so each step below is measured alone; its own tests set the weights.
const SHIPPED = { ...AUG_WEIGHTS };
beforeEach(() => { Object.assign(AUG_WEIGHTS, { strength: 0, link: 0 }); });
afterAll(() => { Object.assign(AUG_WEIGHTS, SHIPPED); });

describe('augment tree fit', () => {
  it('equal cards share the offer equally before any pick', () => {
    const r = fitOffer(tree, [2, 3]);
    expect(r[0].fit).toBe(r[1].fit);
    expect(r[0].pct + r[1].pct).toBe(100);
  });
  it('a held card raises the other cards of its line', () => {
    const r = fitOffer(tree, [2, 3], [1]);
    expect(r[0].id).toBe(2);
    expect(r[0].fit).toBe(50 + LINE_STEP);
    expect(r[0].lines).toEqual(['Burn']);
  });
  it('a committed line lowers a card from another line', () => {
    expect(fitOffer(tree, [3], [1, 4])[0].fit).toBe(50 - OFF_LINE);
  });
  it('an after rule applies only when its card is held, and says why', () => {
    expect(fitOffer(tree, [3])[0].fit).toBe(50);
    const r = fitOffer(tree, [3], [5]);
    expect(r[0].fit).toBe(50 + 1.25 * 20); // AFTER_WEIGHT 1.25 (T269)
    expect(r[0].because).toEqual(['combo']);
  });
  it('an unknown card reads 50 and the shares still add up', () => {
    const r = fitOffer(tree, [999, 5]);
    expect(r.find((x) => x.id === 999)?.base).toBe(50);
    const total = r.reduce((s, x) => s + x.pct, 0);
    expect(total).toBeGreaterThanOrEqual(99);
    expect(total).toBeLessThanOrEqual(101);
  });
  it('a card in no line is exempt from the off-line drop', () => {
    expect(fitOffer(tree, [5], [1, 4])[0].fit).toBe(60);
  });
  it('line following stops at three held cards', () => {
    const big: CompactTree = { ...tree, a: { ...tree.a, 6: [50, 'f', [0]], 7: [50, 'g', [0]] } };
    expect(fitOffer(big, [2], [1, 4, 6, 7])[0].fit).toBe(50 + 3 * LINE_STEP);
  });
  it('an empty offer and held cards outside the tree change nothing', () => {
    expect(fitOffer(tree, [])).toEqual([]);
    expect(fitOffer(tree, [2, 3], [999])[0].fit).toBe(50);
    expect(heldLine(tree, [999])).toBeUndefined();
  });
  it('heldLine names the line most held cards point to', () => {
    expect(heldLine(tree, [])).toBeUndefined();
    expect(heldLine(tree, [1, 4, 3])?.name).toBe('Burn');
  });
});

describe('sites layer (T396)', () => {
  const champ = Object.keys(SITE_CARD).find((c) => AUGMENT_TREES[c] && Object.keys(SITE_CARD[c]).length)!;
  const real = AUGMENT_TREES[champ], [cardId, pts] = Object.entries(SITE_CARD[champ]).sort((x, y) => y[1] - x[1])[0];
  const fitAt = (w: number, id: number) => { const keep = SITE_WEIGHTS.card; SITE_WEIGHTS.card = w; try { return fitOffer(real, [id], [])[0]; } finally { SITE_WEIGHTS.card = keep; } };
  it('reads the champion row of a bundled tree, and nothing for a tree the bundle does not hold', () => {
    expect(sitePoints(real, Number(cardId))).toBe(pts);
    expect(sitePoints(tree, Number(cardId))).toBe(0);
    expect(sitePoints(real, -1)).toBe(0);
  });
  it('moves the fit by the site points times the weight, and says why for a clear edge', () => {
    // T399, T998: the move is weight x points, on the gradual way to STATS_CAP (card strength is 0 in this file)
    expect(fitAt(30, Number(cardId)).fit - fitAt(0, Number(cardId)).fit).toBeCloseTo(statsPoints(30 * pts), 6);
    expect(pts >= 1.5 ? fitAt(30, Number(cardId)).because.some((b) => b.includes('مواقع')) : true).toBe(true);
    expect(fitAt(0, Number(cardId)).because.some((b) => b.includes('مواقع'))).toBe(false);
  });
  it('ships at weight 30', () => { expect(SITE_WEIGHTS.card).toBe(30); });
  it('the sites reason comes last, so it never hides another reason', () => {
    for (const [c, t] of Object.entries(AUGMENT_TREES).slice(0, 40)) for (const f of fitOffer(t, Object.keys(t.a).map(Number).slice(0, 12), Object.keys(t.a).map(Number).slice(12, 14))) {
      const i = f.because.findIndex(isSiteWhy); if (i >= 0) expect(i, c).toBe(f.because.length - 1);
    }
  });
});

describe('champion-free augment part', () => {
  const linked = Object.entries(AUG_LINKS).find(([, l]) => l.length)!, id = Number(linked[0]), [[partner], pts] = linked[1][0];
  const fitWith = (w: { strength: number; link: number }, held: number[]) => { const keep = { ...AUG_WEIGHTS }; Object.assign(AUG_WEIGHTS, w); try { return fitOffer(tree, [id], held)[0]; } finally { Object.assign(AUG_WEIGHTS, keep); } };
  it('adds nothing with zero weights', () => {
    expect(fitWith({ strength: 0, link: 0 }, [partner]).fit).toBe(fitOffer(tree, [id], [partner])[0].fit);
  });
  it('a held partner raises the card by its link points times the weight, on any champion, and says why', () => {
    const off = fitWith({ strength: 0, link: 0 }, [partner]), on = fitWith({ strength: 0, link: 2 }, [partner]);
    expect(on.fit - off.fit).toBeCloseTo(2 * pts, 6);
    expect(on.because.some((b) => b.startsWith('يتركب مع '))).toBe(true);
    expect(fitWith({ strength: 0, link: 2 }, []).fit).toBe(fitWith({ strength: 0, link: 0 }, []).fit);
  });
  it('the card strength moves the fit by its points times the weight', () => {
    expect(fitWith({ strength: 1, link: 0 }, []).fit - fitWith({ strength: 0, link: 0 }, []).fit).toBeCloseTo(statsPoints(CARD_STRENGTH[String(id)] ?? 0), 6);
    expect(augmentPart(id, [partner]).linked).toEqual([partner]);
  });
  it('a partner held as two twin ids counts once, and an unrelated held card adds nothing', () => {
    const [twinId, [[a, b], v]] = Object.entries(AUG_LINKS).flatMap(([k, l]) => l.filter(([ids]) => ids.length > 1).map((e) => [k, e] as const))[0]!;
    Object.assign(AUG_WEIGHTS, { strength: 0, link: 1 });
    expect(augmentPart(Number(twinId), [a, b]).link).toBeCloseTo(v, 6);
    expect(augmentPart(Number(twinId), [-1]).link).toBe(0);
  });
  it('with the shipped weights: strong and weak cards say so in plain terms, and the offer shares stay sane', () => {
    Object.assign(AUG_WEIGHTS, SHIPPED);
    const byS = Object.entries(CARD_STRENGTH).sort((x, y) => y[1] - x[1]), strong = Number(byS[0][0]), weak = Number(byS[byS.length - 1][0]);
    expect(SHIPPED.strength * CARD_STRENGTH[String(strong)]).toBeGreaterThanOrEqual(4);
    expect(SHIPPED.strength * CARD_STRENGTH[String(weak)]).toBeLessThanOrEqual(-4);
    const rows = fitOffer(tree, [strong, weak, id], []);
    expect(rows.find((r) => r.id === strong)!.because).toContain('قوي عمومًا.');
    expect(rows.find((r) => r.id === weak)!.because).toContain('ضعيف عمومًا.');
    expect(rows[0].id).not.toBe(weak);
    for (const r of rows) expect(Number.isFinite(r.pct)).toBe(true);
    expect(Math.abs(rows.reduce((s, r) => s + r.pct, 0) - 100)).toBeLessThanOrEqual(2);
  });
});

describe('bundled trees', () => {
  it('every tree is well formed', () => {
    const ids = Object.keys(AUGMENT_TREES);
    expect(ids.length).toBeGreaterThan(100);
    for (const id of ids) {
      const t = AUGMENT_TREES[id];
      expect(t.lines.length).toBeGreaterThan(0);
      for (const [score, , lines] of Object.values(t.a)) {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
        for (const l of lines) expect(l).toBeLessThan(t.lines.length);
      }
    }
  });
  it('Karthus: Eureka first, then Wooglet\'s rises over Forged By The Master', () => {
    const k = AUGMENT_TREES['30'];
    const before = fitOffer(k, [1156, 2127, 3118]);
    const after = fitOffer(k, [1156, 2127, 3118], [1030]);
    expect(after.find((r) => r.id === 1156)!.pct).toBeGreaterThan(before.find((r) => r.id === 1156)!.pct);
  });
});

describe('fit bar value', () => {
  it('moves with the picks and stays within 0-100', () => {
    expect(fitPercent(tree, 3)).toBe(50);
    expect(fitPercent(tree, 3, [5])).toBe(75); // AFTER_WEIGHT 1.25 (T269)
    expect(fitPercent(tree, 2, [1])).toBe(50 + LINE_STEP);
    expect(fitPercent({ ...tree, after: [[5, 3, 90, 'big']] }, 3, [5])).toBe(100);
    expect(fitPercent({ ...tree, after: [[5, 3, -90, 'trap']] }, 3, [5])).toBe(0);
  });
  it('the raw fit is not clamped, so the order and the change still move past 100 (T340)', () => {
    expect(fitRaw({ ...tree, after: [[5, 3, 90, 'big']] }, 3, [5])).toBe(Math.round(50 + 1.25 * 90));
    expect(fitRaw({ ...tree, after: [[5, 3, -90, 'trap']] }, 3, [5])).toBe(Math.round(50 - 1.25 * 90));
    expect(fitRaw(tree, 3, [5])).toBe(fitPercent(tree, 3, [5]));
  });
});

describe('tree only in Mayhem', () => {
  it('Arena and other modes get no tree', () => {
    const trees = { 1: tree };
    expect(treeFor(trees, 'mayhem', 1)).toBe(tree);
    expect(treeFor(trees, 'arena', 1)).toBeUndefined();
    expect(treeFor(trees, 'aram', 1)).toBeUndefined();
    expect(treeFor(trees, 'mayhem', undefined)).toBeUndefined();
  });
});

describe('build line', () => {
  it('follows the picks, else the first line', () => {
    expect(buildLine(tree, [])?.name).toBe('Burn');
    expect(buildLine(tree, [3])?.name).toBe('Crit');
    expect(buildLine(tree, [3])?.items).toEqual(['IE']);
    expect(buildLine({ ...tree, lines: [] }, [])).toBeUndefined();
  });
});

describe('enemy rules', () => {
  const kits = [1, 2, 3, 4, 5].map((id) => ({ id, traits: id <= 3 ? ['frontline'] : [], relies: id >= 4 ? ['crowd_control'] : [] }));
  const t: CompactTree = { lines: [], a: { 3150: [50, 'storm', []], 1001: [50, 'titan', []], 9: [50, 'plain', []] }, after: [] };
  it('counts tanks and crowd control from the enemy kits', () => {
    // T791: the counts also carry what the counter items read (healing, shields, divers, physical damage)
    expect(enemyCounts(kits, [1, 2, 3, 4, 5])).toMatchObject({ tanks: 3, cc: 2, magic: 0, healers: 0 });
    expect(enemyCounts(kits, [1, 99])).toMatchObject({ tanks: 1, cc: 0, magic: 0, healers: 0 });
  });
  it('moves a card measured against tanks only against 3+ tanks, both ways, and says why (T336)', () => {
    // 1345 Spiritual Purification: measured stronger against tanky teams; 3150 Upgrade Stormsurge: measured weaker (the old hand list had it up).
    expect(fitPercent(t, 1345, [], { tanks: 3, cc: 0 })).toBe(50 + ENEMY_STEP);
    expect(fitPercent(t, 1345, [], { tanks: 2, cc: 0 })).toBe(50);
    expect(fitPercent(t, 3150, [], { tanks: 3, cc: 0 })).toBe(50 - ENEMY_STEP);
    expect(fitOffer(t, [3150], [], { tanks: 3, cc: 0 })[0].because.join(' ')).toMatch(/ضعيف/);
    expect(fitPercent(t, 9, [], { tanks: 5, cc: 5 })).toBe(50);
    expect(fitOffer(t, [1001], [], { tanks: 0, cc: 3 })[0].because).toHaveLength(1);
    expect(fitPercent(t, 3150)).toBe(50);
  });
  it('moves a card measured with tanky teammates only with 2+ of them, and says why (T337)', () => {
    // 1344: measured weaker with tanky teammates; 1345 Spiritual Purification: measured stronger.
    const allies = (tanks: number) => ({ tanks: 0, cc: 0, allies: { tanks, cc: 0 } });
    expect(fitPercent(t, 1344, [], allies(2))).toBe(50 - ENEMY_STEP);
    expect(fitPercent(t, 1344, [], allies(1))).toBe(50);
    expect(fitPercent(t, 1345, [], allies(2))).toBe(50 + ENEMY_STEP);
    expect(fitOffer(t, [1344], [], allies(2))[0].because.join(' ')).toMatch(/فريقك/);
  });
});

describe('item swaps for the enemy team', () => {
  const line = ['Luden\'s Echo', 'Sorcerer\'s Shoes', 'Shadowflame', 'Rabadon\'s Deathcap', 'Zhonya\'s Hourglass', 'Liandry\'s Torment'];
  it('changes nothing without an enemy team or need', () => {
    expect(adaptItems(line, { damage: 'magic', frontline: false }).swaps).toEqual([]);
    expect(adaptItems(line, { damage: 'magic', frontline: false }, { tanks: 1, cc: 0, magic: 1, healers: 0 }).items).toEqual(line);
  });
  it('swaps from the end, keeps boots and the first two, once per need', () => {
    const r = adaptItems(line, { damage: 'magic', frontline: false }, { tanks: 3, cc: 0, magic: 3, healers: 2 });
    expect(r.swaps.map((s) => s.in)).toEqual(['Morellonomicon', 'Void Staff', "Banshee's Veil"]);
    expect(r.items.slice(0, 2)).toEqual(line.slice(0, 2));
    expect(r.items).toContain("Sorcerer's Shoes");
  });
  it('picks by his damage and skips an item already held', () => {
    expect(adaptItems(['Infinity Edge', 'Berserker\'s Greaves', 'Lord Dominik\'s Regards', 'X'], { damage: 'physical', frontline: false }, { tanks: 4, cc: 0 }).swaps).toEqual([]);
    expect(adaptItems(['A', 'B', 'C', 'D'], { damage: 'physical', frontline: true }, { tanks: 0, cc: 0, healers: 3 }).items[3]).toBe('Thornmail');
  });
});

describe('stat stacking (T270)', () => {
  // 1097 gives AP, 1030 gives AP and haste, 1098 gives haste (src/ai/augmentTags.ts).
  const t: CompactTree = { lines: [], a: { 1097: [50, 'ap', []], 1030: [50, 'ap haste', []], 1098: [50, 'haste', []], 9: [50, 'none', []] }, after: [] };
  it('adds a step per stat shared with held cards, and says so', () => {
    expect(fitPercent(t, 1030, [1097])).toBe(50 + STAT_STEP);
    expect(fitPercent(t, 1030, [1097, 1098])).toBe(50 + 2 * STAT_STEP);
    expect(fitPercent(t, 9, [1097])).toBe(50);
    expect(fitOffer(t, [1030], [1097])[0].because.at(-1)).toContain('AP');
  });
});

describe('items a held card asks for', () => {
  it('reads needs_item and quest tags and puts the item in, before enemy swaps', () => {
    const need = neededItems([{ ids: [1320], name: 'Upgrade Collector' }, { ids: [9], name: 'Plain' }]);
    expect(need).toEqual([{ card: 'Upgrade Collector', items: ['The Collector'] }]);
    const r = adaptItems(['A', 'B', 'C', 'D', 'E', 'F'], { damage: 'physical', frontline: false }, { tanks: 3, cc: 0 }, need);
    expect(r.items[5]).toBe('The Collector');
    expect(r.swaps[0].why).toContain('Upgrade Collector');
    expect(adaptItems(['The Collector', 'B'], { damage: 'physical', frontline: false }, undefined, need).swaps).toEqual([]);
  });
});

describe('one item per unique group', () => {
  it('an anti-heal swap replaces the Last Whisper item in place, and a line duplicate becomes a filler', () => {
    const line = ['Infinity Edge', "Berserker's Greaves", "Lord Dominik's Regards", 'Bloodthirster', 'X', 'Y'];
    const r = adaptItems(line, { damage: 'physical', frontline: false }, { tanks: 0, cc: 0, healers: 3 });
    expect(r.items.filter((i) => ["Lord Dominik's Regards", 'Mortal Reminder'].includes(i))).toEqual(['Mortal Reminder']);
    const d = adaptItems(['A', 'B', "Sterak's Gage", 'Maw of Malmortius'], { damage: 'physical', frontline: false });
    expect(d.items).toEqual(['A', 'B', "Sterak's Gage", "Death's Dance"]); // T302: Guardian Angel is not sold in Mayhem
  });
});

describe('crit chance cap (owner 2026-11-27)', () => {
  // 1047 It's Critical gives 50% crit, 1077 Soul Siphon 25% (card texts); the line builds Infinity Edge and The Collector (25% each).
  const t: CompactTree = { lines: [['crit', '', ['Infinity Edge', 'The Collector', 'X']]], a: { 1047: [60, '', [0]], 1077: [60, '', [0]] }, after: [] };
  it('counts line items and held cards, and takes off the crit above 100%', () => {
    expect(critHeld(t, [1077])).toBe(75);
    expect(fitPercent(t, 1047, [])).toBe(60);
    const f = fitOffer(t, [1047], [1077])[0];
    expect(f.fit).toBe(60 + 10 - (CRIT_CAP_STEP * 25) / 25);
    expect(f.because.at(-1)).toContain('25%');
  });
});

describe('quest cards need every item', () => {
  it("Wooglet's Witchcap puts in both Rabadon's and Zhonya's, and a held one stays", () => {
    const need = neededItems([{ ids: [1156], name: "Wooglet's Witchcap" }]);
    expect(need[0].all).toBe(true);
    const r = adaptItems(['A', 'B', "Rabadon's Deathcap", 'D', 'E'], { damage: 'magic', frontline: false }, undefined, need);
    expect(r.items).toContain("Zhonya's Hourglass");
    expect(r.items).toContain("Rabadon's Deathcap");
  });
});

describe('item facts from the game files', () => {
  it('reads crit from item text: Statikk Shiv gives none, Essence Reaver 25%', () => {
    const t: CompactTree = { lines: [['l', '', ['Statikk Shiv', 'Essence Reaver', 'Bloodthirster']]], a: {}, after: [] };
    expect(critHeld(t, [])).toBe(25);
  });
  it("Black Cleaver shares the Last Whisper group with Lord Dominik's", () => {
    const d = adaptItems(['A', 'B', "Lord Dominik's Regards", 'Black Cleaver'], { damage: 'physical', frontline: false });
    expect(d.items.filter((i) => ["Lord Dominik's Regards", 'Black Cleaver'].includes(i))).toEqual(["Lord Dominik's Regards"]);
  });
});

describe('chosen-ability cards (owner 2026-11-27)', () => {
  it('Bread And Jam on Ryze: W (long cooldown) is best, Q and E fall below it; a plain card does not move', () => {
    expect(abilityShift(13, 1150, 'W')).toBe(0);
    expect(abilityShift(13, 1150, 'E')).toBeLessThan(0);
    expect(abilityShift(13, 1150, 'E')).toBeGreaterThanOrEqual(-ABILITY_STEP);
    expect(abilityShift(13, 1097, 'Q')).toBe(0);
    const t: CompactTree = { lines: [], a: { 1150: [60, '', []] }, after: [] };
    const f = abilityFits(t, 13, 1150);
    expect(f.find((x) => x.key === 'W')!.pct).toBe(60);
    expect(f.find((x) => x.key === 'E')!.pct).toBeLessThan(60);
  });
});

describe('line choice from the data table (owner 2026-11-27)', () => {
  it('shows the line the holders of his cards built, and falls back to the lines a card serves without data', () => {
    const t: CompactTree = { lines: [['A', '', ['x']], ['B', '', ['y']]], a: { 1: [50, '', [0]], 2: [50, '', [0]] }, after: [], lt: { 1: [10, 90], 2: [20, 80] } };
    // the data alone (no tree-membership weight; T420 turned LINE_LOGIC on, see the next test)
    expect(heldLine(t, [1], 0)!.name).toBe('B');
    expect(heldLine(t, [1, 2], 0)!.name).toBe('B');
    expect(heldLine({ ...t, lt: undefined }, [1])!.name).toBe('A');
    expect(heldLine(t, [])).toBeUndefined();
  });
  it('T420: the tree writing a held card into a line tips two lines the data cannot tell apart', () => {
    const t: CompactTree = { lines: [['A', '', ['x']], ['B', '', ['x']]], a: { 1: [50, '', [1]] }, after: [], lt: { 1: [50, 50], 2: [50, 50] } };
    expect(LINE_LOGIC).toBe(1);
    expect(heldLine(t, [1], 0)!.name).toBe('A'); // a tie: the earlier line
    expect(heldLine(t, [1])!.name).toBe('B');
    expect(popularLine(t, [1])!.name).toBe('A'); // what players build: the data only
  });
  it('a line no holder built (its items repeat another line) never wins after picks of the member line (T347, Nasus)', () => {
    // Line 1 repeats line 0's items, so the line table never assigns it (prior 0). Add-one smoothing let it win after 3 picks.
    const items = ['Trinity Force', 'Black Cleaver', "Sterak's Gage"];
    const t: CompactTree = { lines: [['Main', '', items], ['Twin', '', items], ['Other', '', ['Heartsteel']]], a: { 1097: [60, '', [0]], 1030: [60, '', [0]], 1323: [60, '', [0]] }, after: [],
      lt: { 9: [5000, 0, 9000], 1097: [30, 0, 10], 1030: [25, 0, 8], 1323: [28, 0, 9] } };
    for (const held of [[1097], [1097, 1030], [1097, 1030, 1323]]) expect(heldLine(t, held)!.name).toBe('Main');
  });
});

describe('alternative build (owner 2026-11-27)', () => {
  it('offers the best line that really differs from the shown one', () => {
    const t: CompactTree = { lines: [['AP', '', ['a', 'b', 'c', 'd', 'e']], ['AP2', '', ['a', 'b', 'c', 'd', 'f']], ['Support', '', ['p', 'q', 'r', 's', 't']]], a: {}, after: [], lt: { 1: [90, 5, 5] } };
    expect(buildLine(t, [])!.name).toBe('AP');
    expect(altLine(t, [])!.name).toBe('Support');
    expect(altLine(t, [1])!.name).toBe('Support');
    expect(altLine({ lines: [['A', '', ['a']]], a: {}, after: [] }, [])).toBeUndefined();
  });
});

describe('build kind (owner 2026-11-27)', () => {
  it('an AD card loses KIND_STEP once his cards point to an AP build', () => {
    expect(buildKind(["Rabadon's Deathcap", 'Void Staff', 'Shadowflame', "Sorcerer's Shoes"])).toBe('ap');
    // 1007 Blunt Force has an AD ratio; 1097 an AP one (CARD_KIND, from the card texts).
    const t: CompactTree = { lines: [['AP', '', ["Rabadon's Deathcap", 'Void Staff', 'Shadowflame']]], a: { 1007: [60, '', []], 1097: [60, '', [0]] }, after: [] };
    expect(fitPercent(t, 1007, [])).toBe(60);
    expect(fitPercent(t, 1007, [1097])).toBe(60 - KIND_STEP);
  });
  it('a card without CARD_KIND takes its kind from its style tags; CARD_KIND wins; both or neither give none (T340)', () => {
    expect(cardKind(1007)).toBe('ad'); // Blunt Force: CARD_KIND
    expect(cardKind(1097)).toBe('ap'); // CARD_KIND
    expect(cardKind(1134)).toBe('ad'); // Draw Your Sword: style ad + attackspeed, no CARD_KIND
    expect(cardKind(1225)).toBe('ad'); // Dual Wield: style onhit + attackspeed
    expect(cardKind(2009)).toBeNull(); // Zealot: crit, attackspeed and ap
    expect(cardKind(1098)).toBeNull(); // haste only
  });
  it('a card of the followed line is never wrong-kind; held cards in that line count toward the step (T346)', () => {
    // 1048 Jeweled Gauntlet: crit tag only, so its derived kind is AD; here it sits in the AP line.
    const t: CompactTree = { lines: [['AP', '', ["Rabadon's Deathcap", 'Void Staff', 'Shadowflame']]], a: { 1048: [60, '', [0]], 1134: [60, '', []], 1097: [60, '', [0]], 1030: [60, '', [0]] }, after: [] };
    expect(cardKind(1048)).toBe('ad');
    expect(fitPercent(t, 1048, [1097])).toBe(60 + LINE_STEP); // in the followed line: not cut
    expect(fitOffer(t, [1048], [1097])[0].because.join(' ')).not.toContain('لا يفيده');
    expect(fitPercent(t, 1134, [1048, 1097, 1030])).toBe(60 - KIND_CAP * KIND_STEP); // 3 held in-line cards (one of them "AD"): -24 out of line
  });
  it('the wrong-kind step grows with each held card in the followed line, at least 1, at most KIND_CAP (T340, T346)', () => {
    const t: CompactTree = { lines: [['AP', '', ["Rabadon's Deathcap", 'Void Staff', 'Shadowflame']]], a: { 1134: [60, '', []], 1097: [60, '', [0]], 1030: [60, '', [0]], 1323: [60, '', [0]], 1156: [60, '', [0]] }, after: [] };
    expect(fitPercent(t, 1134, [1098])).toBe(60 - KIND_STEP); // AP build from the first line, no AP card held: one step
    expect(fitPercent(t, 1134, [1097])).toBe(60 - KIND_STEP);
    expect(fitPercent(t, 1134, [1097, 1030])).toBe(60 - 2 * KIND_STEP);
    expect(fitPercent(t, 1134, [1097, 1030, 1323])).toBe(60 - KIND_CAP * KIND_STEP);
    expect(fitPercent(t, 1134, [1097, 1030, 1323, 1156])).toBe(60 - KIND_CAP * KIND_STEP);
    expect(fitOffer(t, [1097], [1030, 1323])[0].because.join(' ')).not.toContain('لا يفيده'); // a card of the build's kind is not cut
  });
  it('an AP line with an on-hit AP item keeps attackspeed/onhit-only cards; ad, crit or lethality still count as AD (T340 review)', () => {
    const ap = ["Rabadon's Deathcap", 'Void Staff', 'Shadowflame'];
    const a: CompactTree['a'] = { 1225: [60, '', []], 1134: [60, '', []], 1097: [60, '', [0]] };
    const withNashor: CompactTree = { lines: [['AP on-hit', '', ["Nashor's Tooth", ...ap]]], a, after: [] };
    const without: CompactTree = { lines: [['AP', '', ap]], a, after: [] };
    expect(fitPercent(withNashor, 1225, [1097])).toBe(60); // Dual Wield: onhit + attackspeed only
    expect(fitPercent(without, 1225, [1097])).toBe(60 - KIND_STEP);
    expect(fitPercent(withNashor, 1134, [1097])).toBe(60 - KIND_STEP); // Draw Your Sword has style ad
  });
  it('a card that gives attack speed or crit chance is not cut on either build (T293)', () => {
    // 2009 Zealot: crit chance and attack speed, scaling with AP; it once read as AP from its tag.
    const t: CompactTree = { lines: [['AD', '', ['Infinity Edge', 'The Collector', "Lord Dominik's Regards"]]], a: { 2009: [60, '', []], 1007: [60, '', [0]] }, after: [] };
    expect(buildKind(t.lines[0][2])).toBe('ad');
    expect(fitPercent(t, 2009, [1007])).toBe(60);
  });
});

describe('explicit kinds from T341 (T342)', () => {
  it('Scopier Weapons, Scopiest Weapons and Get Excited! are AD; Recoil is AP', () => {
    expect([1071, 1115, 1322].map(cardKind)).toEqual(['ad', 'ad', 'ad']);
    expect(cardKind(3075)).toBe('ap');
  });
});

describe('Weapon of Destiny follows the line (T343)', () => {
  const wod = WEAPON_OF_DESTINY;
  const tree = (items: string[]): CompactTree => ({ lines: [['L', '', items]], a: { [wod]: [60, '', []], 1098: [60, '', [0]] }, after: [] });
  it('+DESTINY_STEP with a STRONG item in the line, and says which', () => {
    const t = tree(['Infinity Edge', 'The Collector', "Lord Dominik's Regards"]);
    expect(fitPercent(t, wod, [1098])).toBe(60 + DESTINY_STEP);
    expect(fitOffer(t, [wod], [1098])[0].because.join(' ')).toContain('سلاح القدر يقوى مع غرض في خطك');
  });
  it('-DESTINY_STEP with only WEAK items', () => {
    const t = tree(['Heartsteel', 'Sunfire Aegis', 'Thornmail']);
    expect(fitPercent(t, wod, [1098])).toBe(60 - DESTINY_STEP);
    expect(fitOffer(t, [wod], [1098])[0].because.join(' ')).toContain('خطك بلا غرض يناسب سلاح القدر');
  });
  it('0 on a mage-only line, before any card is held, and for other cards', () => {
    expect(fitPercent(tree(["Rabadon's Deathcap", 'Void Staff', 'Shadowflame']), wod, [1098])).toBe(60);
    expect(fitPercent(tree(['Infinity Edge', 'The Collector']), wod, [])).toBe(60);
    expect(fitPercent(tree(['Heartsteel', 'Sunfire Aegis']), 1098, [wod])).toBe(60); // only WoD itself moves
  });
});

describe('no mana (T293)', () => {
  it('a mana-share card loses NO_MANA_STEP on a champion without mana', () => {
    // 3036 Double Time deals a share of mana and grants max mana.
    const t: CompactTree = { lines: [['L', '', []]], a: { 3036: [60, '', []] }, after: [] };
    expect(fitPercent(t, 3036)).toBe(60);
    expect(fitPercent({ ...t, nm: 1 }, 3036)).toBe(60 - NO_MANA_STEP);
    expect(fitOffer({ ...t, nm: 1 }, [3036])[0].because.join(' ')).toContain('بلا مانا');
  });
});

describe('no crit (T294)', () => {
  it('a card that grows with held crit loses NO_CRIT_STEP while the build and cards give no crit', () => {
    // 2024 Crit 'n Cast: haste equal to 40% of crit chance.
    const none: CompactTree = { lines: [['AP', '', ["Rabadon's Deathcap", 'Void Staff']]], a: { 2024: [60, '', []] }, after: [] };
    expect(fitPercent(none, 2024)).toBe(60 - NO_CRIT_STEP);
    const some: CompactTree = { ...none, lines: [['AD', '', ['Infinity Edge', 'The Collector']]] };
    expect(fitPercent(some, 2024)).toBe(60);
    expect(fitOffer(none, [2024])[0].because.join(' ')).toContain('يحتاج ضربة حرجة');
  });
});

describe('card conditions (T301)', () => {
  it('a card whose condition the champion cannot meet loses NO_COND_STEP', () => {
    // 2129 Terrain'd needs an ability that makes terrain.
    const t: CompactTree = { lines: [['L', '', []]], a: { 2129: [60, '', []] }, after: [] };
    expect(fitPercent(t, 2129)).toBe(60);
    expect(fitPercent({ ...t, nc: [2129] }, 2129)).toBe(60 - NO_COND_STEP);
    expect(fitOffer({ ...t, nc: [2129] }, [2129])[0].because.join(' ')).toContain('شرط');
  });
});

describe('strongest line with his cards (T349)', () => {
  const t: CompactTree = { lines: [['Popular', '', ['x']], ['Strong', '', ['y']], ['Other', '', ['z']]], a: { 1: [50, '', [0]], 2: [50, '', [0]] }, after: [],
    lt: { 1: [90, 5, 5], 2: [80, 10, 10] } };
  const s = { l: [0, 2, 1], c: { 1: [[0, 1.5]] as [number, number][] } };
  it('with no card, the champion\'s strongest line when it is MIN_STRONG_EDGE above the most built one', () => {
    expect(strongLine(t, [], s)!.name).toBe('Strong'); // 2 - 0 = 2
    expect(lineTitle(t, [], s)).toBe('أقوى خط لبطلك');
  });
  it('held cards add their terms; a tie goes to the popular line', () => {
    expect(lineStrengthScores(t, [1], s)).toEqual([1.5, 2, 1]);
    expect(strongestLine(t, [1], s)!.name).toBe('Strong');
    expect(strongestLine(t, [1], { l: [0, 1.5, 1], c: { 1: [[0, 1.5]] } })!.name).toBe('Popular'); // 1.5 = 1.5: heldLine says Popular
  });
  it('an edge under MIN_STRONG_EDGE keeps the popular line; 5 switches; the title follows (T349 «نعم، ضع الشرط»)', () => {
    const small = { l: [0, 0.9, 0], c: {} }, big = { l: [0, 5, 0], c: {} };
    expect(strongEdge(t, [1], small)).toBeCloseTo(0.9);
    expect(strongLine(t, [1], small)!.name).toBe('Popular');
    expect(lineTitle(t, [1], small)).toBe('خطك مع بطاقاتك');
    // T441: a strong line that lists fewer of his held cards never takes over; listing card 1 too, a big edge leads
    expect(strongLine(t, [1], big)!.name).toBe('Popular');
    const both: CompactTree = { ...t, a: { 1: [50, '', [0, 1]], 2: [50, '', [0]] } };
    expect(strongLine(both, [1], big)!.name).toBe('Strong');
    expect(lineTitle(both, [1], big)).toBe('أقوى خط مع بطاقاتك');
    expect(MIN_STRONG_EDGE).toBe(2);
  });
  it('without strength data, the popular line (heldLine); popularLine falls back to the most built line', () => {
    expect(strongLine(t, [1])!.name).toBe(heldLine(t, [1])!.name); // an ad hoc tree has no data
    expect(popularLine(t, [])!.name).toBe('Popular');
    expect(strongEdge(t, [1])).toBe(0);
  });
  // T421: strength refitted on the T420 lines; a row is read only when it has one number per line
  it('every bundled strength row has its tree\'s line count, and all trees show a line', () => {
    const ids = Object.keys(LINE_STRENGTH); expect(ids.length).toBeGreaterThan(150);
    for (const id of ids) expect(LINE_STRENGTH[id].l).toHaveLength(AUGMENT_TREES[id].lines.length);
    for (const tree of Object.values(AUGMENT_TREES)) expect(buildLine(tree, [])).toBeDefined();
  });
  it('reads a card term through either twin id, once', () => {
    const twin = Object.entries(DIRECTION_TWIN)[0]; expect(twin).toBeDefined();
    const [tw, first] = [Number(twin![0]), twin![1]];
    const t: CompactTree = { lines: [['A', '', ['x']], ['B', '', ['y']]], a: {}, after: [] }, s = { l: [0, 0], c: { [String(first)]: [[1, 3]] as [number, number][] } };
    expect(lineStrengthScores(t, [first], s)).toEqual([0, 3]);
    expect(lineStrengthScores(t, [tw], s)).toEqual([0, 3]);
    expect(lineStrengthScores(t, [first, tw], s)).toEqual([0, 3]);
  });
  // T420 Codex review P2 / T421: with no card the shown line is the strongest one when it leads (then the win gap is claimed), else the
  // most built one (no claim)
  it('with no card shows the strongest line only when it leads, else the most built line', () => {
    for (const [cid, tree] of Object.entries(AUGMENT_TREES)) {
      if (START_ROUTE.by[cid]) continue; // T998: a common type that two sources put well above it starts instead
      if (strongShown(tree, [])) expect(buildLine(tree, [])!.name).toBe(strongestLine(tree, [])!.name);
      else expect(buildLine(tree, [])!.name).toBe(popularLine(tree, [])!.name);
    }
  });
  // T421: when the strong line does not lead, the line follows the held cards (LINE_LOGIC), as without strength data
  it('keeps following the held cards when strength data exists but no line leads', () => {
    const t: CompactTree = { lines: [['A', '', ['x']], ['B', '', ['x']]], a: { 1: [50, '', [1]] }, after: [], lt: { 1: [50, 50], 2: [50, 50] } };
    const s = { l: [0, 0], c: {} };
    expect(strongLine(t, [1], s)!.name).toBe('B');
    // T421 (Codex P3): the AD/AP guard compares with the line the cards point to: cards point to the AP line C, the data's line A and the
    // strongest B are AD, so B does not take over
    const AD = ['Infinity Edge', 'The Collector', "Lord Dominik's Regards"], AP = ["Rabadon's Deathcap", 'Shadowflame', "Luden's Echo"];
    expect(buildKind(AD)).toBe('ad'); expect(buildKind(AP)).toBe('ap');
    const k: CompactTree = { lines: [['A', '', AD], ['B', '', [...AD].reverse()], ['C', '', AP]], a: { 1: [50, '', [2]] }, after: [], lt: { 1: [10, 10, 10] } };
    expect(popularLine(k, [1])!.name).toBe('A');
    expect(strongLine(k, [1], { l: [0, 5, 0], c: {} })!.name).toBe('C');
    // a clear edge (5 >= 2) over the most built line (B here) leads only when the strong line lists his card too (T441)
    expect(strongLine({ ...t, lt: { 1: [10, 90] } }, [1], { l: [0, 0], c: { 1: [[0, 5]] } } as typeof s)!.name).toBe('B');
    expect(strongLine({ ...t, a: { 1: [50, '', [0, 1]] }, lt: { 1: [10, 90] } }, [1], { l: [0, 0], c: { 1: [[0, 5]] } } as typeof s)!.name).toBe('A');
  });
  // T420: two builds of one kind share their players, so with no card the most built kind leads (crit 30+28 over AP 40)
  it('with no card picks the most built kind, then its most built line', () => {
    const t = { lines: [['C1', '', ['x']], ['C2', '', ['x']], ['AP', '', ['y']]], a: {}, after: [], lt: { '5': [30, 28, 40] },
      hx: { b: [1], c: {}, l: [], tk: [0, 0, 2], top: 0 } } as unknown as CompactTree;
    expect(popularLine(t, [])!.name).toBe('C1');
    expect(popularLine({ ...t, hx: undefined }, [])!.name).toBe('AP');
  });
  // T420 Codex review P3: a card held under two twin ids counts once in the line table
  it('reads a twin-held card once in the line table', () => {
    const twin = Object.entries(DIRECTION_TWIN)[0]; expect(twin).toBeDefined();
    const [tw, first] = [Number(twin![0]), twin![1]];
    const row = [1, 40], t: CompactTree = { lines: [['A', '', ['x']], ['B', '', ['y']]], a: {}, after: [], lt: { [String(first)]: row, '5': [30, 1], '7': [100, 100] } };
    // stored under the group's first id: found through the twin id, once for both ids
    expect(ltRows(t, [tw])).toEqual([row]);
    expect(ltRows(t, [first, tw])).toEqual([row]);
    // an older table with the row only under the twin id: holding the first id first does not hide it
    expect(ltRows({ ...t, lt: { [String(tw)]: row } }, [first, tw])).toEqual([row]);
    // the card's evidence moves the line: without it A, with it (under either id) B
    expect(heldLine(t, [5])!.name).toBe('A');
    expect(heldLine(t, [5, tw])!.name).toBe('B');
    expect(heldLine(t, [5, first, tw])!.name).toBe('B');
  });
  it('claims no win gap after a direction switch without strength data', () => {
    let seen = 0;
    for (const tree of Object.values(AUGMENT_TREES)) for (const id of Object.keys(tree.hx?.c ?? {}).slice(0, 40).map(Number)) {
      if (hiddenIndex(tree, dirCards(tree, [id])) < 0) continue; seen++; // T980: a card without a damage kind turns nothing
      expect(strongShown(tree, [id])).toBe(false); }
    expect(seen).toBeGreaterThan(0);
  });
});
describe('strong-numbers tag (T397)', () => {
  const of = (r: string) => Object.keys(ITEM_ROUTE).filter((n) => ITEM_ROUTE[n] === r);
  const lineOf = (r: string): CompactTree => ({ lines: [['L', 'why', [...of(r).slice(0, 3), 'Sorcerer\'s Shoes']]], a: {}, after: [] });
  it('reads the build from the line items; boots and a tie give none', () => {
    expect(lineRoute(of('crit').slice(0, 3))).toBe('crit');
    expect(lineRoute(['Sorcerer\'s Shoes', 'Plated Steelcaps'])).toBeUndefined();
    expect(lineRoute([of('crit')[0], of('tank')[0]])).toBeUndefined();
  });
  it('tags a card from its row in the line build, with the build main number', () => {
    for (const r of ['crit', 'tank', 'supp'] as const) {
      const [id, row] = Object.entries(STRONG_CARD).find(([, v]) => v[r] !== undefined)!;
      expect(strongTag(lineOf(r), Number(id), [])).toEqual({ kind: STRONG_MAIN[r], pct: row[r] });
    }
  });
  it('no tag for a card without a row, or a line without a build', () => {
    expect(strongTag(lineOf('crit'), 999999, [])).toBeUndefined();
    const [id] = Object.keys(STRONG_CARD);
    expect(strongTag({ lines: [['L', 'why', ['Sorcerer\'s Shoes']]], a: {}, after: [] }, Number(id), [])).toBeUndefined();
  });
  it('rows are over the thresholds and rare; the tag never moves the fit', () => {
    for (const row of Object.values(STRONG_CARD)) for (const [r, p] of Object.entries(row)) expect(p).toBeGreaterThanOrEqual({ dmg: 8, tank: 6, heal: 20 }[STRONG_MAIN[r as keyof typeof STRONG_MAIN]]);
    const [id] = Object.keys(STRONG_CARD); const t = lineOf('crit');
    expect(fitOffer(t, [Number(id), 999999]).map((f) => f.fit)).toEqual(fitOffer(t, [999998, 999999]).map((f) => f.fit));
  });
  it('every bundled line item except boots has a build', () => {
    const boots = /Shoes|Greaves|Steelcaps|Treads|Boots/;
    for (const tree of Object.values(AUGMENT_TREES)) for (const l of tree.lines) for (const n of l[2]) if (!boots.test(n)) expect(ITEM_ROUTE[n], n).toBeDefined();
  });
});
describe('stats cap (T399)', () => {
  it('card strength + sites move a card by at most STATS_CAP; links and the tree are untouched', () => {
    const champ = Object.keys(SITE_CARD).find((c) => AUGMENT_TREES[c] && Object.values(SITE_CARD[c]).some((v) => Math.abs(v) >= 3))!;
    const real = AUGMENT_TREES[champ], [cardId] = Object.entries(SITE_CARD[champ]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
    const id = Number(cardId), was = STATS_CAP.points;
    try {
      STATS_CAP.points = 0; const tree0 = fitOffer(real, [id])[0].fit;
      STATS_CAP.points = 5; const five = fitOffer(real, [id])[0].fit;
      expect(Math.abs(five - tree0)).toBeLessThanOrEqual(5 + 1e-9);
      STATS_CAP.points = Infinity; const all = fitOffer(real, [id])[0].fit;
      expect(Math.abs(all - tree0)).toBeGreaterThan(5);
    } finally { STATS_CAP.points = was; }
  });
  it("Zwag's Karthus round (video LORjtPv_T-c, round 2): the tree's Arcane Axiom stays first under the cap, last without it", () => {
    Object.assign(AUG_WEIGHTS, SHIPPED); // the file zeroes the weights before each test
    const tree = AUGMENT_TREES['30']!, has = (ids: number[]) => ids.find((x) => tree.a[String(x)])!;
    const axiom = 3118, offer = [has([98, 1098]), has([211, 1211]), axiom], held = [has([65, 1390])];
    const top = () => [...fitOffer(tree, offer, held)].sort((a, b) => b.fit - a.fit).map((r) => r.id);
    const was = STATS_CAP.points;
    try {
      STATS_CAP.points = 0; const tree0 = fitOffer(tree, offer, held); expect(top()[0]).toBe(axiom);
      STATS_CAP.points = was; expect(top()[0]).toBe(axiom);
      // the applied move is exactly the graded table sum, never past the cap, and a stronger card always gets more
      for (const r of fitOffer(tree, offer, held)) {
        const raw = augmentPart(r.id, held).strength + SITE_WEIGHTS.card * sitePoints(tree, r.id);
        expect(r.fit - tree0.find((x) => x.id === r.id)!.fit).toBeCloseTo(statsPoints(raw), 6);
        expect(Math.abs(statsPoints(raw))).toBeLessThan(was); expect(statsPoints(raw + 10)).toBeGreaterThan(statsPoints(raw));
      }
      STATS_CAP.points = Infinity; expect(top()[2]).toBe(axiom); // the regression the cap fixes
    } finally { STATS_CAP.points = was; }
  });
  it('a card-to-card link is added in full and is not capped', () => {
    Object.assign(AUG_WEIGHTS, SHIPPED);
    const champ = Object.keys(AUGMENT_TREES).find((c) => Object.keys(AUGMENT_TREES[c]!.a).some((id) => (AUG_LINKS[id] ?? []).some(([ids, v]) => v > 1 && ids.some((x) => AUGMENT_TREES[c]!.a[String(x)]))))!;
    const tree = AUGMENT_TREES[champ]!;
    const id = Number(Object.keys(tree.a).find((k) => (AUG_LINKS[k] ?? []).some(([ids, v]) => v > 1 && ids.some((x) => tree.a[String(x)])))!);
    const partner = AUG_LINKS[String(id)]!.find(([ids, v]) => v > 1 && ids.some((x) => tree.a[String(x)]))![0][0];
    const link = augmentPart(id, [partner]).link, was = STATS_CAP.points, lw = AUG_WEIGHTS.link;
    expect(link).toBeGreaterThan(0);
    try {
      STATS_CAP.points = 0;
      const withLink = fitOffer(tree, [id], [partner])[0].fit;
      AUG_WEIGHTS.link = 0; const noLink = fitOffer(tree, [id], [partner])[0].fit; AUG_WEIGHTS.link = lw;
      expect(withLink - noLink).toBeCloseTo(link, 6);
    } finally { STATS_CAP.points = was; AUG_WEIGHTS.link = lw; }
  });
});
describe('direction lines follow the first cards (T418)', () => {
  const h: CompactTree = {
    lines: [['Tank', 'tank', ['Heartsteel', 'Thornmail']]],
    a: { 900001: [50, 't', [0]], 900002: [50, 't', [0]] },
    after: [],
    // kinds: crit 0, onhit 1, ap 2, ad 3, tank 4, tankap 5, heal 6; this champion builds tank 60% of the time
    hx: { b: [0.1, 0.05, 0.05, 0.05, 0.6, 0.1, 0.05], l: [['خطك: كرت', 'اخترته ببطاقاتك.', ['Berserker\'s Greaves', 'Infinity Edge', 'The Collector'], 0]], c: { 900011: [[0, 2.5]], 900012: [[0, 3]], 900013: [[0, 2.1]], 900014: [[4, 4]], 900015: [[0, 1]], 900016: [[1, -3], [2, -3], [3, -3], [4, -5], [5, -3], [6, -3]] }, tk: [4], top: 4 },
  };
  it('one card whose holders build another kind turns the build from the first pick', () => {
    expect(buildLine(h, [900002])?.name).toBe('Tank');
    expect(buildLine(h, [900011])?.name).toBe('خطك: كرت');
  });
  it('a card that leans only a little, or only away from the shown kind, does not turn it', () => {
    expect(buildLine(h, [900015])?.name).toBe('Tank'); // crit odds stay under the tank odds
    expect(buildLine(h, [900016])?.name).toBe('Tank'); // every other kind falls and crit leads past 40%, but no held card points to crit
  });
  it('a card held under its two twin ids counts once', () => {
    const w: CompactTree = { ...h, hx: { ...h.hx!, c: { 9: [[0, 1.2]], 1009: [[0, 1.2]], 900018: [[0, 1.2]] } } };
    expect(buildLine(w, [9, 1009])?.name).toBe('Tank');
    expect(buildLine(w, [1009, 900018])?.name).toBe('خطك: كرت'); // two different cards do add up
  });
  it('a card of another damage kind that leans to the direction line is not wrong-kind; without the lean it is', () => {
    // three AD items, so the line has a damage kind (buildKind) for the wrong-kind step to read
    const l: [string, string, string[], number][] = [['خطك: كرت', 'اخترته ببطاقاتك.', ['Infinity Edge', 'The Collector', 'Bloodthirster'], 0]];
    const lean: CompactTree = { ...h, hx: { ...h.hx!, l, c: { ...h.hx!.c, 129: [[0, 0.5]] } } };
    const none: CompactTree = { ...h, hx: { ...h.hx!, l, c: { ...h.hx!.c, 129: [] } } };
    const wrong = (t: CompactTree) => fitOffer(t, [129], [900011])[0].parts.some((p) => p.t === 'نوع ضرر لا يناسب بلدك');
    expect(wrong(none)).toBe(true);
    expect(wrong(lean)).toBe(false);
  });
  it('a card held under its two twin ids raises the wrong-kind step once', () => {
    const l: [string, string, string[], number][] = [['خطك: كرت', 'اخترته ببطاقاتك.', ['Infinity Edge', 'The Collector', 'Bloodthirster'], 0]];
    const t: CompactTree = { ...h, hx: { ...h.hx!, l, c: { 9: [[0, 2.5]], 1009: [[0, 2.5]], 129: [] } } };
    const step = (held: number[]) => fitOffer(t, [129], held)[0].parts.find((p) => p.t === 'نوع ضرر لا يناسب بلدك')?.n;
    expect(step([9])).toBe(-KIND_STEP);
    expect(step([9, 1009])).toBe(-KIND_STEP);
  });
  it('cards add up: two that each lean a little turn the build together', () => {
    expect(buildLine(h, [900015, 900015])?.name).toBe('Tank'); // the same card counts once
    const w: CompactTree = { ...h, hx: { ...h.hx!, c: { ...h.hx!.c, 900017: [[0, 1]] } } };
    expect(buildLine(w, [900015, 900017])?.name).toBe('خطك: كرت');
  });
  it('a card leaning to the kind but not the exact signal card completes the direction line too', () => {
    const r = fitOffer(h, [900015, 900002], [900011]);
    expect(r.find((x) => x.id === 900015)!.lines).toContain('خطك: كرت');
    expect(r.find((x) => x.id === 900002)!.lines).not.toContain('خطك: كرت');
  });
  it('with DIRECTION.toTop off, the build never turns to the champion\'s most common kind', () => {
    const t: CompactTree = { ...h, hx: { ...h.hx!, top: 0 } };
    expect(buildLine(t, [900011])?.name).toBe('خطك: كرت');
    DIRECTION.toTop = false;
    try { expect(buildLine(t, [900011])?.name).toBe('Tank'); } finally { DIRECTION.toTop = true; }
  });
  it('a signal of the kind already shown changes nothing', () => {
    expect(buildLine(h, [900014])?.name).toBe('Tank');
  });
  it('the cards of the direction line get the line step and are never wrong-kind; the title is the player line', () => {
    const r = fitOffer(h, [900013, 900002], [900011, 900012]);
    const c = r.find((x) => x.id === 900013)!, t = r.find((x) => x.id === 900002)!;
    expect(c.fit - c.base).toBeGreaterThanOrEqual(2 * LINE_STEP);
    expect(c.lines).toContain('خطك: كرت');
    expect(t.parts.some((p) => p.t === 'نوع ضرر لا يناسب بلدك')).toBe(false);
    expect(lineTitle(h, [900011])).toBe('خطك مع بطاقاتك');
  });
  it('of two held cards pointing to different kinds, the most likely kind leads, whatever the order', () => {
    const two: CompactTree = { ...h, hx: { ...h.hx!, l: [...h.hx!.l, ['خطك: AP', 'اخترته ببطاقاتك.', ['Rabadon\'s Deathcap'], 2]], c: { 900021: [[0, 2.2]], 900022: [[2, 3.4]] } } };
    expect(buildLine(two, [900021, 900022])?.name).toBe('خطك: AP');
    expect(buildLine(two, [900022, 900021])?.name).toBe('خطك: AP');
  });
  it('a card of the direction line that also sits in another tree line is not dropped as off-line', () => {
    const t2: CompactTree = { ...h, lines: [...h.lines, ['Other', 'o', ['Rylai']]], a: { ...h.a, 900013: [50, 'c', [1]], 900003: [50, 'x', [0]] } };
    const r = fitOffer(t2, [900013], [900011, 900012, 900001, 900003]);
    expect(r[0].parts.some((p) => p.t === 'خارج الخط الذي بدأته')).toBe(false);
  });
  it('a tree without direction lines is unchanged', () => {
    const { hx: _, ...plain } = h;
    expect(buildLine(plain as CompactTree, [900011, 900012])?.name).toBe('Tank');
  });
});