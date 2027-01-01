import { ITEM_BASE, ITEM_TAGS } from '../ai/cardStatData.js';
import { ITEM_KIND } from '../ai/augmentTreesData.js';
import { FIRST_BUY } from '../ai/firstBuyData.js';
import { SECOND_BUY } from '../ai/secondBuyData.js';
import { THIRD_BUY } from '../ai/thirdBuyData.js';

/** T429 (owner 2026-12-07 «نعم، طبّقه»): the owner's buy order on the SHOWN items only, after the line was adapted.
 *  Owner rules (knowledge/قرارات-المالك.md): «Heartsteel والأغراض التي تكبر بالتراكمات تُشترى أولاً. Hubris أول غرض عادة»;
 *  «كل ساحر يبدأ بغرض مانا سحري». The tree line's own order stays the adapt priority: reordering the tree itself changed the adapted items
 *  and lost win in the app replay (knowledge/codex-claude/T429-coherence/RESULTS.md), so this runs after adaptItems and changes no item,
 *  only the order. */

/** Riot's first role "mage" and a mana user (the tree's nm flag unset), from champion-summary.json (patch 16.23), ids below 10000. */
// T440: plus Morgana, Zilean and Seraphine (first role support), whom the owner counts as mages (2026-11-04 «نعم، أدخلهم»).
// T1003: plus LeBlanc, Kassadin, Elise and Nidalee: Riot files them as assassin then mage, and 72 to 82% of their players finish a magic mana item first
// (the other assassin mages do not: Evelynn 33%, Fizz 34%, Ekko 29%).
export const MANA_MAGES: ReadonlySet<number> = new Set([7, 38, 60, 76, 25, 26, 147, 1, 4,9, 13, 30, 34, 43, 45, 50, 61, 63, 69, 74, 90, 99, 101, 103, 112, 115, 127, 134, 136, 142, 143, 161, 163, 268, 517, 518, 711, 800, 893, 910]);
/** Items that grow for good with stacks or time (game text, patch 16.23), in priority order when a line holds several: Heartsteel (max
 *  Health per proc), Hubris (the owner named it first), Rod of Ages (every 60 s, the timer starts when it is complete), Yun Tal Wildarrows
 *  (crit for good), then the Tear items under any of their names (max Mana per charge; their Tear component stacks on its own, so a timer
 *  item completes first: Codex review 3). Glory items lose stacks on death and stay out. */
export const STACKING: readonly string[] = ['Heartsteel', 'Hubris', 'Rod of Ages', 'Yun Tal Wildarrows', "Archangel's Staff", "Seraph's Embrace", 'Manamune', 'Muramana', "Winter's Approach", 'Fimbulwinter', 'Whispering Circlet', 'Diadem of Songs'];
/** The stacking item that goes first: the one highest in STACKING's priority; -1 when none. */
export const stackingFirst = (core: readonly string[]): number => {
  let best = -1;
  core.forEach((n, i) => { const p = STACKING.indexOf(n); if (p >= 0 && (best < 0 || p < STACKING.indexOf(core[best]))) best = i; });
  return best;
};
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const givesMana = (n: string) => ((ITEM_TAGS[n] ?? ITEM_TAGS[ITEM_BASE[n] ?? n])?.mana ?? 0) > 0;

/** T436 (owner 2026-12-09): Weapon of Destiny (3081) turns the first legendary into the weapon. As the first item, these gained most
 *  with it on all three game halves (knowledge/codex-claude/T436-weapon-of-destiny/RESULTS.md), in this priority. Only when it is the FIRST
 *  card held (what was measured, and the first legendary is still to buy); the owner's stacking items keep their first place (Codex review). */
export const WEAPON_OF_DESTINY = 3081;
export const DESTINY_FIRST: readonly string[] = ["Lord Dominik's Regards", 'Blade of The Ruined King', 'Endless Hunger', 'Hubris'];
/** Taken as the 2nd or 3rd card (owner 2026-12-09: the first item is already bought, change the 2nd): as the 2nd item these gained most
 *  with it on all three halves. Runaan's bolts hit up to 3 champions, so more deaths count for the weapon. */
export const DESTINY_SECOND: readonly string[] = ["Runaan's Hurricane", 'Infinity Edge'];

/** T1004, the owner's words (knowledge/قرارات-المالك.md). Karthus with Ethereal Weapon («مو شرط لكارثس بس اي تشامبيون»): a mage whose abilities apply on-hit
 *  effects starts with mana, then takes an item that is a hit and ability power at once. Sivir («اذا كان الاول فالافضل اسينسريفر يكون الاول»): Skilled Sniper as
 *  the FIRST card makes Essence Reaver her first item; taken later, her build goes on as it was. */
export const ETHEREAL_WEAPON = 1029, SKILLED_SNIPER = 1113, SIVIR = 15, ADAPT = 1205;
export const HIT_AP: readonly string[] = ['Lich Bane', 'Dusk and Dawn', "Nashor's Tooth"];
export const sniperSivir = (champion: number | undefined, held: readonly number[]): boolean => champion === SIVIR && held[0] === SKILLED_SNIPER;
/** T1008: the cards without Weapon of Destiny's order, each of the others in its place. The live screen used to drop every card once the weapon's item was bought or two
 *  legendaries were held, so Ethereal Weapon and Skilled Sniper lost their order in the middle of the match. */
export const withoutDestiny = (held: readonly number[]): number[] => held.map((h) => (h === WEAPON_OF_DESTINY ? 0 : h));
export const isMage = (champion: number | undefined): boolean => champion !== undefined && MANA_MAGES.has(champion);
const apBuild = (core: readonly string[]): boolean => core.filter((n) => ITEM_KIND[n] === 'ap').length > core.filter((n) => ITEM_KIND[n] === 'ad').length;

/** T533: the item his players start with leads when at least FIRST_MIN per cent start with it and FIRST_LEAD times as many as with ours. */
export const FIRST_MIN = 10, FIRST_LEAD = 1.5;

const THIRD_ID = new Map(THIRD_BUY.i.map((n, i) => [n, i]));
/** T535: what his players with three finished items have next to these two, in per cent; nothing when too few have both. */
const thirdShare = (champion: number | undefined, a: string, b: string): ((n: string) => number) | undefined => {
  const x = THIRD_ID.get(a), y = THIRD_ID.get(b); if (x === undefined || y === undefined) return undefined;
  const row = THIRD_BUY.c[String(champion)]?.[`${Math.min(x, y)}.${Math.max(x, y)}`]; if (!row) return undefined;
  return (n) => { const i = THIRD_ID.get(n); for (let k = 0; k < row.length; k += 2) if (row[k] === i) return row[k + 1]!; return 0; };
};
/** The item at place `at` gives way to a later one his players clearly have more at that point (FIRST_MIN, FIRST_LEAD). */
const leadAt = (order: string[], at: number, share: (n: string) => number): void => {
  if (order.length < at + 2) return;
  const best = order.reduce((b, n, i) => (i >= at && share(n) > share(order[b]!) ? i : b), at);
  if (best > at && share(order[best]!) >= FIRST_MIN && share(order[best]!) >= FIRST_LEAD * share(order[at]!)) order.splice(at, 0, ...order.splice(best, 1));
};

/** Moves one item to the first non-boot place: a stacking item (by STACKING's priority); else, with Weapon of Destiny as the first card, the first
 *  DESTINY_FIRST item shown (in its order); else, for a mana mage whose line leans to ability power, the first item that gives mana. With Weapon of Destiny as the 2nd or 3rd card, a DESTINY_SECOND item then takes the 2nd place. Boots keep their places; every other item keeps its relative order; the item set never changes. */
/** T441 (Codex A4, Senna): with Weapon of Destiny as the 2nd or 3rd card, the legendary already bought (firstOwned) keeps the first place
 *  when the shown line holds it, so the DESTINY_SECOND item goes after it, as the late rule means. */
export function buyOrder(items: readonly string[], champion?: number, held: readonly number[] = [], firstOwned?: string, bought: readonly string[] = []): string[] {
  const slots = items.map((n, i) => i).filter((i) => !BOOTS.test(items[i]));
  const core = slots.map((i) => items[i]);
  if (!core.length) return [...items];
  let move = stackingFirst(core);
  if (move < 0 && held[0] === WEAPON_OF_DESTINY) move = DESTINY_FIRST.map((n) => core.indexOf(n)).find((i) => i >= 0) ?? -1;
  if (move < 0 && champion !== undefined && MANA_MAGES.has(champion)) {
    const kinds = core.map((n) => ITEM_KIND[n]);
    const ap = kinds.filter((k) => k === 'ap' || k === 'both').length, ad = kinds.filter((k) => k === 'ad' || k === 'both').length;
    if (ap > ad && !givesMana(core[0])) move = core.findIndex(givesMana);
  }
  // T533: after the owner's rules, the item his players finish first. A stacking item and a Weapon of Destiny item keep the first place; a
  // mage still starts with mana, with the mana item his players start with. It must lead clearly, else the line's order stays.
  // T1010: once Weapon of Destiny's own item is bought (its card is out, withoutDestiny), what players start with says nothing about the next one.
  if ((move < 0 || (stackingFirst(core) < 0 && held[0] !== WEAPON_OF_DESTINY)) && !(held[0] === 0 && bought.length > 0)) {
    const row = FIRST_BUY[String(champion)], share = (n: string) => row?.[n] ?? 0, from = Math.max(move, 0), mana = MANA_MAGES.has(champion ?? -1) && givesMana(core[from]!);
    const best = core.reduce((b, n, i) => ((!mana || givesMana(n)) && share(n) > share(core[b]!) ? i : b), from);
    if (share(core[best]!) >= FIRST_MIN && share(core[best]!) >= FIRST_LEAD * share(core[from]!)) move = best;
  }
  const sniper = sniperSivir(champion, held) ? core.indexOf('Essence Reaver') : -1;
  if (sniper >= 0) move = sniper;
  const out = [...items];
  const order = move > 0 ? [core[move], ...core.slice(0, move), ...core.slice(move + 1)] : [...core];
  // T535: what he already bought leads, so each place is chosen next to the items he really has. A first item set by the owner's rules
  // (stacking, mana, Weapon of Destiny) that he has not bought yet stays the next one.
  const ruled = sniper >= 0 || stackingFirst(core) >= 0 || held[0] === WEAPON_OF_DESTINY || (MANA_MAGES.has(champion ?? -1) && givesMana(order[0]!)) ? order[0] : undefined;
  const mineFirst = () => { const mine = order.filter((n) => bought.includes(n)); order.splice(0, order.length, ...mine, ...order.filter((n) => !mine.includes(n))); return mine.length; };
  const have = mineFirst(), free = (at: number) => have <= at && order[at] !== ruled;
  const strikeAt = held.includes(ETHEREAL_WEAPON) && apBuild(core) ? order.indexOf(HIT_AP.find((n) => order.includes(n)) ?? '') : -1; // HIT_AP is in his order: Lich Bane first
  const strike = strikeAt >= 0 ? order[strikeAt] : undefined; // T1008: it stays the next one to buy, whatever he has already
  const late = held[1] === WEAPON_OF_DESTINY || held[2] === WEAPON_OF_DESTINY;
  // T1010: a second place a rule gives away (a strike item, Weapon of Destiny's) is not filled from his players first: that item landed on the third place and left it again after the purchase.
  const given = strikeAt > 0 || (late && DESTINY_SECOND.some((n) => order.indexOf(n) >= 1));
  // T534: the second place goes to the item his players have next to this first one, under the same two limits
  const rows = SECOND_BUY[String(champion)], next = rows?.[order[0]!] ?? rows?.['-'];
  if (next && order.length > 2 && free(1) && !given) leadAt(order, 1, (n) => next[n] ?? 0);
  // Weapon of Destiny as the 2nd or 3rd card: the first item stays; the first DESTINY_SECOND item shown after it moves to the 2nd place.
  if (late) {
    const own = firstOwned !== undefined ? order.indexOf(firstOwned) : -1;
    if (own > 0) order.unshift(...order.splice(own, 1));
    const second = DESTINY_SECOND.map((n) => order.indexOf(n)).find((i) => i >= 1) ?? -1;
    if (second > 1) order.splice(1, 0, ...order.splice(second, 1));
  }
  const hit = strike === undefined ? -1 : order.indexOf(strike);
  if (hit > 1) order.splice(1, 0, ...order.splice(hit, 1));
  // T535: the third place, next to the first two
  mineFirst();
  const third = order.length > 3 && free(2) && order[2] !== strike ? thirdShare(champion, order[0]!, order[1]!) : undefined;
  if (third) leadAt(order, 2, third);
  slots.forEach((i, k) => { out[i] = order[k]; });
  return out;
}
