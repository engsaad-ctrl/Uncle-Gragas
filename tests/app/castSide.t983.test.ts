// T983: cards only ability casts set off turn an attack champion's build to AP where his AP ratios pay for it (owner cases: Miss Fortune 11-07 and 12-16).
import { afterEach, describe, expect, it } from 'vitest';
import { altBuild, ALT_T983 } from '../../src/app/altTree.js';
import { ALT_CARD_AT, ALT_CARDS, ALT_CHAMPS, ALT_ITEMS } from '../../src/ai/altTreeData.js';

const id = (n: string) => Number(Object.keys(ALT_CARD_AT).find((i) => ALT_CARDS[ALT_CARD_AT[i]!]!.n === n));
const ch = (n: string) => Number(Object.keys(ALT_CHAMPS).find((i) => ALT_CHAMPS[i]!.n === n));
const build = (c: string, ...h: string[]) => altBuild(ch(c), h.map(id))!;
afterEach(() => { ALT_T983.on = true; });
describe('T983: a build of casts', () => {
  it('Miss Fortune with the owner\'s two card sets opens with an AP item and not with Luden\'s Echo', () => {
    for (const h of [['Vulnerability', 'Magic Missile', 'Jeweled Gauntlet', 'Skilled Sniper'], ['Infernal Conduit', 'Skilled Sniper', 'Vulnerability']]) {
      const b = build('Miss Fortune', ...h);
      expect(b.side).toBe('AP');
      expect(ALT_ITEMS[b.items[0]!]).toContain('ap');
      expect(b.items[0]).not.toBe("Luden's Echo");
      ALT_T983.on = false; expect(build('Miss Fortune', ...h).side).toBe('AD'); ALT_T983.on = true;
    }
  });
  it('one such card turns nothing; abilities that grow with AD keep AD; a champion who lives by his attacks needs three', () => {
    expect(build('Miss Fortune', 'Skilled Sniper').side).toBe('AD');
    for (const c of ['Zed', "Kai'Sa", 'Talon']) expect(build(c, 'Overloaded', 'Archmage').side, c).toBe('AD');
    expect(build('Varus', 'Skilled Sniper', 'Archmage').side).toBe('AD');
    expect(build('Varus', 'Skilled Sniper', 'Archmage', 'Infernal Conduit').side).toBe('AP');
  });
  it('without a burn card casts alone keep AD (Ezreal opens with his AD mana item, owner line 66)', () => {
    expect(build('Ezreal', 'Multishot', 'Archmage', 'Purist - Caster').side).toBe('AD');
    expect(build('Varus', 'Skilled Sniper', 'Archmage', 'Magic Missile').side).toBe('AD');
  });
  it('attack cards hold it back', () => { expect(build('Miss Fortune', 'Skilled Sniper', 'Infernal Conduit', 'Draw Your Sword').side).toBe('AD'); });
  it('a damage dealer nobody asked health of does not take Winter\'s Approach', () => { for (const c of ['Ashe', 'Jinx', 'Zeri']) expect(build(c, 'Blue Barrier').items).not.toContain("Winter's Approach"); });
});
