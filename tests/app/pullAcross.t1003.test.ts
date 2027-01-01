// T1003: what the holders of a card buy may cross from attack damage to ability power only when this champion's own numbers do not speak against it.
import { afterEach, describe, expect, it } from 'vitest';
import { adaptItems, ADAPT_FLEX, buildLine, neededItems, T1003 } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

const shown = (champion: number, held: number[]): string[] => {
  const kit = CHAMPION_KITS.find((k) => k.id === champion)!, line = buildLine(AUGMENT_TREES[champion]!, held)!;
  return adaptItems(line.items, { damage: kit.damage ?? 'mixed', frontline: !!kit.traits?.includes('frontline') }, undefined, neededItems(held.map((id) => ({ ids: [id], name: '' }))), { champion, held }, ADAPT_FLEX.slots).items;
};
const BRACELET = 3123;
afterEach(() => { T1003.on = true; });
describe('T1003 a card pull across damage kinds', () => {
  it('Ezreal with Jeweled Bracelet keeps an attack build without Rabadon\'s', () => {
    expect(shown(81, [BRACELET])).not.toContain("Rabadon's Deathcap");
    T1003.on = false; expect(shown(81, [BRACELET])).toContain("Rabadon's Deathcap");
  });
  it('Gangplank with Jeweled Bracelet keeps his attack build without Malignance', () => { expect(shown(41, [BRACELET])).not.toContain('Malignance'); });
  it('ADAPt still brings a mage its attack damage item', () => { const adapt = Object.keys(AUGMENT_TREES[112]!.a).map(Number).find((id) => shown(112, [id]).includes('Manamune')); expect(adapt).toBeDefined(); });
});
