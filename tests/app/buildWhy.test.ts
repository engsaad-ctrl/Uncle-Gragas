import { describe, expect, it } from 'vitest';
import { buildWhy } from '../../src/app/augmentTree.js';

// T519: the win share under a build is only claimed for the build it was counted on.
const line = { name: 'x', why: 'يبنيه 17% من لاعبي البطل (4 من 5 قطع) ويفوزون 52.0%.', items: ["Sorcerer's Shoes", 'Malignance', 'Shadowflame', "Liandry's Torment", "Rabadon's Deathcap", 'Void Staff'] };
describe('the sentence under the build is true for the build shown (T519)', () => {
  it('stays when 4 of the 5 items are shown', () => {
    expect(buildWhy(line, line.items)).toBe(line.why);
    expect(buildWhy(line, [...line.items.slice(0, 5), 'Stormsurge'])).toBe(line.why);
  });
  it('names the original build and the changed items when fewer are shown', () => {
    expect(buildWhy(line, ["Sorcerer's Shoes", 'Stormsurge', 'Shadowflame', "Liandry's Torment", "Rabadon's Deathcap", 'Blackfire Torch'])).toBe('أصله بلد يبنيه 17% من لاعبي البطل (4 من 5 قطع) ويفوزون 52.0%، وتغيّر منه هنا غرضان.');
    expect(buildWhy(line, ['Stormsurge', 'Shadowflame', "Liandry's Torment", 'Lich Bane', 'Blackfire Torch'])).toContain('3 أغراض');
  });
  it('leaves sentences without a counted share alone', () => {
    expect(buildWhy({ ...line, why: 'حرج أقوى مع بقاء طويل' }, [])).toBe('حرج أقوى مع بقاء طويل');
  });
});
