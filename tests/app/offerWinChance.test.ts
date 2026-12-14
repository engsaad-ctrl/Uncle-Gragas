import { describe, expect, it } from 'vitest';
import { offerWinChance, WIN_BETA } from '../../src/app/augmentTree.js';

// T463 (owner 2026-12-14 «اعتمد»): offered cards show an estimated win chance against each other.
describe('offer win chance (T463)', () => {
  it('the offer mean is 50% and each fit point moves it by the pick\'s beta', () => {
    const w = offerWinChance([{ id: 1, fit: 42 }, { id: 2, fit: 41 }, { id: 3, fit: 25 }], 0);
    const m = (42 + 41 + 25) / 3;
    expect(w.get(1)).toBeCloseTo(50 + WIN_BETA[0] * (42 - m), 6);
    expect(([...w.values()].reduce((s, v) => s + v, 0)) / 3).toBeCloseTo(50, 6);
  });
  it('keeps the order of the fits and uses the 4th pick\'s beta from 3 held cards on', () => {
    const w = offerWinChance([{ id: 1, fit: 90 }, { id: 2, fit: 60 }], 5);
    expect(w.get(1)!).toBeGreaterThan(w.get(2)!);
    expect(w.get(1)! - 50).toBeCloseTo(WIN_BETA[3] * 15, 6);
  });
  it('stays within 0-100', () => { const w = offerWinChance([{ id: 1, fit: 2000 }, { id: 2, fit: -2000 }], 1); expect(w.get(1)).toBe(100); expect(w.get(2)).toBe(0); });
});
