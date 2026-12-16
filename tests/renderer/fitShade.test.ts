import { describe, expect, it } from 'vitest';
import { fitShade } from '../../src/renderer/format.js';

describe('T503 the faint shade of the fit bar', () => {
  it('covers the stretch between the fit before the cards and the fit now', () => {
    expect(fitShade(75, 55)).toEqual({ from: 55, width: 20, rose: true });
    expect(fitShade(45, 70)).toEqual({ from: 45, width: 25, rose: false });
  });
  it('shows nothing when the fit did not move or there is nothing to compare', () => {
    expect(fitShade(60, 60)).toBeUndefined();
    expect(fitShade(60.4, 59.6)).toBeUndefined();
    expect(fitShade(60)).toBeUndefined();
    expect(fitShade(60, NaN)).toBeUndefined();
  });
  it('stays inside the bar', () => {
    expect(fitShade(100, -20)).toEqual({ from: 0, width: 100, rose: true });
    expect(fitShade(130, 90)).toEqual({ from: 90, width: 10, rose: true });
  });
});
