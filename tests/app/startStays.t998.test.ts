// T998: where our games and an outside source agree, a card does not turn the start to another build type; the owner's cases stay
import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { START_STAYS } from '../../src/ai/startStaysData.js';
import { ALT_CARD_AT, ALT_CARDS } from '../../src/ai/altTreeData.js';
import { adaptItems, buildLine, lineRoute, START_ROUTE, T998 } from '../../src/app/augmentTree.js';
const id = (n: string, champ: string) => Number(Object.keys(ALT_CARD_AT).filter((i) => ALT_CARDS[ALT_CARD_AT[i]!]!.n === n).sort((a, b) => Number(!!AUGMENT_TREES[champ]!.a[b]) - Number(!!AUGMENT_TREES[champ]!.a[a]))[0]);
const route = (champ: string, ...cards: string[]) => lineRoute(buildLine(AUGMENT_TREES[champ]!, cards.map((c) => id(c, champ)))!.items);
describe('T998 start stays', () => {
  it('Sona and Malphite keep their start with a card both sources say not to follow, also beside a neutral card', () => {
    expect(route('37', 'Eureka')).toBe('supp'); expect(route('54', 'Mystic Punch')).toBe('tank'); expect(route('37', 'Eureka', 'Goldrend')).toBe('supp');
  });
  it('the evidence is about one card: a second card with a direction brings the whole hand back, in his order (Codex)', () => {
    const off = (f: () => unknown) => { START_ROUTE.stays = false; try { return f(); } finally { START_ROUTE.stays = true; } };
    for (const [c, a] of [['37', ['Eureka', 'Witchful Thinking']], ['5', ['Clown College', 'Tank Engine']], ['5', ['Tank Engine', 'Clown College']], ['35', ['Vulnerability', 'Jeweled Gauntlet']]] as const) expect(route(c, ...a), a.join()).toBe(off(() => route(c, ...a)));
  });
  it('a card that lives on a stat the start has none of still turns it (Katarina + Eureka)', () => {
    expect(START_STAYS['55']).not.toContain(id('Eureka', '55')); expect(route('55', 'Eureka')).toBe('ap');
  });
  it('Shaco starts AP, and a crit item card still turns him (T372)', () => {
    expect(route('35')).toBe('ap'); expect(route('35', 'Upgrade Collector')).toBe('crit');
    START_ROUTE.on = false; try { expect(route('35')).toBe('crit'); } finally { START_ROUTE.on = true; }
  });
  it("the owner's Kayle (case 24, on-hit) and damage Milio are not in the table", () => {
    expect(START_STAYS['10']).toBeUndefined(); expect(START_STAYS['902']).toBeUndefined();
    const held = ['Phenomenal Evil', 'Double Tap', 'Zealot', 'Mystic Punch'].map((c) => id(c, '10'));
    const items = adaptItems(buildLine(AUGMENT_TREES['10']!, held)!.items, { damage: 'magic', frontline: false }, undefined, [], { champion: 10, held }, 3, []).items;
    expect(items.slice(0, 4)).toContain('Blade of The Ruined King');
  });
  it('a card that names nothing does not move Aatrox between a tank line and a damage line after a card that does', () => {
    const line = (...c: string[]) => buildLine(AUGMENT_TREES['266']!, c.map((x) => id(x, '266')))!.name;
    expect(line('Firebrand', 'Goldrend')).toBe(line('Firebrand'));
    T998.second = false; try { expect(line('Firebrand', 'Goldrend')).not.toBe(line('Firebrand')); } finally { T998.second = true; }
  });
});
