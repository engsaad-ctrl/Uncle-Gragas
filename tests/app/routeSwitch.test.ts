import { describe, expect, it } from 'vitest';
import { adaptItems, buildLine, isSwitched, lineTitle, routeAlt, routePoints, routeSwitch, strictRoute, ROUTE_SWITCH_STEP } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

// T459/T462 (owner 2026-12-14): the first card sets the build route for any champion, the next cards follow it. Ben D0ver's Lillia:
// Titan's Resolve (1001), Escape Plan (1333), Apex Inventor (1002), Blue Barrier (3051); he built tank and won.
const routes = (cid: string, held: number[]) => { const t = AUGMENT_TREES[cid]!; const l = buildLine(t, held)!; const a = routeAlt(t, held, l);
  return { main: strictRoute(l.items), switched: isSwitched(l), alt: a ? strictRoute(a.items) : undefined }; };
describe('the first card sets the build route (T459/T462)', () => {
  it('no card: Lillia keeps her AP line', () => expect(routes('876', [])).toEqual({ main: 'ap', switched: false, alt: undefined }));
  it('Ben\'s picks, every prefix: tank offered from the first card, the main build from the third', () => {
    expect(routes('876', [1001])).toEqual({ main: 'ap', switched: false, alt: 'tank' });
    expect(routes('876', [1001, 1333])).toEqual({ main: 'ap', switched: false, alt: 'tank' });
    expect(routes('876', [1001, 1333, 1002])).toEqual({ main: 'tank', switched: true, alt: undefined });
    expect(routes('876', [1001, 1333, 1002, 3051])).toEqual({ main: 'tank', switched: true, alt: undefined });
    expect(lineTitle(AUGMENT_TREES['876']!, [1001, 1333, 1002])).toBe('بلد تعزيزاتك');
  });
  it('the switched build keeps its route through the item swaps (Lillia, Master Yi)', () => {
    for (const [cid, held, me] of [['876', [1001, 1333, 1002, 3051], { damage: 'magic', frontline: false }], ['11', [1324], { damage: 'physical', frontline: false }]] as const) {
      const l = buildLine(AUGMENT_TREES[cid]!, [...held])!; const r = adaptItems(l.items, me, undefined, [], { champion: Number(cid), held: [...held] }, 0);
      expect(strictRoute(r.items)).toBe('tank');
    }
  });
  it('a granted Pentakill (3176) is not the first pick', () => {
    expect(routes('876', [3176, 1001])).toEqual(routes('876', [1001]));
    expect(routePoints('876', [3176, 1001], 'tank')).toBe(routePoints('876', [1001], 'tank'));
  });
  it('the path is decided pick by pick: a later card does not jump to a route that never led (Twisted Fate)', () => {
    expect(routes('4', [1036]).main).toBe('onhit'); expect(routes('4', [1036, 1077]).main).toBe('onhit');
  });
  it('no alternative while the cards point away from it (Lillia Titan\'s Resolve then Jeweled Gauntlet 1156)', () => expect(routes('876', [1001, 1156]).alt).toBeUndefined());
  it('only measured routes switch (AP switches lost on held-out games)', () => expect(ROUTE_SWITCH_STEP.routes).not.toContain('ap'));
  it('a card with no data changes nothing', () => { expect(routeSwitch(AUGMENT_TREES['876']!, [99999])).toBeUndefined(); expect(routeAlt(AUGMENT_TREES['876']!, [99999])).toBeUndefined(); });
  it('line names are unique per champion (Codex T460 P1-3)', () => {
    for (const t of Object.values(AUGMENT_TREES)) expect(new Set(t.lines.map((l) => l[0])).size).toBe(t.lines.length);
  });
});
