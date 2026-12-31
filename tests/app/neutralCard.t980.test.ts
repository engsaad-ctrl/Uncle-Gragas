import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ALT_CARD_AT, ALT_CARDS } from '../../src/ai/altTreeData.js';
import { buildKind, buildLine, dirCards, T980 } from '../../src/app/augmentTree.js';

const id = (n: string) => Number(Object.keys(ALT_CARD_AT).find((i) => ALT_CARDS[ALT_CARD_AT[i]!]!.n === n));
const kind = (champ: number, ...cards: string[]) => buildKind(buildLine(AUGMENT_TREES[String(champ)]!, cards.map(id))!.items);
const IRELIA = 39, ASHE = 22, MALPHITE = 54, SHACO = 35;

describe('T980: a card that names no damage kind keeps the build', () => {
  it('Stats!, Snowday, Donation and Goliath do not turn AD to AP, a tank to AP', () => {
    for (const c of ['Stats!', 'Snowday', 'BEES!!!']) expect(kind(IRELIA, c), c).toBe(kind(IRELIA));
    for (const c of ['Donation', 'Goldrend', 'Leg Day']) expect(kind(ASHE, c), c).toBe('ad');
    expect(kind(MALPHITE, 'Stats!')).toBe(kind(MALPHITE));
    expect(kind(SHACO, 'Goliath')).toBe(kind(SHACO)); // T998: his start is AP now, two sources
  });
  it('a card that names a side still turns the build, also beside a neutral one', () => {
    expect(kind(SHACO, 'Goliath', 'Jeweled Gauntlet')).toBe('ap');
    expect(dirCards(AUGMENT_TREES[String(SHACO)]!, [id('Jeweled Gauntlet')])).toEqual([id('Jeweled Gauntlet')]);
  });
  it('a card for the ultimate may turn it to a side the kit grows with', () => {
    expect(kind(MALPHITE, "Can't Touch This")).toBe('ap');
    expect(kind(ASHE, "Can't Touch This")).toBe('ad');
  });
  it('off = as before', () => { T980.on = false; try { expect(kind(IRELIA, 'Stats!')).toBe('ap'); } finally { T980.on = true; } });
});
