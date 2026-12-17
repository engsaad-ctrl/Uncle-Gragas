import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, buildLine } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

const magicTeam = { tanks: 0, cc: 0, magic: 4, healers: 0 };
const shown = (id: number, me: { damage: string; frontline: boolean }) => adaptItems(buildLine(AUGMENT_TREES[String(id)], [])!.items, me, magicTeam, [], { champion: id, held: [] }, ADAPT_FLEX.slots).swaps.filter((s) => s.why === 'ضد السحر:').map((s) => s.in);

describe('T531: an item against the enemy team is one his players buy against such a team', () => {
  it('Miss Fortune gets no anti-magic item, her players add none', () => {
    expect(shown(21, { damage: 'physical', frontline: false })).toEqual([]);
  });
  it('Malphite gets one his players add', () => {
    for (const i of shown(54, { damage: 'magic', frontline: true })) expect(['Kaenic Rookern', 'Hollow Radiance']).toContain(i);
  });
});
