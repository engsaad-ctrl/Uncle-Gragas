// T509 (owner 2026-12-16 «ايوه نزلها»): cards our games clearly rate otherwise on this champion are moved in his tree.
import { afterEach, describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { OWN_CARD } from '../../src/ai/ownCardData.js';
import { fitOffer, shownParts, OWN } from '../../src/app/augmentTree.js';

describe('card corrections from our games', () => {
  afterEach(() => { OWN.on = true; });
  it('every row belongs to a champion with a tree and moves by whole points', () => {
    for (const [c, row] of Object.entries(OWN_CARD)) {
      expect(AUGMENT_TREES[c], c).toBeDefined();
      for (const pts of Object.values(row)) { expect(Number.isFinite(pts)).toBe(true); expect(pts).not.toBe(0); }
    }
  });
  it('the card drops by exactly its points, with the reason and a parts line that still adds up', () => {
    const [c, row] = Object.entries(OWN_CARD)[0], [id, pts] = Object.entries(row)[0], tree = AUGMENT_TREES[c];
    const on = fitOffer(tree, [Number(id)])[0];
    OWN.on = false;
    const off = fitOffer(tree, [Number(id)])[0];
    expect(on.fit - off.fit).toBeCloseTo(pts, 6);
    expect(on.because).toContain('ضعيف على بطلك في مبارياتنا.');
    expect(off.because).not.toContain('ضعيف على بطلك في مبارياتنا.');
    expect(on.parts.reduce((s, p) => s + p.n, 0)).toBeCloseTo(on.fit, 6);
    expect(shownParts(on.parts).total).toBe(Math.max(0, Math.min(100, Math.round(on.fit))));
  });
  it('a card outside the list keeps its fit', () => {
    const c = Object.keys(OWN_CARD)[0], tree = AUGMENT_TREES[c], id = Number(Object.keys(tree.a).find((x) => OWN_CARD[c][x] === undefined));
    const on = fitOffer(tree, [id])[0].fit;
    OWN.on = false;
    expect(fitOffer(tree, [id])[0].fit).toBe(on);
  });
});

it('a raised card says so (Ezreal, Upgrade Stormsurge)', () => {
  const [id, pts] = Object.entries(OWN_CARD['81']).find(([, p]) => p > 0)!;
  const f = fitOffer(AUGMENT_TREES['81'], [Number(id)])[0];
  expect(pts).toBeGreaterThan(0);
  expect(f.because).toContain('قوي على بطلك في مبارياتنا.');
});
