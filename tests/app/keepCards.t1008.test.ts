// T1008: in the live screen the cards' own orders stay after he has bought items; only Weapon of Destiny's order ends.
import { describe, expect, it } from 'vitest';
import { buyOrder, WEAPON_OF_DESTINY, withoutDestiny } from '../../src/app/buyOrder.js';

const ETHEREAL = 1029, SNIPER = 1113, OTHER = 1133;
const karthus = ["Sorcerer's Shoes", 'Blackfire Torch', "Liandry's Torment", "Rabadon's Deathcap", 'Shadowflame', 'Lich Bane'];
describe('T1008 the cards after he has bought', () => {
  it('Ethereal Weapon keeps Lich Bane next when two legendaries are bought', () => {
    const bought = ['Blackfire Torch', "Liandry's Torment"];
    expect(buyOrder(karthus, 30, withoutDestiny([ETHEREAL, OTHER]), 'Blackfire Torch', bought).slice(1, 4)).toEqual([...bought, 'Lich Bane']);
    expect(buyOrder(karthus, 30, [], 'Blackfire Torch', bought)[3]).not.toBe('Lich Bane'); // what the screen did before
  });
  it('the other cards keep their places, so the first card is still the first', () => {
    expect(withoutDestiny([SNIPER, WEAPON_OF_DESTINY, OTHER])).toEqual([SNIPER, 0, OTHER]);
    expect(withoutDestiny([WEAPON_OF_DESTINY, SNIPER])[0]).not.toBe(SNIPER);
  });
  it('Weapon of Destiny itself orders nothing any more, in any place', () => {
    const crit = ["Berserker's Greaves", 'The Collector', 'Infinity Edge', "Lord Dominik's Regards", "Runaan's Hurricane"];
    for (const held of [[WEAPON_OF_DESTINY], [OTHER, WEAPON_OF_DESTINY], [OTHER, 1071, WEAPON_OF_DESTINY]]) expect(buyOrder(crit, 222, withoutDestiny(held))).toEqual(buyOrder(crit, 222, []));
  });
});
