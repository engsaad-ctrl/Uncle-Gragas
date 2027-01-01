import { describe, expect, it } from 'vitest';
import { buyOrder, ETHEREAL_WEAPON, withoutDestiny, WEAPON_OF_DESTINY } from '../../src/app/buyOrder.js';
// T1010: he buys what the screen shows next; the rest of the order stays as it was shown.
const walk = (items: string[], who: number, held: number[]) => {
  const first = buyOrder(items, who, held); const live = (b: string[]) => (held[0] === WEAPON_OF_DESTINY ? b.length === 0 : b.length <= 1 && !b.includes("Runaan's Hurricane")) ? held : withoutDestiny(held);
  for (let n = 1; n < first.length; n++) { const bought = first.slice(0, n); expect(buyOrder(items, who, live(bought), bought[0], bought).filter((x) => !bought.includes(x))).toEqual(first.slice(n)); }
  return first;
};
describe('T1010: the order is steady while he buys it', () => {
  it('Weapon of Destiny first: Miss Fortune', () => { expect(walk(["Lord Dominik's Regards", 'Infinity Edge', 'The Collector', 'Bloodthirster', 'Endless Hunger'], 21, [WEAPON_OF_DESTINY])[0]).toBe("Lord Dominik's Regards"); });
  it('Ethereal Weapon: Annie keeps mana, then Lich Bane, and the third place', () => { expect(walk(['Blackfire Torch', "Liandry's Torment", "Rylai's Crystal Scepter", 'Lich Bane', "Nashor's Tooth"], 1, [ETHEREAL_WEAPON]).slice(0, 2)).toEqual(['Blackfire Torch', 'Lich Bane']); });
  it('no card at all', () => { walk(['Malignance', "Liandry's Torment", "Rylai's Crystal Scepter", 'Blackfire Torch', "Rabadon's Deathcap"], 1, []); });
});
