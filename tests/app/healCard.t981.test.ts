import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ALT_CARD_AT, ALT_CARDS } from '../../src/ai/altTreeData.js';
import { ITEM_TAGS } from '../../src/ai/cardStatData.js';
import { buildLine, T981 } from '../../src/app/augmentTree.js';

const id = (n: string) => Number(Object.keys(ALT_CARD_AT).find((i) => ALT_CARDS[ALT_CARD_AT[i]!]!.n === n));
const heals = (champ: number, card: string) => buildLine(AUGMENT_TREES[String(champ)]!, [id(card)])!.items.filter((n) => ITEM_TAGS[n]?.hsp).length;
const TARIC = 44;
describe('T981: a card that lives on healing allies keeps the healing items', () => {
  it('Taric', () => { for (const c of ['Enchanting Butterflies', 'Circle of Death', 'Spirit Bomb']) expect(heals(TARIC, c), c).toBeGreaterThan(0); });
  it('off = as before', () => { T981.on = false; try { expect(heals(TARIC, 'Enchanting Butterflies')).toBe(0); } finally { T981.on = true; } });
});
