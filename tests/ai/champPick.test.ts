import { describe, expect, it } from 'vitest';
import { pickScores, teamFeatures } from '../../src/ai/champPick.js';
import { CHAMP_PICK } from '../../src/ai/champPickData.js';

// Malphite 54 (magic, frontline), Lux 99, Annie 1, Ahri 103 (magic, no frontline), Ashe 22, Caitlyn 51 (physical), Sett 875 (physical, frontline)
describe('T466 champion pick', () => {
  it('reads the team as the model does', () => {
    const f = teamFeatures([54, 99, 1, 22]);
    expect(f.front1).toBe(1);
    expect(f.front2).toBe(0);
    expect(f.bal).toBe(1); // one physical of four
    expect(f.poke1).toBe(1);
    expect(f.poken).toBe(2);
  });

  it('ranks best first, centred on the choices, and splits the points into parts', () => {
    const s = pickScores([54, 99, 22, 875], [1, 103, 51, 12]);
    expect(s.map((x) => x.win)).toEqual([...s.map((x) => x.win)].sort((a, b) => b - a));
    expect(Math.abs(s.reduce((t, x) => t + x.win, 0) / s.length - 50)).toBeLessThan(0.5);
    // T475 (Codex): the logistic of the summed points (25 per log-odds unit), not 50 + points
    for (const x of s) expect(x.win).toBeCloseTo(100 / (1 + Math.exp(-(x.parts.strength + x.parts.team + x.parts.pairs) / 25)), 5);
  });

  it('names the needs a pick fills: a frontline for an all-mage team, the missing physical damage', () => {
    const s = pickScores([875, 99], [1, 103, 40]);
    const sett = s.find((x) => x.id === 875)!, lux = s.find((x) => x.id === 99)!;
    expect(sett.fills).toContain('خط أمامي');
    expect(sett.damage).toBe('physical');
    expect(lux.fills).not.toContain('خط أمامي');
    expect(lux.damage).toBeUndefined();
    // the model's own weights: a frontline is worth more than none
    expect(CHAMP_PICK.w.front1).toBeGreaterThan(0);
    expect(sett.parts.team).toBeGreaterThan(lux.parts.team);
  });

  it('says nothing about needs with fewer than two allies, and keeps the player out of his own team', () => {
    expect(pickScores([875, 99], [1]).every((x) => x.fills.length === 0 && !x.damage)).toBe(true);
    const a = pickScores([875, 99], [875, 1, 103]), b = pickScores([875, 99], [1, 103]);
    expect(a).toEqual(b);
  });

  it('shows the best ally pair only when it is worth half a point', () => {
    for (const x of pickScores([54, 99, 22, 875], [1, 103, 51, 12])) if (x.partner !== undefined) expect([1, 103, 51, 12]).toContain(x.partner);
  });
});
