import { describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';
import { ALT_CARDS, ALT_CARD_AT } from '../../src/ai/altTreeData.js';

const IDS: Record<string, number> = { 'Lich Brain': 3094, 'Steel Your Heart': 1152, 'Transmute: Prismatic': 1238, 'Biggest Snowball Ever': 1329, 'Dual Wield': 1225, 'Back To Basics': 1004 };
const nameOf = (h: number): string => ALT_CARDS[ALT_CARD_AT[String(h)] ?? -1]?.n ?? '';
const build = (champion: number, held: number[]): string[] => {
  const k = CHAMPION_KITS.find((x) => x.id === champion)!, line = buildLine(AUGMENT_TREES[champion]!, held)!;
  const need = neededItems(held.map((h) => ({ ids: [h], name: nameOf(h) })));
  return adaptItems(line.items, { damage: k.damage ?? 'mixed', frontline: !!k.traits?.includes('frontline') }, undefined, need, { champion, held }, ADAPT_FLEX.slots).items;
};
const id = (name: string, _champion: number): number => IDS[name]!;

describe('T1011: the owner\'s rules on every build', () => {
  it('a ranged champion behind the front gets no Heartsteel from a card that only gives power for health', () => {
    for (const c of [37, 17, 518]) expect(build(c, [id('Lich Brain', c)])).not.toContain('Heartsteel'); // Sona, Teemo, Neeko
  });
  it('the card that asks for Heartsteel still gets it', () => { expect(build(518, [id('Steel Your Heart', 518)])).toContain('Heartsteel'); });
  it('Pyke keeps no health: no tank build', () => {
    expect(build(555, [id('Transmute: Prismatic', 555), id('Biggest Snowball Ever', 555)])).not.toContain('Heartsteel');
  });
  it('Ethereal Weapon asks for a strike item on any ability power champion, a healer aside', () => {
    expect(build(27, [1029]).some((x) => ['Lich Bane', 'Dusk and Dawn', "Nashor's Tooth"].includes(x))).toBe(true); // Singed
  });
  it('no lone Infinity Edge where neither kit nor card crits', () => {
    expect(build(200, [id('Dual Wield', 200)])).not.toContain('Infinity Edge'); // Bel'Veth
    expect(build(64, [id('Back To Basics', 64)])).not.toContain('Infinity Edge'); // Lee Sin
  });
  it('an on-hit Kayle keeps Nashor\'s Tooth against plain ability power', () => {
    const b = build(10, [1071]); expect(b).toContain("Nashor's Tooth"); expect(b).not.toContain('Shadowflame'); // Scopier Weapons
  });
  it('no ability power item for a kit without it from his cards\' buyers', () => { expect(build(39, [1211])).not.toContain('Malignance'); }); // Irelia, It's Killing Time
});
