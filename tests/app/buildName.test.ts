import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, buildLine, buildName } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

// T517: a build named after items never names an item it does not show.
describe('the build name follows the shown items (T517)', () => {
  it('drops a missing item, keeps the rest and leaves other names alone', () => {
    expect(buildName("بلد Stormsurge وShadowflame", ["Sorcerer's Shoes", 'Void Staff', 'Shadowflame', "Rabadon's Deathcap"])).toBe('بلد Shadowflame وVoid Staff');
    expect(buildName("بلد Luden's Echo وMalignance", ["Luden's Echo", 'Malignance'])).toBe("بلد Luden's Echo وMalignance");
    expect(buildName('بلد تانك مع تعزيزاتك', ['Heartsteel'])).toBe('بلد تانك مع تعزيزاتك');
    expect(buildName('نحل متسارع', ['Heartsteel'])).toBe('نحل متسارع');
  });
  it('holds for every champion with no card and with one card', () => {
    let named = 0; const wrong: string[] = [];
    for (const [id, tree] of Object.entries(AUGMENT_TREES)) {
      const kit = CHAMPION_KITS.find((k) => k.id === Number(id));
      for (const held of [[], [Number(Object.keys(tree.a)[0])], [Number(Object.keys(tree.a)[7])]]) {
        const line = buildLine(tree, held); if (!line) continue;
        const { items } = adaptItems(line.items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, undefined, [], { champion: Number(id), held }, ADAPT_FLEX.slots);
        const name = buildName(line.name, items); if (!/^بلد [A-Za-z]/.test(name)) continue;
        named++; if (name.slice(4).split(' و').some((x) => !items.includes(x))) wrong.push(`${id} ${name}`);
      }
    }
    expect(named).toBeGreaterThan(20); expect(wrong).toEqual([]);
  }, 240_000);
});
