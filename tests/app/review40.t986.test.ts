// T986: review T985 on the main and the alternate tree.
import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES, ITEM_KIND } from '../../src/ai/augmentTreesData.js';
import { ALT_CARD_AT, ALT_CARDS, ALT_CHAMPS } from '../../src/ai/altTreeData.js';
import { altBuild } from '../../src/app/altTree.js';
import { buildLine, dirCards } from '../../src/app/augmentTree.js';

const ids = (n: string) => Object.keys(ALT_CARD_AT).filter((i) => ALT_CARDS[ALT_CARD_AT[i]!]!.n === n).map(Number);
const ch = (n: string) => Object.keys(ALT_CHAMPS).find((i) => ALT_CHAMPS[i]!.n === n)!;
const held = (c: string, ...h: string[]) => h.map((n) => ids(n).find((i) => AUGMENT_TREES[ch(c)]!.a[i]) ?? ids(n)[0]!);
const side = (c: string, ...h: string[]) => { const k = buildLine(AUGMENT_TREES[ch(c)]!, held(c, ...h))!.items.map((i) => ITEM_KIND[i]); const n = (x: string) => k.filter((y) => y === x).length; return n('ad') > n('ap') ? 'ad' : 'ap'; };
describe('T986', () => {
  it('haste, both penetrations, both damages and item haste name no damage side (Ashe, Ezreal stay on AD)', () => {
    for (const c of ['With Haste', 'Recursion', 'Erosion', 'Apex Inventor', 'Master of Duality']) expect(side('Ashe', c), c).toBe('ad');
    expect(side('Ezreal', 'Apex Inventor')).toBe('ad');
  });
  it('a card of one damage never turns the build to the other (Ashe with lethality, in either order)', () => {
    expect(side('Ashe', 'Gift of the Drowned')).toBe('ad');
    expect(side('Ashe', 'Gift of the Drowned', 'Enchanting Butterflies')).toBe('ad');
    expect(side('Ashe', 'Enchanting Butterflies', 'Gift of the Drowned')).toBe('ad');
  });
  it('a second heal card does not take away the healing line of the first (Seraphine)', () => {
    const h = held('Seraphine', 'Sound Barrier', 'Empyrean Promise');
    expect(dirCards(AUGMENT_TREES[ch('Seraphine')]!, h)).toEqual([h[0]]);
  });
  it('alternate tree: Erosion is no burn card, and one card is not counted twice', () => {
    const b = (c: string, ...h: string[]) => altBuild(Number(ch(c)), h.map((n) => ids(n)[0]!))!.side;
    expect(b('Ezreal', 'Magic Missile', 'Archmage', 'Erosion')).toBe('AD');
    expect(b('Caitlyn', 'Skilled Sniper', 'Infernal Conduit')).toBe('AD');
    expect(b('Miss Fortune', 'Infernal Conduit', 'Skilled Sniper', 'Vulnerability')).toBe('AP');
  });
});
