import { describe, expect, it } from 'vitest';
import { ALT_CHAMPS } from '../../src/ai/altTreeData.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { DISTANCE_ITEMS } from '../../src/ai/distanceItemsData.js';
import { ADAPT_FLEX, adaptItems, buildLine, isSwitched, MELEE_CARD, routeOfItems } from '../../src/app/augmentTree.js';

const SWORD = 1134, STILL_HERE = 3131, TYPHOON = 1087, LIGHT_EM_UP = 1051, DUAL_WIELD = 1225, SOUL_SIPHON = 1077, ERASER = 9999999;
const champ = (n: string) => Number(Object.entries(ALT_CHAMPS).find(([, c]) => c.n === n)![0]);
const line = (n: string, held: number[]) => buildLine(AUGMENT_TREES[String(champ(n))], held)!;
const items = (n: string, held: number[], owned: string[] = []) =>
  adaptItems(line(n, held).items, { damage: 'physical', frontline: false }, undefined, [], { champion: champ(n), held }, ADAPT_FLEX.slots, owned).items;

describe('T550: Draw Your Sword on an attack marksman is an attack speed build', () => {
  it('Jinx and Caitlyn turn to it at once, and with each attack card', () => {
    for (const n of ['Jinx', 'Caitlyn']) for (const more of [[], [STILL_HERE], [TYPHOON], [LIGHT_EM_UP], [DUAL_WIELD], [ERASER]]) {
      const held = [SWORD, ...more], l = line(n, held), b = items(n, held);
      expect(isSwitched(l)).toBe(true); expect(routeOfItems(l.items)).toBe('onhit');
      expect(b).toContain('Blade of The Ruined King'); expect(b).toContain('Kraken Slayer');
      expect(b.length).toBe(6); expect(new Set(b).size).toBe(6);
    }
  });
  it('no champion turned melee is shown an item that pays for distance, unless he bought it', () => {
    for (const [id, c] of Object.entries(ALT_CHAMPS)) {
      if (!c.has.includes('ranged') || !AUGMENT_TREES[id]) continue;
      for (const held of [[SWORD], [SWORD, SOUL_SIPHON]]) for (const d of DISTANCE_ITEMS) expect(items(c.n, held)).not.toContain(d);
    }
    expect(items('Caitlyn', [SWORD], ['Rapid Firecannon'])).toContain('Rapid Firecannon');
  });
  it('leaves a card that lives on crit its crit line, Jhin his fixed attack speed, and hands without the sword', () => {
    expect(isSwitched(line('Jinx', [SWORD, SOUL_SIPHON]))).toBe(false);
    expect(isSwitched(line('Jhin', [SWORD]))).toBe(false);
    for (const held of [[], [STILL_HERE], [DUAL_WIELD]]) {
      MELEE_CARD.on = false; const before = items('Jinx', held); MELEE_CARD.on = true;
      expect(items('Jinx', held)).toEqual(before);
    }
  });
});
