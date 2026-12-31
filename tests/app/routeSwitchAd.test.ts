import { describe, expect, it } from 'vitest';
import { buildLine, isSwitched, T980, routeOfItems, ROUTE_BASE, ROUTE_SWITCH_STEP } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

// T471 V3 (owner «لا اترك المجال للبطاقات لا تحكمها»): the cards can switch the build to the ad route; the champion's own win with the
// route only vetoes that switch, it never makes one by itself. T474 (Codex review 4): the cards also rank the routes (the base never picks
// one), and a route whose template's items are not that route is not offered. Cases found on new-12h-holdout (champion id, two picks).
const switchedTo = (cid: string, held: number[], base: Partial<typeof ROUTE_BASE> = {}, step: Partial<typeof ROUTE_SWITCH_STEP> = {}) => {
  const keepB = { ...ROUTE_BASE }, keepS = { ...ROUTE_SWITCH_STEP }; Object.assign(ROUTE_BASE, base); Object.assign(ROUTE_SWITCH_STEP, step);
  try { const l = buildLine(AUGMENT_TREES[cid]!, held); return isSwitched(l) ? routeOfItems(l!.items) : undefined; }
  finally { Object.assign(ROUTE_BASE, keepB); Object.assign(ROUTE_SWITCH_STEP, keepS); }
};
describe('ad route switch led by the cards (T471 V3, T474)', () => {
  it('the cards switch Lucian and Samira to ad', () => {
    expect(switchedTo('236', [1336, 1047])).toBe('ad');
    expect(switchedTo('360', [1047, 1214])).toBe('ad');
  });
  it('the champion alone never switches: Ashe and Akali stay on their line (V2 switched them)', () => {
    T980.on = false; // this rule by itself: with T980 POWER no longer turns Ashe at all
    try { for (const [cid, held] of [['22', [3171, 3078]], ['84', [2083, 1019]]] as const) {
      expect(switchedTo(cid, [...held], { veto: false, rankCards: false })).toBe('ad');
      expect(switchedTo(cid, [...held])).toBeUndefined();
    } } finally { T980.on = true; }
  });
  it('the champion vetoes a card switch its players lose with: Kayle stays, Tristana takes on-hit', () => {
    expect(switchedTo('10', [3081, 1071], { on: false })).toBe('ad');
    expect(switchedTo('10', [3081, 1071])).toBeUndefined();
    expect(switchedTo('18', [1326, 1047], { on: false })).toBe('ad');
    expect(switchedTo('18', [1326, 1047])).toBe('onhit');
  });
  it('a template whose items are not ad is not offered as ad (Volibear: Sorcerer\'s Shoes, Hextech Gunblade, Shadowflame)', () => {
    expect(switchedTo('106', [1001, 3048], { rankCards: false }, { tplCheck: false })).toBe('ad');
    expect(switchedTo('106', [1001, 3048])).not.toBe('ad');
  });
});
