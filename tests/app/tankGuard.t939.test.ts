import { describe, expect, it } from 'vitest';
import { ALT_CHAMPS, ALT_ITEMS } from '../../src/ai/altTreeData.js';
import { winItems } from '../../src/app/augmentTree.js';

const champ = (n: string) => Number(Object.keys(ALT_CHAMPS).find((k) => ALT_CHAMPS[k]!.n === n));
const count = (b: string[], t: string) => b.slice(1).filter((x) => ALT_ITEMS[x]?.includes(t)).length;
// T939: the item tables taught by role groups put Phantom Dancer on Thresh, Fiendhunter Bolts on Nasus and took Malphite's only magic-resist item
describe('T939: win swaps on tanks', () => {
  it('no lone crit item on Thresh or Nasus', () => {
    const line = ["Mercury's Treads", "Jak'Sho, The Protean", "Warmog's Armor", 'Force of Nature', 'Kaenic Rookern', 'Unending Despair'];
    for (const n of ['Thresh', 'Nasus']) expect(count(winItems(line, champ(n), []).items, 'crit'), n).toBe(0);
  });
});
