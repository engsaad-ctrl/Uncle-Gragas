import { describe, expect, it } from 'vitest';
import { ADAPT_FLEX, adaptItems, boughtFirst, buildLine, lineForOwned, placeOwned, shopName, strictRoute } from '../../src/app/augmentTree.js';
import { AUGMENT_TREES, ITEM_GROUPS } from '../../src/ai/augmentTreesData.js';
import { ITEM_WIN } from '../../src/ai/itemWinData.js';
import { CHAMPION_KITS } from '../../src/ai/championKits.js';

// T515 (owner 2026-12-17): the shown build completes what he already bought.
const build = (champion: number, held: number[], owned: string[], follow = true) => {
  const tree = AUGMENT_TREES[String(champion)]!, line = buildLine(tree, held)!, kit = CHAMPION_KITS.find((k) => k.id === champion);
  return adaptItems((follow ? lineForOwned(tree, line, owned) : line).items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, undefined, [], { champion, held }, ADAPT_FLEX.slots, owned);
};
// The Tear items may stand together: players buy the second once the first is charged (stored games: Seraph's Embrace + Fimbulwinter).
const clash = (a: string, b: string) => ITEM_GROUPS.some((g) => !g.includes('Manamune') && g.includes(a) && g.includes(b));
const boots = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity/;

describe('the build completes the bought items (T515)', () => {
  it('every champion, with none to four bought items: all kept, six different items, no clash', () => {
    let seed = 515; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const bad: string[] = []; let n = 0;
    for (const id of Object.keys(AUGMENT_TREES)) {
      const tree = AUGMENT_TREES[id]!, list = ITEM_WIN[id]?.in ?? [], cards = Object.keys(tree.a).map(Number);
      if (!list.length || !cards.length) continue;
      for (let k = 0; k < 12; k++) {
        const held = [...Array(k % 4)].map(() => cards[Math.floor(rnd() * cards.length)]!), own: string[] = [];
        for (let t = 0; t < 12 && own.length < k % 5; t++) { const it = list[Math.floor(rnd() * list.length)]!; if (!own.includes(it) && !own.some((x) => shopName(x) === shopName(it) || clash(shopName(x), shopName(it)) || (boots.test(x) && boots.test(it)))) own.push(it); }
        const r = build(Number(id), [...new Set(held)], own); n++;
        const before = build(Number(id), [...new Set(held)], []);
        const why = own.some((x) => !r.items.map(shopName).includes(shopName(x))) ? 'lost' : new Set(r.items).size !== r.items.length ? 'twice' : r.items.length !== before.items.length ? 'size'
          : r.items.some((x, i) => r.items.some((y, j) => j > i && clash(x, y))) ? 'clash' : '';
        if (why) bad.push(`${id} ${why} [${held}] own ${own.join(', ')} => ${r.items.join(', ')}`);
      }
    }
    console.log('cases', n, 'bad', bad.length, bad.slice(0, 12));
    expect(n).toBeGreaterThan(1500); expect(bad).toEqual([]);
  }, 240_000);
  it('nothing bought changes nothing', () => {
    for (const id of Object.keys(AUGMENT_TREES)) { const t = AUGMENT_TREES[id]!, l = buildLine(t, [])!; expect(lineForOwned(t, l, [])).toBe(l); }
    const out = ['A', 'B']; expect(placeOwned(out, [], 1, new Set())).toEqual([]); expect(out).toEqual(['A', 'B']);
  });
  it("a held card's own item is never replaced", () => {
    const out = ["Sorcerer's Shoes", "Rabadon's Deathcap", "Zhonya's Hourglass"];
    placeOwned(out, ['Shadowflame', 'Stormsurge'], 1, new Set(["Rabadon's Deathcap", "Zhonya's Hourglass"]));
    expect(out).toEqual(["Sorcerer's Shoes", "Rabadon's Deathcap", "Zhonya's Hourglass"]);
  });
  it('a swap never turns a build into another route, and every item has the name the shop sells', () => {
    for (const id of Object.keys(AUGMENT_TREES)) for (const card of Object.keys(AUGMENT_TREES[id]!.a).map(Number).filter((_, i) => i % 9 === 0)) {
      const base = strictRoute(buildLine(AUGMENT_TREES[id]!, [card])!.items), items = build(Number(id), [card], []).items;
      const now = strictRoute(items.map((n) => (n === 'Whispering Circlet' ? 'Diadem of Songs' : n)));
      if (base && now) expect(now, id + ' ' + card + ': ' + items.join(', ')).toBe(base);
      expect(items.filter((n) => shopName(n) !== n)).toEqual([]);
    }
  }, 240_000);
  it('examples', () => {
    for (const [c, held, own] of [[236, [1041], ["Bloodthirster", 'Mortal Reminder']], [1, [], ['Morellonomicon']], [22, [], ['Blade of The Ruined King', "Guinsoo's Rageblade"]], [145, [], ["Nashor's Tooth", "Rabadon's Deathcap"]]] as [number, number[], string[]][])
      console.log(c, own.join(' + '), '\n  before', build(c, held, []).items.join(', '), '\n  after ', boughtFirst(build(c, held, own).items, own).join(', '));
  });
});
