import { describe, expect, it } from 'vitest';
import { adaptItems, T976 } from '../../src/app/augmentTree.js';
// The last crit item at 100% crit: Phantom Dancer carries attack speed, so what takes its place still attacks.
const CRITICAL_RHYTHM = 1328;
const build = ["Berserker's Greaves", 'Infinity Edge', 'Blade of The Ruined King', 'Fiendhunter Bolts', "Guinsoo's Rageblade", 'Phantom Dancer'];
const run = (on: boolean) => { T976.on = on; try { return adaptItems([...build], { damage: 'physical', frontline: false }, undefined, [], { champion: 67, held: [CRITICAL_RHYTHM] }, 0, []).items; } finally { T976.on = true; } };

describe('T976', () => { it('Vayne at full crit gets no tank item for Phantom Dancer', () => { expect(run(true)).not.toContain("Jak'Sho, The Protean"); expect(run(false)).toContain("Jak'Sho, The Protean"); }); });
