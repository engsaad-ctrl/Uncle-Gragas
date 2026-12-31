import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ALT_CARD_AT, ALT_CARDS } from '../../src/ai/altTreeData.js';
import { fitPercent } from '../../src/app/augmentTree.js';

const ids = (n: string) => Object.keys(ALT_CARD_AT).filter((i) => ALT_CARDS[ALT_CARD_AT[i]!]!.n === n).map(Number);
const cannot = (champ: number, card: string) => ids(card).every((i) => AUGMENT_TREES[String(champ)]!.nc?.includes(i));
describe('T982: which cards a kit cannot use, and a reason for the cards of champions without a written tree', () => {
  it('Orianna, Lux, Lee Sin and Nidalee heal or shield allies; Elise dashes', () => {
    for (const c of [61, 99, 64, 76]) expect(cannot(c, 'Sonic Boom'), String(c)).toBe(false);
    expect(cannot(60, 'Dashing')).toBe(false);
  });
  it('Camille, Kled and Rek\'Sai cannot heal allies or make terrain, and such a card stays low; Rek\'Sai knocks up', () => {
    for (const c of [164, 240, 421]) for (const n of ['Enchanting Butterflies', "Terrain'd", 'Group Hug']) {
      expect(cannot(c, n), `${c} ${n}`).toBe(true);
      for (const i of ids(n).filter((x) => AUGMENT_TREES[String(c)]!.a[x])) expect(fitPercent(AUGMENT_TREES[String(c)]!, i)).toBeLessThanOrEqual(25);
    }
    expect(cannot(421, 'Soul Eater')).toBe(false);
  });
  it('their cards have a reason', () => {
    for (const c of [164, 240, 421]) { const a = Object.values(AUGMENT_TREES[String(c)]!.a); expect(a.filter((v) => v[1]).length / a.length).toBeGreaterThan(0.8); }
  });
});
