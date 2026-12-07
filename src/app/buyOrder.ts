import { ITEM_BASE, ITEM_TAGS } from '../ai/cardStatData.js';
import { ITEM_KIND } from '../ai/augmentTreesData.js';

/** T429 (owner 2026-12-07 «نعم، طبّقه»): the owner's buy order on the SHOWN items only, after the line was adapted.
 *  Owner rules (knowledge/قرارات-المالك.md): «Heartsteel والأغراض التي تكبر بالتراكمات تُشترى أولاً. Hubris أول غرض عادة»;
 *  «كل ساحر يبدأ بغرض مانا سحري». The tree line's own order stays the adapt priority: reordering the tree itself changed the adapted items
 *  and lost win in the app replay (knowledge/codex-claude/T429-coherence/RESULTS.md), so this runs after adaptItems and changes no item,
 *  only the order. */

/** Riot's first role "mage" and a mana user (the tree's nm flag unset), from champion-summary.json (patch 16.23), ids below 10000. */
export const MANA_MAGES: ReadonlySet<number> = new Set([1, 4, 9, 13, 30, 34, 43, 45, 50, 61, 63, 69, 74, 90, 99, 101, 103, 112, 115, 127, 134, 136, 142, 143, 161, 163, 268, 517, 518, 711, 800, 893, 910]);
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

/** Moves one item to the first non-boot place: a stacking item (by STACKING's priority); else, for a mana mage whose line leans to ability
 *  power, the first item that gives mana. Boots keep their places; every other item keeps its relative order; the item set never changes. */
export function buyOrder(items: readonly string[], champion?: number): string[] {
  const slots = items.map((n, i) => i).filter((i) => !BOOTS.test(items[i]));
  const core = slots.map((i) => items[i]);
  if (!core.length) return [...items];
  let move = stackingFirst(core);
  if (move < 0 && champion !== undefined && MANA_MAGES.has(champion)) {
    const kinds = core.map((n) => ITEM_KIND[n]);
    const ap = kinds.filter((k) => k === 'ap' || k === 'both').length, ad = kinds.filter((k) => k === 'ad' || k === 'both').length;
    if (ap > ad && !givesMana(core[0])) move = core.findIndex(givesMana);
  }
  const out = [...items];
  if (move <= 0) return out;
  const order = [core[move], ...core.slice(0, move), ...core.slice(move + 1)];
  slots.forEach((i, k) => { out[i] = order[k]; });
  return out;
}
