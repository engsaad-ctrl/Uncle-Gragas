// T791 (owner 2026-12-28 «ابي الشجرة تركب لي ايتمات كور وايتمات المساعده ضد العدو»): three core items, then up to two items that answer the enemy team.
import { describe, expect, it } from 'vitest';
import { altBuild, ALT_COUNTER } from '../../src/app/altTree.js';
import { buildLine, adaptItems, ADAPT_FLEX, buildWhy, enemyCounts, setAltFoes, setAltTree } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
import { ALT_CARD_AT, ALT_CARDS, ALT_CHAMPS, ALT_CRITPCT, ALT_ITEMS } from '../../src/ai/altTreeData.js';

const champ = (n: string) => Number(Object.keys(ALT_CHAMPS).find((i) => ALT_CHAMPS[i].n === n));
const card = (n: string) => Number(Object.keys(ALT_CARD_AT).find((i) => ALT_CARDS[ALT_CARD_AT[i]].n === n));
const foes = (...names: string[]) => enemyCounts(CHAMPION_KITS, names.map((n) => { const k = CHAMPION_KITS.find((x) => x.name === n); if (!k) throw new Error(n); return k.id; }));
const QUIET = ['Ashe', 'Jhin', 'Brand', 'Ziggs', 'Xerath'];                       // no tank, no strong heal or shield, no dive
const legend = (items: string[]) => items.filter((n) => !(ALT_ITEMS[n] ?? []).includes('boots'));
const build = (c: string, enemy: string[], held: number[] = []) => altBuild(champ(c), held, foes(...enemy))!;

describe('the build answers the enemy team (T791)', () => {
  it('Serpent\'s Fang for an AD damage dealer when one enemy shields like Karma; never for a mage or a tank', () => {
    const e = ['Karma', 'Jhin', 'Brand', 'Ziggs', 'Xerath'];
    for (const c of ['Zed', 'Talon', "Kha'Zix", 'Pantheon']) { expect(build(c, QUIET).items).not.toContain("Serpent's Fang"); expect(build(c, e).items).toContain("Serpent's Fang"); }
    for (const c of ['Lux', 'Ornn', 'Soraka']) expect(build(c, e).items).not.toContain("Serpent's Fang");
  });
  it('tanks: Liandry\'s Torment for a mage, Blade of The Ruined King for a champion who lives on attacks', () => {
    const e = ['Ornn', 'Malphite', 'Sion', 'Ashe', 'Brand'];
    for (const c of ['Lux', 'Syndra', 'Veigar', 'Ziggs']) expect(build(c, e).items).toContain("Liandry's Torment");
    for (const c of ['Vayne', 'Master Yi', 'Irelia', 'Jax']) expect(build(c, e).items).toContain('Blade of The Ruined King');
  });
  it('strong healing: a healing cut of the build\'s own kind', () => {
    const e = ['Soraka', 'Ashe', 'Jhin', 'Brand', 'Ziggs'];
    for (const c of ['Lux', 'Syndra']) expect(build(c, e).items).toContain('Morellonomicon');
    for (const c of ['Jinx', 'Caitlyn']) expect(build(c, e).items).toContain('Mortal Reminder');
    for (const c of ['Zed', 'Riven']) expect(build(c, e).items).toContain('Chempunk Chainsword');
    expect(build('Ornn', e).items).toContain('Thornmail');
  });
  it('Zhonya\'s Hourglass for a mage against three who dive or three who deal physical damage', () => {
    for (const c of ['Lux', 'Syndra', 'Veigar']) { expect(build(c, ['Zed', 'Talon', 'Jhin', 'Brand', 'Ziggs']).items).toContain("Zhonya's Hourglass"); expect(build(c, ['Akali', 'Diana', 'Zed', 'Ashe', 'Ziggs']).items).toContain("Zhonya's Hourglass"); }
  });
  it('the core stays: the first three items are those of the same build without the enemy, at most two answers, no item twice, same length', () => {
    for (const c of Object.keys(ALT_CHAMPS)) for (const e of [['Karma', 'Soraka', 'Ornn', 'Zed', 'Malphite'], ['Lulu', 'Milio', 'Akali', 'Diana', 'Vladimir']]) {
      const t = foes(...e), b = altBuild(Number(c), [], t)!, L = legend(b.items);
      expect(b.counters!.filter((x) => !x.had).length).toBeLessThanOrEqual(ALT_COUNTER.most);
      expect(new Set(b.items).size).toBe(b.items.length);
      expect(b.items.length).toBe(altBuild(Number(c), [], undefined)!.items.length);
      // an answer stands in the first three only when the build had it anyway or when it took the place of an item of its own shop group (Mortal Reminder for Lord Dominik's Regards)
      for (const x of b.counters!) if (L.indexOf(x.item) < ALT_COUNTER.core) expect(x.group || x.had).toBe(true);
    }
  });
  it('a crit build keeps its crit, a card keeps the item it needs, and without a known enemy nothing changes', () => {
    const e = foes('Karma', 'Soraka', 'Ornn', 'Zed', 'Malphite'), crit = (items: string[]) => items.reduce((s, n) => s + (ALT_CRITPCT[n] ?? 0), 0);
    for (const c of ['Jinx', 'Caitlyn', 'Miss Fortune', 'Tristana']) expect(crit(altBuild(champ(c), [], e)!.items)).toBeGreaterThanOrEqual(Math.min(95, crit(altBuild(champ(c), [], { ...e, tanks: 0, heal: 0, shield: 0, dive: 0, physical: 0, magic: 2, healers: 0 })!.items)));
    expect(altBuild(champ('Olaf'), [card('Steel Your Heart')], e)!.items).toContain('Heartsteel');
    expect(altBuild(champ('Zed'), [card('Upgrade Collector')], e)!.items).toContain('The Collector');
    expect(altBuild(champ('Zed'), [])!.counters ?? []).toEqual([]);
  });
  it('the build says what each answer is for', () => {
    setAltTree(true); setAltFoes(foes('Karma', 'Jhin', 'Brand', 'Ziggs', 'Xerath'));
    const l = buildLine(AUGMENT_TREES[String(champ('Zed'))], []);
    setAltFoes(undefined); setAltTree(false);
    expect(l!.items).toContain("Serpent's Fang");
    expect(l!.why).toContain("Serpent's Fang للشيلدات");
  });
  // the cases of the Codex review 12-28
  it('crit never passes 100 and a full crit build stays full', () => {
    const crit = (items: string[]) => items.reduce((s, n) => s + (ALT_CRITPCT[n] ?? 0), 0);
    expect(crit(build('Jinx', ['Zed', 'Talon', 'Jhin', 'Brand', 'Ziggs']).items)).toBe(100);
    expect(crit(build('Draven', ['Ornn', 'Malphite', 'Karma', 'Soraka', 'Jhin'], [card('Juiced')]).items)).toBe(100);
  });
  it('tanks and healing at once: one item answers both for a crit build', () => {
    const b = build('Jinx', ['Ornn', 'Malphite', 'Soraka', 'Ashe', 'Brand']);
    expect(b.items).toContain('Mortal Reminder'); expect(b.items).not.toContain("Lord Dominik's Regards");
  });
  it('a mage keeps percent penetration against tanks, and the burn enters beside it', () => {
    for (const c of ['Teemo', 'Ryze']) { const b = build(c, ['Ornn', 'Malphite', 'Sion', 'Ashe', 'Brand']); expect(b.items).toContain("Liandry's Torment"); expect(b.items.some((i) => ['Void Staff', 'Cryptbloom'].includes(i))).toBe(true); }
  });
  it('the healing cut is one its holder can apply; bringing back from death is no healing', () => {
    expect(build('Garen', ['Soraka', 'Ashe', 'Jhin', 'Brand', 'Ziggs'], [card('Eureka'), card('Witchful Thinking')]).items).not.toContain('Morellonomicon');
    expect(build('Lux', ['Zilean', 'Jhin', 'Brand', 'Ziggs', 'Xerath']).items).not.toContain('Morellonomicon');
    expect(build('Ornn', ['Soraka', 'Karma', 'Brand', 'Ziggs', 'Xerath']).items).not.toContain('Thornmail');
  });
  it('a bought item takes the place of the least pressing answer, and the line names only the answers left', () => {
    setAltTree(true); setAltFoes(foes('Karma', 'Jhin', 'Brand', 'Ziggs', 'Xerath'));
    const l = buildLine(AUGMENT_TREES[String(champ('Zed'))], [])!, shown = adaptItems(l.items, { damage: 'physical', frontline: false }, undefined, [], { champion: champ('Zed'), held: [] }, ADAPT_FLEX.slots, ['The Collector']).items;
    setAltFoes(undefined); setAltTree(false);
    expect(l.items).toContain('Maw of Malmortius');
    expect(shown).toContain('The Collector'); expect(shown).toContain("Serpent's Fang"); expect(shown).not.toContain('Maw of Malmortius');
    expect(buildWhy(l, shown)).toContain("Serpent's Fang"); expect(buildWhy(l, shown)).not.toContain('Maw of Malmortius');
  });
});
