import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, buildLine, neededItems } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { PAIR_BUY } from '../../src/ai/pairBuyData.js';

const CARDS: [string, number[]][] = [["Master of Duality",[1054]],["Scopiest Weapons",[1115]],["Scopier Weapons",[1071]],["Scoped Weapons",[1170]],["Double Tap",[2010]],["Take'em Down Down Down",[3116]],["Multishot",[2055]],["Recoil",[3075]],["Armored Impact",[3049]],["Sonic Boom",[1076]],["The Boom and the Bass",[3078]],["ADAPt",[1205]],["Third Times the Harm",[3016]],["Quickstep",[2064]],["Terror",[2065]],["Marksmage",[1129,129]],["Double Time",[3036]],["Swift and Safe",[1315]],["Ethereal Weapon",[1029]],["Jeweled Bracelet",[3123]],["Sonata",[1420]],["Mind to Matter",[1056]],["Endless Decimation",[2091]],["Combusting Interest",[2128]],["Overflow",[1311]],["Jeweled Gauntlet",[1048]],["CRIMSON COBALT",[3088]],["Apex Inventor",[1002]],["Big Shot",[3018]],["Dive Bomber",[1025]],["Ice Cold",[1044,44]],["Windspeaker's Blessing",[1095]],["Urf's Champion",[1154]],["Dual Wield",[1225]],["Goliath",[1041]],["First-Aid Kit",[1037,37]],["Circle of Death",[1015]],["Lich Brain",[3094]],["Tap Dancer",[1081]],["Fey Magic",[1194,194]],["Weapon of Destiny",[3081]],["Echo Cast",[2062]],["BONK!",[2111]],["Archmage",[2087]],["Still Here",[3131]],["Gift of the Drowned",[3063]],["Eureka",[1030]],["Pressure Cooker",[2102]]];

describe('T532: an item suggested with a card is one the champion finishes with it', () => {
  it.each(CARDS)('%s', (card, ids) => {
    const need = neededItems([{ ids, name: card }]);
    expect(need.some((n) => n.soft)).toBe(true);
    for (const [id, tree] of Object.entries(AUGMENT_TREES)) {
      const row = PAIR_BUY[card]![id] ?? [];
      const b = adaptItems(buildLine(tree, [])!.items, { damage: 'mixed', frontline: false }, undefined, need, { champion: Number(id), held: [] }, ADAPT_FLEX.slots);
      for (const s of b.swaps) if (s.opt && s.why.startsWith('مع ')) expect(row, `${id} ${s.in}`).toContain(s.in);
    }
  });
});
