import { CARD_CRIT, ITEM_TAGS } from '../ai/cardStatData.js';
import { ADAPT, ETHEREAL_WEAPON, HIT_AP, isMage, MANA_MAGES, sniperSivir } from './buyOrder.js';
import { FIRST_BUY } from '../ai/firstBuyData.js';
import { FOE_SUSTAIN } from '../ai/foeSustainData.js';
import { AUGMENT_TAGS } from '../ai/augmentTags.js';
import { CARD_ITEM_PAIRS } from '../ai/cardItemPairsData.js';
import { CHAMPION_PAIRS, TARGET_PAIRS } from '../ai/targetPairsData.js';
import { ENEMY_CARDS } from '../ai/enemyCardData.js';
import { ALLY_CARDS } from '../ai/allyCardData.js';
import { ABILITY_FIT, AUGMENT_CRIT, AUGMENT_TREES, CHOSEN_ABILITY, DIRECTION_ALL, DIRECTION_TWIN, ITEM_CRIT, ITEM_GROUPS, ITEM_KIND, CARD_KIND, MANA_CARDS, CRIT_SCALE } from '../ai/augmentTreesData.js';
import { DESTINY_STRONG, DESTINY_WEAK } from '../ai/destinyItemsData.js';
import { LINE_STRENGTH, type LineStrength } from '../ai/lineStrengthData.js';
import { AUG_LINKS, CARD_STRENGTH } from '../ai/augmentWeightData.js';
import { REASONED_LINKS } from '../ai/reasonedLinkData.js';
import { TOP_PLAYER_LINKS } from '../ai/topPlayerLinkData.js';
import { ALT_LINKS } from '../ai/altLinkData.js';
import { altBuild, altFit, altSimShift, altTeam, type AltTeams, type AltCounter, type FoeNeed, ALT_COUNTER } from './altTree.js';
import { ALT_CARDS, ALT_CARD_AT, ALT_CHAMPS, ALT_CRIT_AMP, ALT_ITEMS, ALT_PEN_PCT } from '../ai/altTreeData.js';
import { DISTANCE_ITEMS } from '../ai/distanceItemsData.js';
import { SITE_CARD } from '../ai/siteCardData.js';
import { OWN_CARD } from '../ai/ownCardData.js';
import { ITEM_WIN } from '../ai/itemWinData.js';
import { RARE_ITEMS } from '../ai/rareItemsData.js';
import { CARD_RARE_ITEMS } from '../ai/cardRareItemsData.js';
import { NEED_BUY } from '../ai/needBuyData.js';
import { COUNTER_BUY } from '../ai/counterBuyData.js';
import { PAIR_BUY } from '../ai/pairBuyData.js';
import { CARD_ITEM_WIN } from '../ai/cardItemWinData.js';
import { CARD_PULL, PULL_GROUP } from '../ai/cardPullData.js';
import { ROUTE_SWITCH } from '../ai/routeSwitchData.js';
import { START_STAYS } from '../ai/startStaysData.js';
import { BOOTS_WIN } from '../ai/bootsWinData.js';
import { LINK_NAME } from '../ai/linkWhyData.js';
import { ITEM_ROUTE, STRONG_CARD, STRONG_MAIN, type StrongRoute } from '../ai/strongCardData.js';
import { BOOT_KIND, statItems } from './statItems.js';
import { CARD_UNUSED, championUnused } from '../ai/unusedItemsData.js';
// The augment tree (owner 2026-11-26): one fit score per card for each champion, drawn from the principles in knowledge/tree-trial/,
// and the fit changes with every augment already taken: base score + line following + specific "after" rules.
// Percentages are fit percentages over the offered cards (softmax), not win chances.

/** One champion's tree in compact form: lines [name, why, items], cards id → [score, why, line indexes], after [held, boost, delta, why]. */
export interface CompactTree {
  lines: [string, string, string[]][];
  a: Record<string, [number, string, number[]]>;
  after: [number, number, number, string][];
  /** Per card, how many of its holders' finished items matched each line best (knowledge/tree-trial/line-table.mjs). */
  lt?: Record<string, number[]>;
  /** Set when the champion has no mana (T293). */
  nm?: 1;
  /** Cards whose condition this champion's abilities cannot meet (T301). */
  nc?: number[];
  /** T418 direction (owner 2026-12-05 «نتبعك دائماً», «نحتاج وزن يكون فيه بطاقات بديله بس قريبه للبلد المختار», «اعتمد»): learned
   *  from even-id games (knowledge/codex-claude/T418-hidden-lines/add-direction-weights.mjs). Kinds are indexes into DIRECTION_KINDS.
   *  b: the champion's share of each build kind; c: card id → [kind, contribution] (the card's log-lift for the kind, its positive part
   *  times how much the card's own numbers point to that kind); l: one line per kind [name, why, items, kind]; tk: the kind of each tree
   *  line; top: the champion's most common kind. */
  hx?: { b: number[]; c: Record<string, [number, number][]>; l: [string, string, string[], number][]; tk: number[]; top: number };
}
export type TreeBundle = Record<string, CompactTree>;

/** Each held card in a line raises the line's other cards by this much (up to 3 held per line). */
export const LINE_STEP = 10; // T269: halfway from 6 to the 15 creator picks preferred (owner «طبّقه بنصف القوة»)
/** Once a line holds 2+ cards, a card from another line drops by this much. A card in no line (gold, anvils, pure utility, traps)
 *  is exempt on purpose: it never belonged to a line, and FIT_T was fitted with this exemption (knowledge/tree-trial/fit.mjs). */
export const OFF_LINE = 3; // T269: halfway from 6 to 0
/** Weight of the after rules' deltas (T269: halfway from 1 to the learned 1.5). */
export const AFTER_WEIGHT = 1.25;
/** Softmax temperature fitted on creator offers (knowledge/tree-trial/win-test-plan.md, addendum 2). */
export const FIT_T = 36;

export interface TreeFit {
  id: number;
  /** The card's base score in this champion's tree (50 when the tree has no row for it). */
  base: number;
  fit: number;
  /** Share among the offered cards, 0–100. */
  pct: number;
  why?: string;
  /** Reasons of the "after" rules that moved this card, given what is held. */
  because: string[];
  /** Names of the build lines this card serves. */
  lines: string[];
  /** T404 (owner 2026-12-04 «اضف نقاط التوفق والعقوبات بالنقص»): the fit as its terms, the tree's base first; zero terms left out. Their sum is `fit`. */
  parts: FitPart[];
}
/** One term of a card's fit: its points (negative = a penalty) and what it is, in Arabic. */
export interface FitPart { n: number; t: string }

/** The enemy team as the tree reads it (owner 2026-11-27 «قواعد من النص بوزن صغير»): how many of the five are frontline tanks and how many
 *  rely on crowd control, from their kits. */
export interface EnemyCounts { tanks: number; cc: number; magic?: number; healers?: number; /** T791: strong healing and shielding on the team in points (FOE_SUSTAIN), and how many dive or deal physical damage. */ heal?: number; shield?: number; dive?: number; physical?: number; /** T337: the same counts for his 4 teammates. */ allies?: EnemyCounts }
export const enemyCounts = (kits: readonly { id: number; traits: string[]; relies: string[] }[], foes: number[]): EnemyCounts => {
  const of = foes.map((id) => kits.find((k) => k.id === id)).filter((k): k is NonNullable<typeof k> => !!k);
  return { tanks: of.filter((k) => k.traits.includes('frontline')).length, cc: of.filter((k) => k.relies.includes('crowd_control')).length, magic: of.filter((k) => (k as { damage?: string }).damage === 'magic').length, healers: of.filter((k) => k.relies.includes('healing')).length,
    heal: of.reduce((t, k) => t + (FOE_SUSTAIN[String(k.id)]?.[0] ?? 0), 0), shield: of.reduce((t, k) => t + (FOE_SUSTAIN[String(k.id)]?.[1] ?? 0), 0), dive: of.filter((k) => k.traits.includes('dive') || ALT_CHAMPS[String(k.id)]?.roles[0] === 'assassin').length, physical: of.filter((k) => (k as { damage?: string }).damage === 'physical').length };
};
/** Text-read card classes (knowledge/tree-trial/measure/enemy-classes.mjs, hand-checked): with 3+ such enemies each class gets ENEMY_STEP.
 *  A small weight by the owner's choice: the games show enemy effects are small (measure/enemy-rules.mjs), so this is an assumption to measure. */
export const ENEMY_STEP = 5;
// T336 (owner 2026-11-30 «نعم، طبّقها»): the hand-made tank list (3 of 13 confirmed by our games, Upgrade Stormsurge reversed) is replaced
// by lists measured on our games for tanky, magic-heavy and healing enemy teams (src/ai/enemyCardData.ts, knowledge/standout/
// enemy-card-scan.mjs): +ENEMY_STEP for a card measured stronger, -ENEMY_STEP for one measured weaker. The crowd-control rule stays by hand.
const ENEMY_RULES: { feat: keyof EnemyCounts; min: number; ids: Set<number>; sign: 1 | -1; why: string }[] = [
  { feat: 'tanks', min: 3, ids: new Set(ENEMY_CARDS.tanks.up), sign: 1, why: 'قوي ضد المدرّعين.' },
  { feat: 'tanks', min: 3, ids: new Set(ENEMY_CARDS.tanks.down), sign: -1, why: 'ضعيف ضد المدرّعين.' },
  { feat: 'magic', min: 3, ids: new Set(ENEMY_CARDS.magic.up), sign: 1, why: 'قوي ضد السحر.' },
  { feat: 'magic', min: 3, ids: new Set(ENEMY_CARDS.magic.down), sign: -1, why: 'ضعيف ضد السحر.' },
  { feat: 'healers', min: 2, ids: new Set(ENEMY_CARDS.healers.up), sign: 1, why: 'قوي ضد المعالجين.' },
  { feat: 'healers', min: 2, ids: new Set(ENEMY_CARDS.healers.down), sign: -1, why: 'ضعيف ضد المعالجين.' },
  { feat: 'cc', min: 3, ids: new Set([112, 305, 1001, 1112, 1305]), sign: 1, why: 'مفيد ضد التحكّم.' },
];
// T337 (owner 2026-11-30 «نعم، أضفها»): the same measure over his 4 teammates (knowledge/standout/ally-card-scan.txt, src/ai/allyCardData.ts).
// The team fills what it lacks: with tanky teammates tank cards are weaker; with magic teammates AD and crit cards are stronger.
// Thresholds over 4 teammates (an assumption, not tuned): 2+ tanks, 3+ magic, 2+ healers.
const ALLY_RULES: typeof ENEMY_RULES = [
  { feat: 'tanks', min: 2, ids: new Set(ALLY_CARDS.tanks.up), sign: 1, why: 'قوي مع فريقك.' },
  { feat: 'tanks', min: 2, ids: new Set(ALLY_CARDS.tanks.down), sign: -1, why: 'ضعيف مع فريقك.' },
  { feat: 'magic', min: 3, ids: new Set(ALLY_CARDS.magic.up), sign: 1, why: 'قوي مع فريقك.' },
  { feat: 'magic', min: 3, ids: new Set(ALLY_CARDS.magic.down), sign: -1, why: 'ضعيف مع فريقك.' },
  { feat: 'healers', min: 2, ids: new Set(ALLY_CARDS.healers.up), sign: 1, why: 'قوي مع فريقك.' },
  { feat: 'healers', min: 2, ids: new Set(ALLY_CARDS.healers.down), sign: -1, why: 'ضعيف مع فريقك.' },
];
const teamRules = (enemy: EnemyCounts | undefined, id: number) => !enemy ? [] : [
  ...ENEMY_RULES.filter((r) => (enemy[r.feat] as number | undefined ?? 0) >= r.min && r.ids.has(id)),
  ...(enemy.allies ? ALLY_RULES.filter((r) => (enemy.allies![r.feat] as number | undefined ?? 0) >= r.min && r.ids.has(id)) : []),
];

/** T270 (owner «طبّقها وانشر»): each stat the offered card gives that a held card also gives (style tags, src/ai/augmentTags.ts), up to 3,
 *  adds STAT_STEP: stacking one stat. Chosen on 881 creator rounds; on 118 unseen rounds top-1 60% -> 61%. */
export const STAT_STEP = 6;
const STAT_AR: Record<string, string> = { ap: 'AP', ad: 'AD', attackspeed: 'سرعة الهجوم', haste: 'تسريع المهارات', crit: 'الضربة الحرجة', health: 'الصحة', tank: 'التحمّل', onhit: 'تأثير عند الضرب', mana: 'المانا', lethality: 'الفتك' };
const stylesOf = (id: number) => (AUGMENT_TAGS[id]?.tags ?? []).filter((t) => t.startsWith('style:')).map((t) => t.slice(6));

/** Owner 2026-11-27 «نعم، أصلحها»: crit chance stops at 100%. The build line's crit items (25% each) plus the held cards' crit (their text)
 *  is what he will have; the part of an offered card's crit above 100% is lost, CRIT_CAP_STEP per 25 points, and it no longer counts as
 *  stacking crit. Champions whose kit changes crit (Yasuo, Yone) are not modelled.
 *  Owner 2026-12-23 «ايوه نزّله»: in Mayhem the crit over 100% is not lost whole: each 1% gives 0.75 adaptive force (League wiki, in the mode since
 *  V25.24), about two thirds of its gold value, so the step is 4, not 10. Not confirmed on the current patch (knowledge/sources/lol-wiki/RULES.md). */
export const CRIT_CAP_STEP = 4;
// Item crit comes from the game item text (ITEM_CRIT, made by bundle-trees.mjs), not a hand list.
const critOf = (id: number) => AUGMENT_CRIT[String(id)] ?? 0;
/** T998: one crit count for the card number, the spill step and the quest slot: twin ids once, and doubled on Yasuo and Yone (their passive). */
const critTimes = (champion: number | string | undefined): number => (ALT_CHAMPS[String(champion)]?.kc?.x2 ? 2 : 1);
const critTotal = (champion: number | string | undefined, items: readonly string[], held: readonly number[]): number =>
  (items.reduce((s, i) => s + (ITEM_CRIT[i] ?? 0), 0) + [...new Set(held.map(oneId))].reduce((s, h) => s + critOf(h), 0)) * critTimes(champion);
export const critHeld = (tree: CompactTree, held: number[], shown?: readonly string[]) => critTotal(champOf(tree), shown ?? buildLine(tree, held)?.items ?? [], held);

/** Owner 2026-11-27 «اضف نسبة توافق مع كل ابلتي»: Mayhem picks Q, W or E for a chosen-ability card on every offer. With the key he reads
 *  on the card, its fit drops by up to ABILITY_STEP below the champion's best key for that card (ABILITY_FIT from his ability sheet). */
export const ABILITY_STEP = 20;
export type AbilityKey3 = 'Q' | 'W' | 'E';
export const isChosenAbility = (id: number) => CHOSEN_ABILITY[String(id)] !== undefined;
export function abilityShift(champion: number | undefined, id: number, key: AbilityKey3 | undefined): number {
  const kind = CHOSEN_ABILITY[String(id)], w = champion === undefined ? undefined : ABILITY_FIT[String(champion)]?.[kind ?? 'd'];
  if (!kind || !key || !w) return 0;
  const best = Math.max(...w);
  return best > 0 ? ABILITY_STEP * (w[['Q', 'W', 'E'].indexOf(key)] / best - 1) : 0;
}
export interface AbilityPick { champion?: number; keys: Partial<Record<number, AbilityKey3>> }

/** Owner 2026-11-27 (Shyvana's AP build offered Blunt Force at 61): once his cards point to a build, a card of the other damage kind
 *  (only AD styles on an AP build, only AP styles on an AD build) loses KIND_STEP. Build kind: 3+ items of one kind and at most 1 of the
 *  other (ITEM_KIND from the game item text); card kind from its own ratios (CARD_KIND, T293). */
export const KIND_STEP = 8; // 980 creator rounds: 8 keeps 64.5%, 15 gives 64.3%, 25 gives 64.2%
/** T340 (owner 2026-12-01 «نعم، طبّقها»): the wrong-kind step grows with each held card of the build's kind, up to this many. */
export const KIND_CAP = 3;
const AD_STYLES = ['ad', 'attackspeed', 'crit', 'lethality', 'onhit'];
/** T340: a card's damage kind. CARD_KIND (its own ratios) wins; without it, its style tags: AD styles and no ap → 'ad', ap and no AD
 *  style → 'ap', both or neither → no kind. */
export function cardKind(id: number): 'ap' | 'ad' | null {
  const own = CARD_KIND[String(id)];
  if (own === 'ap' || own === 'ad') return own;
  const st = stylesOf(id), ap = st.includes('ap'), ad = st.some((s) => AD_STYLES.includes(s));
  return ad && !ap ? 'ad' : ap && !ad ? 'ap' : null;
}
const ONHIT_AP_ITEMS = ["Nashor's Tooth", "Guinsoo's Rageblade", "Wit's End"];
/** T340 review: on an AP line with an on-hit AP item, a card that is AD only through attackspeed/onhit tags (derived, no ad, crit or
 *  lethality) fits the build, so it is not wrong-kind (AP Twitch keeps his line on purpose). */
export const onHitFits = (lineItems: string[], id: number) =>
  lineItems.some((n) => ONHIT_AP_ITEMS.includes(n)) && !CARD_KIND[String(id)] && !stylesOf(id).some((s) => s === 'ad' || s === 'crit' || s === 'lethality');
/** T293: a card whose effect is a share of mana gives nothing to a champion without mana. Measured on 980 creator rounds. */
export const NO_MANA_STEP = 30;
const manaCards = new Set(MANA_CARDS);
/** T294: a card whose effect grows with crit chance already held (Twin Fire, Crit 'n Cast) is weak while the build and cards give none. */
export const NO_CRIT_STEP = 15; // 980 creator rounds: 0, 15, 20, 30 keep 64.5%; 5 and 10 give 64.4%
const critScale = new Set(CRIT_SCALE);
/** T301: a card whose condition the champion's abilities cannot meet (Terrain'd without terrain, ally heals without one). */
export const NO_COND_STEP = 20; // 980 creator rounds: 0 gives 64.6%, 10 to 40 give 64.8%
/** T343 (owner 2026-12-01 «نعم، طبّقهما»): Weapon of Destiny has no kind; it does as well as the item it becomes (owner «مربوطه بالايتم»).
 *  With a card held, +DESTINY_STEP when the line's items hold a STRONG Destiny item, -DESTINY_STEP when they hold none but a WEAK one,
 *  else 0 (mage items measured no different from WoD's own average). Lists: src/ai/destinyItemsData.ts (T341 kind-scan, generated). */
export const DESTINY_STEP = 8;
export const WEAPON_OF_DESTINY = 3081;
const destinyStrong = new Set(DESTINY_STRONG), destinyWeak = new Set(DESTINY_WEAK);
export function destinyShift(lineItems: string[]): { step: number; item?: string } {
  const strong = lineItems.find((n) => destinyStrong.has(n)); if (strong) return { step: DESTINY_STEP, item: strong };
  const weak = lineItems.find((n) => destinyWeak.has(n)); return weak ? { step: -DESTINY_STEP, item: weak } : { step: 0 };
}
export function buildKind(items: string[]): 'ap' | 'ad' | null {
  const k = items.map((n) => ITEM_KIND[n]); const ap = k.filter((x) => x === 'ap' || x === 'both').length, ad = k.filter((x) => x === 'ad' || x === 'both').length;
  return ap >= 3 && ad <= 1 ? 'ap' : ad >= 3 && ap <= 1 ? 'ad' : null;
}

/** Owner 2026-12-03 «الاعتماد اكثر على التعزيزات وتقليل نقاط الشخصية»: a champion-free augment part added to the fit. strength: weight of the
 *  card's own win points (CARD_STRENGTH); link: weight of its links in win points with each held card (AUG_LINKS), so a held Jeweled Gauntlet
 *  raises its partners on any champion. Values chosen in knowledge/aug-item-trial-2026-12-03/aug-weight-calibrate.mjs (mutable for that).
 *  T395 (owner 2026-12-03 «التعزيزات المرتبطه ببعض تعادل اهميه البطل», «انتقل لوزن 13»): 4,2 -> 13,6, the augment part's spread now about
 *  equals the champion tree's. On 19,648 unseen NA 16.23 games: fit-win r 0.0686 -> 0.0736 (gain over tree [0.0077, 0.0098] -> [0.0113,
 *  0.0162]); creator agreement 59.0% -> 52.6% (owner's rule: wins before matching creators). Tables rebuilt on 120,480 games. */
export const AUG_WEIGHTS = { strength: 13, link: 6 };
/** T548 (owner 2026-12-22 «ايوه ركّبه»): a link read from the card texts says two cards combine, not by how much, so it adds at most this; a conflict keeps
 *  its size. 93,023 held-out games: winners-losers gap 11.18 -> 11.33 (+0.07 to +0.23). */
export const TEXT_LINK_CAP = 6;
/** T545 (owner 2026-12-19 «حطها خيارين بالاعدادات الشجرة الاساسية والشجرة البديلة»): the settings' choice of tree. The alternate tree takes the
 *  links between cards from the card texts alone (ALT_LINKS) in place of every link made from games: the three tables below and the champion's
 *  own pair rows (tree.after). Owner the same day «ابي الشجرة شاملة الشخصية والاغراض»: when chosen, the card numbers (fitOffer) and the item
 *  build (buildLine) come whole from src/app/altTree.ts, and nothing made from games is added. Off by default. */
let altTree = false;
export const setAltTree = (on: boolean): void => { altTree = on; };
/** The two teams of the current match, for the alternate build (rule 8: the enemy changes defence and penetration only). */
let altFoes: AltTeams | undefined;
export const setAltFoes = (teams: AltTeams | undefined): void => { altFoes = teams; };
export const altTreeOn = (): boolean => altTree;
/* Owner 2026-12-22 «ايوه اعتمد» (one tree): the main tree keeps its numbers and its build (829,608 games: players close to its build won 0.75
 * points more than those far from it, the alternate's 0.43), and takes the card-to-card links the alternate tree reads from the texts. */
let altChampByTree: Map<CompactTree, number> | undefined;
/** The champion a tree belongs to (the alternate tree reads the champion's kit, not the tree's rows). */
const championOf = (tree: CompactTree): number | undefined => (altChampByTree ??= new Map(Object.entries(AUGMENT_TREES).map(([id, t]) => [t, Number(id)]))).get(tree);
/** The alternate tree's numbers for an offer, in fitOffer's shape. */
function altOffer(tree: CompactTree, offered: number[], held: number[], enemy?: EnemyCounts, ability?: AbilityPick): TreeFit[] {
  const champion = championOf(tree);
  // T557: on a first offer, among the cards the simulator knows, its order replaces the text's; it moves the champion's part of the number.
  const sim = altSimShift(champion, offered, held, ability?.keys);
  const rows = offered.map((id): TreeFit => {
    const a = altFit(champion, id, held, ability?.keys[id]), team = a.dead ? [] : altTeam(id, enemy);
    // a moved card shows exactly its place number: the champion part takes what is left after the other parts. Its words stay the TEXTS' judgement
    // of the card on this champion (a.champion), never the card's place among the offered ones.
    const mine = a.dead || !sim.has(id) ? a.champion : Math.max(0, Math.min(100, a.fit + sim.get(id)!)) - 50 - a.crit - a.link - (a.ahead ?? 0);
    const linkName = a.linked.map((h) => LINK_NAME[String(h)]).find((w) => !!w);
    const parts: FitPart[] = [{ n: 50, t: 'أساس الشجرة لبطلك' }, { n: mine, t: a.dead ? 'شرطها لا تحققه مهارات بطلك' : a.champion < 0 ? 'لا تناسب مهارات بطلك' : 'تناسب مهارات بطلك' }, { n: a.crit, t: 'ضربة حرجة فوق 100% تضيع' }, { n: a.link, t: 'يرتبط بتعزيز عندك' }, { n: a.ahead ?? 0, t: a.aheadNote ?? 'اتجاه بلدك' }, { n: team.reduce((s, r) => s + r.n, 0), t: 'تشكيلة الفريقين' }].filter((x, i) => i === 0 || x.n !== 0);
    return { id, base: 50, parts, fit: parts.reduce((s, p) => s + p.n, 0), pct: 0, because: [...(a.note ? [a.note + '.'] : []), ...(a.aheadNote ? [a.aheadNote + '.'] : []), ...team.map((r) => r.t + '.'), ...(a.link > 0 ? [linkName ? `يتركب مع ${linkName}.` : 'يتركب مع بطاقة عندك.'] : [])], lines: [] };
  });
  if (!rows.length) return rows;
  const top = Math.max(...rows.map((r) => r.fit));
  const e = rows.map((r) => Math.exp((r.fit - top) / FIT_T));
  const z = e.reduce((s, v) => s + v, 0);
  rows.forEach((r, i) => { r.pct = Math.round((100 * e[i]) / z); });
  return rows.sort((x, y) => y.fit - x.fit);
}
/** Owner 12-20 (Olaf: Soul Siphon's crit fell to 70%, Upgrade Collector's item hard to find): the alternate tree's builds, shown as built. Its
 *  rule is reasoning from the texts only, so the shown step adds no win-measured swaps to them: it keeps a held card's items and what he bought. */
const ALT_BUILT = new WeakSet<string[]>();
/** T791: the answers to the enemy team in an alternate build, the most pressing first, and its line without them. */
const ALT_ANSWERS = new WeakMap<readonly string[], { counters: AltCounter[]; plain: string }>();
/** T791: what the items brought in for the enemy team answer, as the build's one line. */
const FOE_WORD: Record<FoeNeed, string> = { tanks: 'للتانكات', heal: 'للهيل', shield: 'للشيلدات', dive: 'للي يدخلون عليك', magic: 'للضرر السحري' };
const answersLine = (c: AltCounter[] | undefined): string | undefined => { const L = (c ?? []).filter((x) => !x.had); return L.length ? `ضد فريقهم: ${L.map((x) => `${x.item} ${FOE_WORD[x.need]}`).join('، ')}.` : undefined; };
/** The alternate tree's items as a line. */
const altLineView = (tree: CompactTree, held: number[]): LineView | undefined => altLineFor(championOf(tree), held);
function altLineFor(champion: number | undefined, held: number[]): LineView | undefined {
  const b = altBuild(champion, held, altFoes);
  if (!b) return undefined;
  ALT_BUILT.add(b.items);
  const plain = b.noDefence ? 'ضرر كامل بلا دفاع.' : 'كل غرض له بطاقة أو مهارة تستفيد منه.';
  if (b.counters?.length) ALT_ANSWERS.set(b.items, { counters: b.counters, plain });
  const name = (b.tank ? 'بلد تانك' : b.side === 'AP' ? 'بلد سحر' : 'بلد هجوم') + (held.length ? ' مع تعزيزاتك' : '');
  return { name, why: answersLine(b.counters) ?? plain, items: b.items };
}
/** Points the champion-free part gives an offered card, and the held cards it links to. */
export function augmentPart(id: number, held: number[]): { strength: number; link: number; linked: number[] } {
  const strength = AUG_WEIGHTS.strength * (CARD_STRENGTH[String(id)] ?? 0);
  // one entry per partner card with all its twin ids, so holding two twins of one partner counts it once
  const linked = (altTree ? ALT_LINKS[String(id)] ?? [] : [...(AUG_LINKS[String(id)] ?? []), ...(REASONED_LINKS[String(id)] ?? []), ...(TOP_PLAYER_LINKS[String(id)] ?? [])]).flatMap(([ids, v]) => { const h = ids.find((x) => held.includes(x)); return h === undefined ? [] : [[h, v] as const]; });
  return { strength, link: AUG_WEIGHTS.link * linked.reduce((s, [, v]) => s + v, 0), linked: linked.map(([h]) => h) };
}

/** T396 (owner 2026-12-03 «نعم، ابدأ»: the websites in the app): the sites' champion x card win points (src/ai/siteCardData.ts: arammeta,
 *  aramhex, mayhemmeta; above the champion's average card, shrunk) times SITE_WEIGHT, added to the fit. Weight chosen in
 *  knowledge/aug-item-trial-2026-12-03/site-weight-calibrate.mjs (mutable for that). Weight 30: on 19,648 unseen NA 16.23 games (tables made
 *  without them) fit-win r 0.0736 -> 0.0890, gain [0.0134, 0.0173] (flat from 30 to 50); on 3,979 newer NA games 0.0796 -> 0.0986 [0.0141,
 *  0.0248]. Creator agreement 53.3% -> 50.4% (1,404 rounds; owner's rule: wins before matching creators). The sites are snapshots
 *  (16.21-16.23): regenerate siteCardData.ts when the patch moves. */
export const SITE_WEIGHTS = { card: 30 };
/** T399 (owner 2026-12-04 «اصلحها», Zwag's Karthus: the tree put Arcane Axiom first by its reason, card strength -23 and sites -42 put it
 *  last): the two win-rate tables together move a card by at most this many points, so the tree's reasoned score leads and the data adjusts
 *  it (owner rule: thinking decides, data tests). Links between held cards (AUG_LINKS) are not capped. Mutable for the calibration.
 *  Cap 20 = the smallest that met the gate declared before measuring (knowledge/codex-claude/T399-stats-cap/DECLARED.md,
 *  knowledge/aug-item-trial-2026-12-03/cap-calibrate.mjs): Zwag's Arcane Axiom first; fit-win r keeps half the tables' gain
 *  (19,199 unseen NA games, test-clean tables: no cap 0.0890, cap 0 0.0580, cap 20 0.0753; 3,979 newer NA games: 0.0986, 0.0584, 0.0790);
 *  creator agreement 50.4% -> 55.6% (1,404 rounds). */
export const STATS_CAP = { points: 20, scale: 60 };
/** T998: 78% of the picks sat at the cap, so a card worth +1.8 win points and one worth +4.7 got the same 20. The limit stays (thinking decides, tables adjust);
 *  the way to it is now gradual. scale 0 = the old hard cap. */
export const statsPoints = (raw: number): number => (!Number.isFinite(STATS_CAP.points) ? raw : STATS_CAP.scale > 0 ? STATS_CAP.points * Math.tanh(raw / STATS_CAP.scale) : Math.max(-STATS_CAP.points, Math.min(STATS_CAP.points, raw)));
/** T396: the sites' reason texts. They come last in `because`; a board that shows one reason skips them for the tree's own why. */
export const SITE_WHY = { up: 'قوي على بطلك في المواقع.', down: 'ضعيف على بطلك في المواقع.' } as const;
export const isSiteWhy = (s: string) => s === SITE_WHY.up || s === SITE_WHY.down;
/** T396: the champion id of each bundled tree, so fitOffer (which gets the tree) finds the sites' row. */
const champByTree = new Map<CompactTree, string>();
let champReady = false;
export const sitePoints = (tree: CompactTree, id: number): number => {
  if (!champReady) { for (const [c, t] of Object.entries(AUGMENT_TREES)) champByTree.set(t, c); champReady = true; }
  const c = champByTree.get(tree);
  return c === undefined ? 0 : SITE_CARD[c]?.[String(id)] ?? 0;
};

/** T509 (owner 2026-12-16 «ايوه نزلها»): points for a card that clearly wins less (two cards: more) on this champion in our games while the tree
 *  stood on the other side (src/ai/ownCardData.ts). Outside STATS_CAP on purpose; links can still lift it. */
export const OWN = { on: true };
export const ownPoints = (tree: CompactTree, id: number): number => {
  if (!OWN.on) return 0;
  sitePoints(tree, id); // fills champByTree
  const c = champByTree.get(tree);
  return c === undefined ? 0 : OWN_CARD[c]?.[String(id)] ?? 0;
};

/** shown: the build the screen shows (after the held cards' items and swaps); Weapon of Destiny reads it (review 2026-12-14: the raw line
 *  named Death's Dance while Olaf's shown build had none). Without it the followed line's items are used. */
export function fitOffer(tree: CompactTree, offered: number[], held: number[] = [], enemy?: EnemyCounts, ability?: AbilityPick, shown?: string[]): TreeFit[] {
  if (altTree) return altOffer(tree, offered, held, enemy, ability);
  // the tree's own line and the direction are found once (buildLine would find the tree's line again)
  const dir = dirCards(tree, held); // T980: the cards that may turn the build
  const def = held.length ? defaultLine(tree, dir) : undefined;
  const hid = held.length ? hiddenIndex(tree, dir, def) : -1;
  const treeFollowed = hid >= 0 ? hiddenAt(tree, hid) : def;
  // T462 (self-review): the penalties follow the line actually shown, so after a route switch (T459) the switched build, not the old line
  const switched = held.length ? routeSwitch(tree, dir, treeFollowed) : undefined, followed = switched ?? treeFollowed;
  // T462 (owner: the first card sets the build route): how much each offered card adds to the best build route its cards point to
  const baseRoute: string | undefined = treeFollowed ? lineRoute(treeFollowed.items) : lineRoute(tree.lines[0]?.[2] ?? []);
  const champ = (() => { if (!champReady) { for (const [c, t] of Object.entries(AUGMENT_TREES)) champByTree.set(t, c); champReady = true; } return champByTree.get(tree); })();
  const routeValue = (h: number[]): [number, string | undefined] => { let best: [number, string | undefined] = [0, undefined]; if (champ === undefined || !h.length) return best;
    const b = baseRoute ? routePoints(champ, h, baseRoute) : 0;
    for (const r of ROUTE_SWITCH_STEP.routes) { if (r === baseRoute || !ROUTE_SWITCH.tpl[`${champ}|${r}`]) continue; const g = routePoints(champ, h, r) - b; if (g > best[0]) best = [g, r]; }
    return best; };
  const routeNow = ROUTE_FIT.w ? routeValue(held)[0] : 0;
  const lineItems = followed?.items ?? [];
  const kindNow = held.length ? buildKind(lineItems) : null;
  const linesOf = (id: number) => tree.a[id]?.[2] ?? [];
  // T346 (owner 2026-12-01 «نعم، طبّقه»): the followed line's index, for the wrong-kind step below (membership as LINE_STEP reads it).
  const followedIdx = followed ? tree.lines.findIndex((l) => l[0] === followed.name) : -1;
  // T418: when a direction line leads, the cards that point to it complete it like a tree line's cards and are never wrong-kind.
  // A card is of the direction line when it leans toward the line's kind (a card close to the chosen build, not only the exact one).
  // Review 2026-12-14 (Nunu: AP cards got +20 for the AP direction line under a tank switch): after a route switch the direction line
  // is no longer shown, so no card completes it.
  const hk = hid >= 0 && !switched ? tree.hx!.l[hid][3] : -1;
  const inHidden = (id: number) => hk >= 0 && leanOf(tree, id).some(([k, v]) => k === hk && v > 0);
  const hiddenHeld = hid >= 0 ? new Set(held.filter(inHidden).map(oneId)).size : 0;
  // (a direction line copied from a tree line keeps that line's name, so followedIdx still finds the tree line and its cards)
  const inFollowed = (id: number) => (followedIdx >= 0 && linesOf(id).includes(followedIdx)) || inHidden(id);
  const have = critHeld(tree, held, shown), critX = critTimes(champ);
  const heldPerLine = new Map<number, number>();
  // (a card held under two twin ids counts once per line: Codex T420 re-review P2)
  const seenCard = new Set<number>();
  for (const h of held) { if (seenCard.has(oneId(h))) continue; seenCard.add(oneId(h)); for (const l of linesOf(h)) heldPerLine.set(l, (heldPerLine.get(l) ?? 0) + 1); }
  const committed = [...heldPerLine.values()].some((n) => n >= 2);
  // T340: -KIND_STEP per held card, at least 1 once the build has a kind, at most KIND_CAP: -8, -16, -24. T346: the held cards counted are
  // those in the followed line (the tree's own AP lines hold crit/on-hit cards whose tags read AD), not those whose card kind is the build's.
  // (a card held under two twin ids counts once: Codex re-review P2)
  // (a switched build is no tree line: every held pick led to it, so each counts, as in T340)
  const kindSteps = kindNow ? Math.min(KIND_CAP, Math.max(1, switched ? pickCount(held) : new Set(held.filter(inFollowed).map(oneId)).size)) : 0;
  const destiny = held.length ? destinyShift(shown ?? lineItems) : { step: 0 }; // T343: only once a card is held (a line is followed)
  const rows = offered.map((id) => {
    const row = tree.a[id];
    const base = row?.[0] ?? 50;
    const mine = linesOf(id);
    // T418 (Codex review P2): a card of the direction line gets the larger of its tree-line steps and the direction-line step (never both),
    // and never the off-line drop.
    const treeLine = mine.reduce((s, l) => s + LINE_STEP * Math.min(3, heldPerLine.get(l) ?? 0), 0);
    const line = inHidden(id) ? Math.max(treeLine, LINE_STEP * Math.min(3, hiddenHeld)) : treeLine;
    const off = !inHidden(id) && committed && mine.length && !mine.some((l) => heldPerLine.has(l)) ? -OFF_LINE : 0;
    const rules = altTree ? [] : tree.after.filter(([h, b]) => b === id && held.includes(h));
    const after = AFTER_WEIGHT * rules.reduce((s, r) => s + r[2], 0);
    const heldStyles = new Set(held.flatMap(stylesOf));
    const lost = Math.min(critOf(id), Math.max(0, have + critOf(id) * critX - 100) / critX);
    const shared = stylesOf(id).filter((st) => heldStyles.has(st) && !(st === 'crit' && lost > 0)).slice(0, 3);
    const foes = teamRules(enemy, id);
    const cap = (CRIT_CAP_STEP * lost) / 25;
    const key = ability?.keys[id], shift = abilityShift(ability?.champion, id, key);
    // T346: a card of the followed line is never wrong-kind (Jeweled Gauntlet in Miss Fortune's AP line); the T340 on-hit exemption stays.
    const ck = cardKind(id), wrongKind = !!kindNow && !!ck && ck !== kindNow && !inFollowed(id) && !(kindNow === 'ap' && onHitFits(lineItems, id)), noMana = !!tree.nm && manaCards.has(id), noCrit = have === 0 && critScale.has(id), noCond = !!tree.nc?.includes(id);
    const dest = id === WEAPON_OF_DESTINY ? destiny : { step: 0 };
    const aug = augmentPart(id, held);
    const sp = sitePoints(tree, id), site = SITE_WEIGHTS.card * sp; // T396
    // T399: the win-rate tables (card strength + sites) adjust the tree's reasoned score but never move it by more than STATS_CAP.
    const stats = statsPoints(aug.strength + site);
    // T399 (Codex review P2): a table's reason is shown only when the capped move it fed points the same way (no "wins more" on a card the cap left at zero or pushed down)
    const siteWhy = SITE_WEIGHTS.card > 0 && sp >= 1.5 && stats > 0 ? [SITE_WHY.up] : SITE_WEIGHTS.card > 0 && sp <= -1.5 && stats < 0 ? [SITE_WHY.down] : [];
    const own = ownPoints(tree, id); // T509
    const cs = CARD_STRENGTH[String(id)] ?? 0;
    // Owner 2026-12-05 «ابي كلمات مختصرة»: just the held card it goes with.
    const linkName = aug.linked.map((h) => LINK_NAME[String(h)]).find((w) => !!w);
    // Owner 2026-12-22 «ايوه طبق» (Jinx holding Typhoon: Double Tap 28, «تركب تايفون مع دبل تاب»): a link the alternate tree reads from the card
    // texts counts in the number, at the alternate tree's own link points (6 per link point, crit share kept), for each held card the main
    // tree has no link or pair row with. Measured once before (T547, 186k fresh games): winners-losers gap 11.46 -> 11.28; the owner chose it.
    const pubLinked = new Set([...aug.linked, ...rules.map((r) => r[0])]);
    const free = champ === undefined ? [] : held.filter((h) => !pubLinked.has(h));
    const altLink = free.length ? altFit(Number(champ), id, free, key) : undefined;
    const textLink = altLink && !altLink.dead ? Math.min(TEXT_LINK_CAP, altLink.link) : 0;
    const altLinkName = textLink > 0 ? altLink!.linked.map((h) => LINK_NAME[String(h)]).find((w) => !!w && w !== linkName) : undefined;
    const augWhy = [...(aug.link > 0 ? [linkName ? `يتركب مع ${linkName}.` : 'يتركب مع بطاقة عندك.'] : []), ...(altLinkName ? [`يتركب مع ${altLinkName}.`] : []), ...(AUG_WEIGHTS.strength > 0 && cs >= 1 && stats > 0 ? ['قوي عمومًا.'] : AUG_WEIGHTS.strength > 0 && cs <= -1 && stats < 0 ? ['ضعيف عمومًا.'] : [])]; // T395: 1 win point (was 4 fit points at weight 4)
    const destWhy = dest.step > 0 ? [`سلاح القدر يقوى مع غرض في خطك: ${dest.item}.`] : dest.step < 0 ? ['خطك بلا غرض يناسب سلاح القدر.'] : [];
    const [rv, rr] = ROUTE_FIT.w ? routeValue([...held, id]) : [0, undefined];
    const routeIn = rv >= ROUTE_SWITCH_STEP.alt || routeNow >= ROUTE_SWITCH_STEP.alt ? ROUTE_FIT.w * (rv - routeNow) : 0;
    const parts: FitPart[] = [
      { n: base, t: row ? 'أساس الشجرة لبطلك' : 'ليست في شجرة بطلك (محايد)' },
      { n: line, t: 'يكمل خطاً بدأته' }, { n: off, t: 'خارج الخط الذي بدأته' }, { n: after, t: 'مع ما اخترته' },
      { n: dest.step, t: 'سلاح القدر مع أغراض خطك' }, { n: stats, t: 'نتائج المباريات والمواقع' }, { n: own, t: own < 0 ? 'ضعيف على بطلك في مبارياتنا' : 'قوي على بطلك في مبارياتنا' }, { n: aug.link, t: 'يرتبط بتعزيز عندك' }, { n: textLink, t: textLink < 0 ? 'يتعارض مع بطاقة عندك في نصوص البطاقات' : 'يتركب مع بطاقة عندك في نصوص البطاقات' }, { n: routeIn, t: routeIn > 0 && rr ? `يفتح بلد ${ROUTE_AR[rr] ?? rr} يفوز أكثر` : 'يضعف البلد الذي تفتحه تعزيزاتك' },
      { n: ENEMY_STEP * foes.reduce((s, r) => s + r.sign, 0), t: 'تشكيلة الفريقين' }, { n: STAT_STEP * shared.length, t: 'يجمع الإحصائية نفسها مع ما عندك' },
      { n: -cap, t: 'ضربة حرجة فوق 100% تضيع' }, { n: shift, t: 'المهارة المختارة على البطاقة' },
      { n: wrongKind ? -KIND_STEP * kindSteps : 0, t: 'نوع ضرر لا يناسب بلدك' }, { n: noMana ? -NO_MANA_STEP : 0, t: 'بطلك بلا مانا' },
      { n: noCrit ? -NO_CRIT_STEP : 0, t: 'بلا ضربة حرجة تكبر معها' }, { n: noCond ? -NO_COND_STEP : 0, t: 'شرطها لا تحققه مهارات بطلك' },
    ].filter((x, i) => i === 0 || x.n !== 0);
    return { id, base, parts, fit: base + line + off + after + dest.step + stats + own + aug.link + textLink + routeIn + ENEMY_STEP * foes.reduce((s, r) => s + r.sign, 0) + STAT_STEP * shared.length - cap + shift - (wrongKind ? KIND_STEP * kindSteps : 0) - (noMana ? NO_MANA_STEP : 0) - (noCrit ? NO_CRIT_STEP : 0) - (noCond ? NO_COND_STEP : 0), pct: 0, why: row?.[1], because: [...rules.map((r) => r[3]), ...destWhy, ...augWhy, ...foes.map((r) => r.why), ...(shared.length ? [`يجمع ${shared.map((st) => STAT_AR[st] ?? st).join(' و')} مع ما عندك.`] : []), ...(lost ? [`الحرجة 100%: يضيع ${lost}% منه.`] : []), ...(key && shift < 0 ? [`${key} ليست أنسب مهارة.`] : []), ...(own ? [own < 0 ? 'ضعيف على بطلك في مبارياتنا.' : 'قوي على بطلك في مبارياتنا.'] : []), ...(noCond ? ['شرطه لا يتحقق مع بطلك.'] : []), ...(noCrit ? ['يحتاج ضربة حرجة.'] : []), ...(noMana ? ['لا يفيد بطلًا بلا مانا.'] : []), ...(wrongKind ? [`يعطي ${ck === 'ap' ? 'AP' : 'AD'} وبلدك ${kindNow === 'ap' ? 'AP' : 'AD'}.`] : []), ...siteWhy], lines: [...mine.map((l) => tree.lines[l]?.[0]), ...(inHidden(id) ? [followed?.name] : [])].filter((n): n is string => !!n) };
  });
  if (!rows.length) return rows;
  const top = Math.max(...rows.map((r) => r.fit));
  const e = rows.map((r) => Math.exp((r.fit - top) / FIT_T));
  const z = e.reduce((s, v) => s + v, 0);
  rows.forEach((r, i) => { r.pct = Math.round((100 * e[i]) / z); });
  return rows.sort((x, y) => y.fit - x.fit);
}

/** T463 (owner 2026-12-14 «اعتمد», Codex T452 study): an offered card's estimated win chance against the other offered cards:
 *  50 + beta(pick) x (its unclamped fit - the offer's mean fit), clamped 0-100. beta = win points per fit point fitted on TRAIN games
 *  (sources 0-4) for picks 1-4; the unclamped fit had the strongest card win signal at every pick on FRESH (r 0.0551 at pick 1).
 *  Ranked by the unrounded value. */
export const WIN_BETA = [0.0936, 0.0881, 0.0692, 0.0777];
export function offerWinChance(fits: readonly { id: number; fit: number }[], heldCount: number, beta: readonly number[] = WIN_BETA): Map<number, number> {
  // T488: the hybrid fit (augmentHybrid.ts) passes its own slope per pick, refitted out-of-fold on TRAIN
  const b = beta[Math.max(0, Math.min(beta.length - 1, heldCount))];
  const m = fits.length ? fits.reduce((s, f) => s + f.fit, 0) / fits.length : 0;
  return new Map(fits.map((f) => [f.id, Math.max(0, Math.min(100, 50 + b * (f.fit - m)))]));
}
/** T404: the parts as whole points that add up to the shown 0-100 fit: each rounded, the rounding left over given to the parts with the
 *  largest remainders (so no part moves by more than 1), then the 0-100 limit as its own line when it cut the sum. */
export function shownParts(parts: readonly FitPart[]): { parts: FitPart[]; total: number } {
  const raw = parts.reduce((s, p) => s + p.n, 0), want = Math.round(raw);
  const out = parts.map((p) => ({ ...p, n: Math.floor(p.n) }));
  const order = parts.map((p, i) => ({ i, r: p.n - Math.floor(p.n) })).sort((a, b) => b.r - a.r);
  for (let k = 0, left = want - out.reduce((s, p) => s + p.n, 0); k < order.length && left > 0; k++, left--) out[order[k].i].n++;
  const kept = out.filter((p, i) => i === 0 || p.n !== 0);
  const total = Math.max(0, Math.min(100, want));
  if (total !== want) kept.push({ n: total - want, t: 'الرقم محصور بين 0 و100' });
  return { parts: kept, total };
}
/** The champion's tree, only in Mayhem: Arena and the other modes keep their own order (T261 review). */
export const treeFor = (trees: TreeBundle, mode: string | null | undefined, champion: number | undefined) => (mode === 'mayhem' && champion !== undefined ? trees[String(champion)] : undefined);

/** T340: one card's fit with what is held, rounded but not clamped: the order and the shown change use it, so cards past 100 still move. */
export const fitRaw = (tree: CompactTree, id: number, held: number[] = [], enemy?: EnemyCounts, ability?: AbilityPick) => Math.round(fitOffer(tree, [id], held, enemy, ability)[0].fit);
/** One card's fit with what is held, as a 0–100 bar value: base + line following + "after" rules, clamped. Moves with every pick. */
export const fitPercent = (tree: CompactTree, id: number, held: number[] = [], enemy?: EnemyCounts, ability?: AbilityPick) => Math.max(0, Math.min(100, fitRaw(tree, id, held, enemy, ability)));

/** The card's 0-100 fit on each of Q, W and E, for a chosen-ability card. */
export const abilityFits = (tree: CompactTree, champion: number | undefined, id: number, held: number[] = [], enemy?: EnemyCounts) =>
  (['Q', 'W', 'E'] as const).map((key) => ({ key, pct: fitPercent(tree, id, held, enemy, { champion, keys: { [id]: key } }) }));

/** The line whose items the build page shows (owner 2026-11-27: the tree's build first). T349 (owner 2026-12-01 «نعم، طبّقه»): the main
 *  line (strongLine: the strongest when clearly stronger, else the popular one), else the tree's first line. It is also the followed line in
 *  fitOffer (kindNow, T340, T343, T346), so the penalties follow the line actually shown. */
export const buildLine = (tree: CompactTree, held: number[]) => { if (altTree) { const alt = altLineView(tree, held); if (alt) return alt; } return mainLine(tree, dirCards(tree, held)); };
const mainLine = (tree: CompactTree, held: number[]) => { const def = defaultLine(tree, held); const j = hiddenIndex(tree, held, def); const line = j >= 0 ? hiddenAt(tree, j) : def; return routeSwitch(tree, held, line) ?? line; };
/** T459 (owner 2026-12-14 «جميع الشخصيات ... اي بلد ... تبدا من التعزيز الاول مسار البلد ويتبعها الايتمات والتعزيزات الاخرى»): the FIRST
 *  card sets the build route, the next cards add to it. Score of route R = the first card's win points for building R (pooled over
 *  champions, plus this champion's own shrunk deviation) + each later card's points for R (src/ai/routeSwitchData.ts, TRAIN, difference in
 *  differences vs non-holders). The shown line becomes route R when R beats the line's own route by min points and this champion's players
 *  have built R (30+ of them; their most held items). routes: the routes allowed to switch (set by the held-out tests). */
/** T462: fit points per win point a card adds to the build route its cards open (routeValue); 0 = off. Set by fit-route-test.mjs. */
export const ROUTE_FIT = { w: 0 };
/** T474 (Codex review 4 P2): tplCheck offers a route only when its template's items read as that route (13 ad templates were mixed or AP). */
export const ROUTE_SWITCH_STEP = { min: 3, alt: 2, routes: ['tank', 'onhit', 'supp', 'ad'] as string[], tplCheck: true };
/** T471 (owner «اكمل العمل ... وتذكر اهدافنا»: several real builds per champion): the switch also weighs the champion's own win with each route
 *  (ROUTE_SWITCH.base: shrunk residual win of the champion's TRAIN players who built it; 'mixed' when the line has no clear route). The card
 *  points alone are pooled over champions, so an AP card could turn Ashe to an AP build her players lose with (crit +4.5, ap -5.1).
 *  Shipped as V3 (knowledge/codex-claude/T471-route-ap): the ad route only, and the base only vetoes a switch the cards make.
 *  12f+12g: ad switch K2 +8.27, K4 +4.49; all switches K2 +3.84 vs +3.36 before. */
/** T474 (Codex review 4 P2): rankCards: among routes that clear the bar, the most card points wins and the reason shows the card points;
 *  the base never picks the route. 12f+12g: all switches K2 +3.51, K4 +2.72; ad K2 +6.74, K4 +5.22. */
export const ROUTE_BASE = { on: true, routes: ['ad'] as string[] | undefined, veto: true, rankCards: true };
const routeBase = (champ: string, r: string | undefined) => ROUTE_SWITCH.base?.[`${champ}|${r ?? 'mixed'}`] ?? 0;
/** The base gap counts only for a switch to one of ROUTE_BASE.routes (all routes when unset). */
const hasBase = (to: string) => ROUTE_BASE.on && (!ROUTE_BASE.routes || ROUTE_BASE.routes.includes(to));
const baseGap = (champ: string, to: string, from: string | undefined) => hasBase(to) ? routeBase(champ, to) - routeBase(champ, from) : 0;
/** T471 V3: with veto, the base can only stop a switch the cards make; it never makes one by itself (owner «لا اترك المجال للبطاقات لا تحكمها»). */
const vetoed = (to: string, cards: number, bar: number) => ROUTE_BASE.veto && hasBase(to) && !(cards >= bar);
const ROUTE_AR: Record<string, string> = { crit: 'كريت', leth: 'فتك', ap: 'سحر', onhit: 'ضربات', ad: 'ضرر جسدي', bruiser: 'مقاتل', tank: 'تانك', supp: 'دعم' };
/** T459: a weaker route signal (alt..min points) is shown as the alternative build under the main one, not as the main build.
 *  T462 (Codex T460 P2-7): only while that route still leads the shown line's route with all the held cards. */
export function routeAlt(tree: CompactTree, held: number[], shown?: LineView): LineView | undefined {
  if (altTree) return undefined; // T545: the alternate tree shows its own build only
  if (!(ROUTE_SWITCH_STEP.alt < ROUTE_SWITCH_STEP.min) || isSwitched(shown)) return undefined;
  const r = routeSwitch(tree, held, shown, ROUTE_SWITCH_STEP.alt); if (!r) return undefined;
  const champ = champOf(tree), to = routeOfItems(r.items), from = shown ? routeOfItems(shown.items) : undefined;
  if (champ === undefined || !to || to === from) return undefined;
  const cards = routePoints(champ, held, to) - (from ? routePoints(champ, held, from) : 0);
  return cards + baseGap(champ, to, from) > 0 && !vetoed(to, cards, Number.MIN_VALUE) ? r : undefined;
}
/** Win points the held cards give building route r (first card + this champion's deviation, then the later cards). T462 (Codex T460 P1-5):
 *  granted cards (Pentakill 3176) are not picks: they never take the first card's place. */
const GRANTED = new Set([3176]);
/** The player's own picks among the held cards: twins once, granted cards (Pentakill) not counted (review 2026-12-14: the win-chance beta). */
export const pickCount = (held: number[]) => new Set(held.filter((h) => !GRANTED.has(h)).map(oneId)).size;
export function routePoints(champ: string | undefined, held: number[], r: string): number {
  const ids = [...new Set(held.filter((h) => !GRANTED.has(h)).map(oneId))]; let s = 0;
  ids.forEach((h, i) => { s += i === 0 ? (ROUTE_SWITCH.first[String(h)]?.[r] ?? 0) + (champ !== undefined ? ROUTE_SWITCH.dev[`${champ}|${h}`]?.[r] ?? 0 : 0) : ROUTE_SWITCH.any[String(h)]?.[r] ?? 0; });
  return s;
}
/** T462 (Codex T460 P2-6): a build's route only when at least half its non-boot items are of it (as the route tables were fitted). */
export const strictRoute = (items: string[]): string | undefined => {
  const core = items.filter((n) => !BOOTS.test(n)), c = new Map<string, number>();
  for (const n of core) { const k = ITEM_ROUTE[n]; if (k) c.set(k, (c.get(k) ?? 0) + 1); }
  for (const [k, v] of c) if (core.length && v >= Math.ceil(core.length / 2)) return k;
  return undefined;
};
const champOf = (tree: CompactTree) => { if (!champReady) { for (const [c, t] of Object.entries(AUGMENT_TREES)) champByTree.set(t, c); champReady = true; } return champByTree.get(tree); };
/** A line routeSwitch made (its item list, by reference). */
export const isSwitched = (l?: { items: string[] } | null) => !!l && SWITCHED.has(l.items);
const treeLineAt = (tree: CompactTree, held: number[]) => { const def = defaultLine(tree, held); const j = hiddenIndex(tree, held, def); return j >= 0 ? hiddenAt(tree, j) : def; };
/** T550 (owner 2026-12-23 «Jinx لها بيلد اتاك سبيد عالي مع درو يور سورد», «وتركب على كيتلين ايضا»): a card that takes the attack range away and gives
 *  attack speed, damage, health and lifesteal (Draw Your Sword) makes a marksman who lives on attacks and grows with attack speed a melee attacker:
 *  the on-hit build at once, so the attack cards (Still Here, Typhoon, Light 'Em Up!, Dual Wield) find a build that uses them. Read from the texts,
 *  not from wins. Not when most held cards feed abilities, nor when one lives on crit (the crit line stays, without distance items), nor over a route the cards
 *  already switched to. */
export const MELEE_CARD = { on: true };
const cardText = (id: number) => ALT_CARDS[ALT_CARD_AT[String(id)] ?? -1];
const takesRange = (id: number): boolean => !!cardText(id)?.e.includes('range');
const wasRanged = (champ: string | undefined): boolean => champ !== undefined && !!ALT_CHAMPS[champ]?.has.includes('ranged');
function meleeRoute(champ: string, ids: readonly number[]): string | undefined {
  if (!MELEE_CARD.on || !ids.some((h) => takesRange(h) && cardText(h)!.g.includes('as')) || !wasRanged(champ)) return undefined;
  const k = ALT_CHAMPS[champ]!, tp = ROUTE_SWITCH.tpl[`${champ}|onhit`]?.[1];
  if (k.magic || k.roles[0] !== 'marksman' || !k.sc.includes('as') || !(k.atk > k.abl) || !tp || strictRoute(tp) !== 'onhit') return undefined;
  const cards = ids.map(cardText).filter((c) => !!c), side = cards.reduce((n, c) => n + Math.sign(c.sd), 0);
  return side < 0 || cards.some((c) => !c.r.includes('onhit') && [...c.h.flat(), ...c.s.flat()].includes('crit')) ? undefined : 'onhit';
}
/** T993 (creators' review 2026-12-31, Yunara): the support build is healing and shielding items; without a heal or shield for allies in the kit or on a held card they do nothing, so the games' tables cannot turn him to it. */
export const T993 = { on: true };
const helpsAllies = (champ: string, ids: readonly number[]): boolean => HEALS.some((x) => ALT_CHAMPS[champ]?.has.includes(x)) || ids.some((h) => { const c = cardText(h); return !!c && (c.r.includes('enchanter') || [...c.g, ...c.e, ...c.h.flat()].some((x) => HEALS.includes(x))); });
/** T459/T462: the route is a path decided pick by pick (Codex T460 P1-2): before any switch, the route to beat is the tree line's route for
 *  the cards held so far; once a card switches it, the next cards must beat the new route by min to switch again. The why gives the
 *  margin that made the switch. */
/** T1004 (owner on Twisted Fate «ركز البناء ap», and the rule beside it: ADAPt does not turn a mage's build to attack damage): ADAPt makes all attack damage ability
 *  power, so a mage who holds it is not sent to the attack damage or on-hit build by his other cards. */
export const T1004 = { on: true };
const adaptMage = (champ: string, held: readonly number[]): boolean => T1004.on && isMage(Number(champ)) && held.includes(ADAPT);
/** «هارت ستيل كاترينا بلد صحيح» (Katarina with Goliath), and Cho'Gath's endless health («بناء قوي», because Tank Engine and Pressure Cooker grow with health): a tank
 *  who holds both builds Heartsteel. Any two health cards was tried and dropped: it pushed Warmog's Armor out and cost 0.7 a build on his players' numbers. */
const KATARINA = 55;
const heartCard = (champion: number | undefined, held: readonly number[]): string | undefined => {
  const has = (n: string) => held.some((h) => cardText(h)?.n === n); if (champion === undefined) return undefined;
  return champion === KATARINA ? (has('Goliath') ? 'Goliath' : undefined) : ALT_CHAMPS[String(champion)]?.roles[0] === 'tank' && has('Tank Engine') && has('Pressure Cooker') ? 'Tank Engine' : undefined;
};
/** What the owner's words ask for besides the cards' own needs: see buyOrder's T1004. */
const ownerNeeds = (champion: number | undefined, held: readonly number[], items: readonly string[]): { card: string; items: string[] }[] => {
  if (!T1004.on) return [];
  if (sniperSivir(champion, held)) return [{ card: 'Skilled Sniper', items: ['Essence Reaver'] }];
  const heart = heartCard(champion, held); if (heart) return [{ card: heart, items: ['Heartsteel'] }];
  const hits = held.includes(ETHEREAL_WEAPON) ? 'Ethereal Weapon' : champion !== undefined && adaptMage(String(champion), held) && held.some((h) => cardText(h)?.r.includes('attack')) ? 'ADAPt' : undefined;
  // T1011: «مو شرط لكارثس بس اي تشامبيون»: with Ethereal Weapon any champion on ability power, a healer's build aside
  const may = isMage(champion) || (T1011.on && hits === 'Ethereal Weapon' && champion !== undefined && ALT_CHAMPS[String(champion)]?.roles[0] !== 'support');
  return hits && may && items.filter((x) => ITEM_KIND[x] === 'ap').length > items.filter((x) => ITEM_KIND[x] === 'ad').length ? [{ card: hits, items: [...HIT_AP] }] : [];
};
export function routeSwitch(tree: CompactTree, held: number[], base?: LineView, min = ROUTE_SWITCH_STEP.min): LineView | undefined {
  if (!held.length || !(min > 0)) return undefined;
  const champ = champOf(tree); if (champ === undefined) return undefined;
  const ids = [...new Set(held.filter((h) => !GRANTED.has(h)).map(oneId))]; if (!ids.length) return undefined;
  let cur: string | undefined, margin = 0;
  for (let i = 1; i <= ids.length; i++) {
    const pre = ids.slice(0, i), inc = cur ?? strictRoute(treeLineAt(tree, pre)?.items ?? []), incS = inc ? routePoints(champ, pre, inc) : 0;
    let top: [string, number] | undefined;
    for (const r of ROUTE_SWITCH_STEP.routes) { if (r === inc || !ROUTE_SWITCH.tpl[`${champ}|${r}`]) continue; const tp = ROUTE_SWITCH.tpl[`${champ}|${r}`]![1]; if (ROUTE_SWITCH_STEP.tplCheck && strictRoute(tp) !== r) continue;
      if ((r === 'ad' || r === 'onhit') && adaptMage(champ, ids)) continue;
      if (T993.on && r === 'supp' && ALT_CHAMPS[champ] && !helpsAllies(champ, pre)) continue;
      if (T1011.on && r === 'tank' && champ === PYKE) continue;
      const c = routePoints(champ, pre, r) - incS; if (vetoed(r, c, min)) continue; const g = c + baseGap(champ, r, inc);
      if (ROUTE_BASE.rankCards) { if (g >= min && (!top || c > top[1])) top = [r, c]; } else if (!top || g > top[1]) top = [r, g]; }
    if (top && top[1] >= min) { cur = top[0]; margin = top[1]; }
  }
  const melee = cur ? undefined : meleeRoute(champ, ids); if (melee) cur = melee;
  if (!cur || (base && routeOfItems(base.items) === cur)) return undefined;
  const items = [...ROUTE_SWITCH.tpl[`${champ}|${cur}`]![1]]; SWITCHED.set(items, cur);
  if (melee) return { name: 'بلد سرعة هجوم مع تعزيزاتك', why: 'بطاقتك تخليك تضرب من قريب وتعطيك سرعة هجوم وسرقة صحة: أغراض تقوّي كل ضربة.', items };
  return { name: `بلد ${ROUTE_AR[cur] ?? cur} مع تعزيزاتك`, why: `تعزيزاتك تقلب البلد إلى ${ROUTE_AR[cur] ?? cur}: من فعلها مثلك فاز أكثر بنحو ${Math.round(margin)} نقاط.`, items };
}
/** T980 (creators' review 2026-12-31): the games' tables let every held card vote for a line, so Stats!, Snowday or Donation alone turned Irelia, Ashe
 *  or Malphite to an AP build. A card whose text names no damage side does not turn the build to another one: when the line with it is of another
 *  damage kind than the line without it, the line of the other cards stays. Two steps: cards that name neither damage nor toughness or support
 *  keep any kind; cards that name toughness only (or both damage sides, as Goliath) may still turn to a tank, not from AD to AP or back. A card
 *  that feeds abilities or the ultimate (Can't Touch This, BEES!!!) may turn the build only to a side the champion's kit grows with. */
export const T980 = { on: true };
const DAMAGE_WORDS = new Set(['ad', 'ap', 'as', 'crit', 'onhit', 'onhit_more', 'attack', 'dot', 'pen', 'hybrid', 'caster', 'ap_burst', 'ap_dot', 'item_quest', 'spellblade', 'range', 'long_range', 'mana', 'spin', 'proc']);
const TOUGH_WORDS = new Set(['hp', 'armor', 'mr', 'tank', 'bruiser', 'low_hp', 'death', 'hsp', 'enchanter', 'heal_ally', 'shield_ally', 'heal_self', 'shield_self', 'vamp']);
/** T986 (review T985): With Haste and Recursion are called caster cards, but haste serves every kit; Erosion and Thread the Needle work on both resistances (Gift of the Drowned is lethality and turns health into it: it keeps its say); Master of Duality pays both sides; Apex Inventor hastens items. */
export const T986 = { on: true };
const HASTE_ONLY = new Set(['haste', 'ms', 'own_haste']);
const noSide = (c: { g: string[]; h: string[][]; s: string[][]; r: string[]; e: string[] }): boolean => {
  const all = [...c.g, ...c.h.flat(), ...c.s.flat()];
  return (all.length > 0 && all.every((x) => HASTE_ONLY.has(x))) || (c.g.includes('pen') && c.r.length === 0 && !c.e.length) || (c.g.includes('ad') && c.g.includes('ap') && c.s.some((x) => x.includes('attack')) && c.s.some((x) => x.includes('ability'))) || c.h.some((x) => x.includes('item_active'));
};
const says = (id: number, words: ReadonlySet<string>): boolean => {
  const c = cardText(id); if (!c) return true; // no text: leave the card its say
  if (words === DAMAGE_WORDS && T986.on && noSide(c)) return false;
  const both = c.g.includes('ad') && c.g.includes('ap'), g = both ? c.g.filter((x) => x !== 'ad' && x !== 'ap') : c.g;
  return [...g, ...c.e, ...c.r, ...c.h.flat(), ...c.s.filter((x) => !(x.includes('attack') && x.includes('ability'))).flat()].some((x) => words.has(x)) || (words === DAMAGE_WORDS && c.sd !== 0);
};
const castCard = (id: number): boolean => { const c = cardText(id); return !!c && (c.g.includes('ult_haste') || c.s.some((x) => !x.includes('attack') && (x.includes('ult') || x.includes('ability')))); };
/** T981 (creators' review, Taric): Enchanting Butterflies or Circle of Death grow with heals and shields, yet the games' tables turned Taric's
 *  healing build to a tank line without one healing item. Such a card, on a champion who heals or shields allies, keeps the line that has them. */
export const T981 = { on: true };
const HEALS = ['hsp', 'heal_ally', 'shield_ally'];
const GIFT_OF_THE_DROWNED = 'Gift of the Drowned'; // its penetration is lethality
const sideOf = (id: number): 'ad' | 'ap' | undefined => { const c = cardText(id); if (!c) return undefined; const ad = c.g.includes('ad') || c.n === GIFT_OF_THE_DROWNED, ap = c.g.includes('ap'); return ad === ap ? undefined : ad ? 'ad' : 'ap'; };
const healCard = (id: number): boolean => { const c = cardText(id); return !!c && !c.s.some((g) => g.includes('attack')) && [...c.h, ...c.s].some((g) => g.some((x) => HEALS.includes(x)) && !g.includes('heal_self') && !g.includes('shield_self')); };
const healItems = (l: LineView | undefined) => (l?.items ?? []).filter((n) => ITEM_TAGS[n]?.hsp || (T986.on && (ALT_ITEMS[n]?.includes('hsp') || (ALT_ITEMS[n]?.includes('heal_ally') && !ALT_ITEMS[n]?.includes('mpen'))))).length;
const dirSeen = new WeakMap<CompactTree, { key: string; out: number[] }>(); // the screen asks for the same cards many times
export function dirCards(tree: CompactTree, held: number[]): number[] {
  return stayCards(tree, turnCards(tree, held));
}
/** T998: the evidence for START_STAYS is about that card held alone, so it counts only while no other held card names a direction; a second
 *  such card, a stat card or a card he took before Jeweled Gauntlet brings the whole hand back as it was. */
const stayCards = (tree: CompactTree, held: number[]): number[] => {
  const no = START_ROUTE.stays && !altTree ? START_STAYS[champOf(tree) ?? ''] : undefined; if (!no) return held;
  const own = held.filter((h) => no.includes(h)); if (new Set(own.map((h) => DIRECTION_TWIN[String(h)] ?? h)).size !== 1) return held;
  const rest = held.filter((h) => !no.includes(h)); return rest.some((h) => says(h, DAMAGE_WORDS) || says(h, TOUGH_WORDS) || castCard(h) || healCard(h) || sideOf(h) !== undefined) ? held : turnCards(tree, rest);
};
function turnCards(tree: CompactTree, held: number[]): number[] {
  if (!T980.on || altTree || !held.length || (held.every((h) => says(h, DAMAGE_WORDS)) && !(T981.on && held.some(healCard)) && !(T986.on && held.some(sideOf)))) return held;
  const key = `${T981.on}:${T986.on}:${T998.supp}:${T998.second}:${START_ROUTE.on}:${held.join()}`, was = dirSeen.get(tree); if (was?.key === key) return [...was.out];
  const kind = (cards: number[]) => buildKind(mainLine(tree, cards)?.items ?? []);
  // T998: a healing build and a damage build of a support both read as AP; a card that names no side does not turn one into the other
  const healing = (cards: number[]) => lineRoute(mainLine(tree, cards)?.items ?? []) === 'supp';
  let out = held;
  const grows = ALT_CHAMPS[champOf(tree) ?? '']?.sc ?? [], to = kind(held), feeds = (h: number) => to !== null && grows.includes(to) && castCard(h);
  const loud = held.filter((h) => { const c = T986.on ? cardText(h) : undefined; return !!c && noSide(c) && kind(held) === null; }).length ? held : held.filter((h) => feeds(h) || says(h, DAMAGE_WORDS) || says(h, TOUGH_WORDS)); if (loud.length < out.length && (kind(out) !== kind(loud) || (T998.supp && healing(out) !== healing(loud)))) out = loud;
  // T998: when his first card names a direction, a later card that names none does not move him (a route his cards add up to, T462, stays) between a tank line and a damage line
  if (T998.second && out.length > 1) { const loud2 = held.filter((h) => feeds(h) || says(h, DAMAGE_WORDS) || says(h, TOUGH_WORDS) || castCard(h) || healCard(h) || sideOf(h) !== undefined), route = (c: number[]) => lineRoute(mainLine(tree, c)?.items ?? []); if (loud2.includes(held[0]!) && loud2.length < out.length && !isSwitched(mainLine(tree, out)) && (route(out) === 'tank') !== (route(loud2) === 'tank')) out = loud2; }
  const side = out.filter((h) => feeds(h) || says(h, DAMAGE_WORDS)); if (side.length < out.length) { const a = kind(out), b = kind(side); if (a && b && a !== b) out = side; }
  if (T986.on) { const to2 = kind(out), against = (h: number) => (to2 === 'ad' || to2 === 'ap') && sideOf(h) !== undefined && sideOf(h) !== to2, rest = out.filter((h) => !against(h)); if (rest.length < out.length && kind(rest) !== to2) out = rest; }
  if (T981.on && out.some(healCard) && HEALS.some((x) => ALT_CHAMPS[champOf(tree) ?? '']?.has.includes(x)) && !healItems(mainLine(tree, out))) { const hc = out.filter(healCard).reverse(), tries = [...(T986.on && hc.length > 1 ? hc.map((x) => out.filter((h) => h !== x)) : []), out.filter((h) => !healCard(h))]; const rest = tries.find((r) => healItems(mainLine(tree, r))); if (rest) out = rest; }
  dirSeen.set(tree, { key, out: [...out] }); return out;
}
/** T511 (owner 2026-12-16 «بلد زواق اصح», Shaco with Jeweled Gauntlet): with Jeweled Gauntlet the abilities crit, so a plain crit chance card
 *  taken after it feeds the AP build too; its usual lean to crit items no longer turns that build away from AP. Only where this champion's
 *  players win more with AP than with crit and on-hit (ROUTE_SWITCH.base), so Ashe or Miss Fortune still turn. Attack cards (Critical Rhythm,
 *  Zealot, Double Tap) keep their lean, and a line that stays AP by itself is not touched. */
export const CRIT_AP = { on: true, gauntlet: 1048, cards: new Set([1047, 1077, 1080, 1092, 1118, 1415, 3123]) };
let rawCards = false; // true while lineCards reads the line of all the cards as they are
export function lineCards(tree: CompactTree, held: number[]): number[] {
  const g = CRIT_AP.on && !rawCards ? held.indexOf(CRIT_AP.gauntlet) : -1; if (g < 0) return held;
  const rest = held.filter((h, i) => i < g || !CRIT_AP.cards.has(oneId(h))); if (rest.length === held.length) return held;
  const c = champOf(tree); if (c === undefined) return held;
  const ap = routeBase(c, 'ap'); if (!(ap > 0 && ap > routeBase(c, 'crit') && ap > routeBase(c, 'onhit'))) return held;
  const isAp = (cards: number[]) => { rawCards = true; try { return buildKind(treeLineAt(tree, cards)?.items ?? []) === 'ap'; } finally { rawCards = false; } };
  return !isAp(held) && isAp(rest) ? rest : held;
}
/** The tree's own line for these cards, before any direction. */
// T420 (Codex review P2): with no strength data and no card signal, the most built line (popularLine), so the line agrees with its title.
/** T998 (12-31): the start with no card that gives a direction. champion -> build type: common (25%+ of its games on a second games source, 19M games of
 *  16.24) and 2+ points above the type of the most built line both there and in our own games (ROUTE_SWITCH.base). Made by the rule in
 *  T998-all-sources/src/common.mjs. A held direction card is never overruled by it (T372: strength alone does not flip his cards' build). */
export const START_ROUTE = { on: true, stays: true, by: { '35': 'ap' } as Record<string, string> };
const startLine = (tree: CompactTree): LineView | undefined => {
  const c = champOf(tree), r = START_ROUTE.on && c !== undefined ? START_ROUTE.by[c] : undefined; if (!r) return undefined;
  const i = tree.lines.findIndex((l) => lineRoute(l[2]) === r); return i >= 0 ? lineAt(tree, i) : undefined;
};
const defaultLine = (tree: CompactTree, held: number[]) => (held.length ? undefined : startLine(tree)) ?? strongLine(tree, held) ?? popularLine(tree, held);
/** T418 (RESULTS.md Phase 17b, chosen on even ids): switch when the most likely kind is at least this likely. toTop: also switch to the
 *  champion's most common kind when the tree's line is another kind (false = only away from the usual build; owner's choice). */
export const DIRECTION = { p: 0.4, toTop: true };
/** A card's lean toward each kind for this champion: its own row, else its lean over all champions, else none. */
export const leanOf = (tree: CompactTree, id: number): [number, number][] => tree.hx?.c[String(id)] ?? DIRECTION_ALL[String(id)] ?? [];
/** A card's first id: a card held under two twin ids counts once (Codex review P1). */
const oneId = (id: number) => DIRECTION_TWIN[String(id)] ?? id;
/** T418 (owner 2026-12-05 «اول شي نقوم فيه باللعبه هو اختيار التعزيز الاول», «نتبعك دائماً», then «بطاقات بديله بس قريبه للبلد
 *  المختار»): the odds of each build kind given the held cards, P(K) ∝ share(K)·exp(Σ the cards' contributions). The build turns to the
 *  most likely kind's line, from the first card, when that kind is not the shown line's, its odds reach DIRECTION.p and a held card points
 *  to it. A card the game gives to every player (Pentakill) has no weight. Measured in the app (RESULTS.md Phase 17c, odd ids, never learned
 *  from): the shown line holds +1.10 points more of the player's items over all players after one card (Phase 16's exact-card list: +0.23),
 *  +3.21 after four; 69% of the switches name the kind the player built. Returns the hx.l index or -1. */
export function hiddenIndex(tree: CompactTree, held: number[], def: LineView | undefined = defaultLine(tree, held)): number {
  held = lineCards(tree, held); // T511
  const hx = tree.hx;
  if (!hx || !held.length) return -1;
  const dk = def ? hx.tk[tree.lines.findIndex((l) => l[0] === def.name)] : -1;
  const lg = hx.b.map((b) => Math.log(b)), pos = hx.b.map(() => 0);
  for (const h of new Set(held.map(oneId))) for (const [k, v] of leanOf(tree, h)) { lg[k] += v; if (v > 0) pos[k] += v; }
  const top = Math.max(...lg), z = lg.reduce((s, v) => s + Math.exp(v - top), 0);
  const k = lg.indexOf(top);
  if (k === dk || pos[k] <= 0 || 1 / z < DIRECTION.p || (!DIRECTION.toTop && k === hx.top)) return -1;
  return hx.l.findIndex((l) => l[3] === k);
}
export function hiddenLine(tree: CompactTree, held: number[]): LineView | undefined {
  const j = hiddenIndex(tree, held); return j < 0 ? undefined : hiddenAt(tree, j);
}
const hiddenAt = (tree: CompactTree, j: number): LineView => { const l = tree.hx!.l[j]; return { name: l[0], why: l[1], items: l[2] }; };
export type LineView = { name: string; why: string; items: string[] };
const lineAt = (tree: CompactTree, i: number): LineView => ({ name: tree.lines[i][0], why: tree.lines[i][1], items: tree.lines[i][2] });

/** T397 (owner 2026-12-03 «أضف العلامة أولاً»): the build of a line, the most common build among its finished items (ITEM_ROUTE, from
 *  the items' stat text; boots have none); a tie or a single item of each = no build (link-stats.mjs's 'mixed'). */
export function lineRoute(items: string[]): StrongRoute | undefined {
  const c = new Map<StrongRoute, number>();
  for (const n of items) { const k = ITEM_ROUTE[n]; if (k) c.set(k, (c.get(k) ?? 0) + 1); }
  let best: StrongRoute | undefined, most = 1;
  for (const [k, v] of c) if (v > most) { best = k; most = v; }
  return best;
}
/** T397: «أرقام قوية» — the offered card's effect on the main number of the build of the line shown (damage, soak or heal per gold, above
 *  players on the same champion, item count and build; src/ai/strongCardData.ts). Only cards over the threshold have a row. Strong numbers,
 *  NOT more wins: it never enters the fit. */
export function strongTag(tree: CompactTree, id: number, held: number[]): { kind: 'dmg' | 'tank' | 'heal'; pct: number } | undefined {
  const line = buildLine(tree, held); const r = line && lineRoute(line.items);
  const pct = r === undefined ? undefined : STRONG_CARD[String(id)]?.[r];
  return r === undefined || pct === undefined ? undefined : { kind: STRONG_MAIN[r], pct };
}

/** T349: each champion's line strength (src/ai/lineStrengthData.ts, T348's P_win model fitted on all our games), found by tree. */
const strengthByTree = new Map<CompactTree, LineStrength>();
let strengthReady = false;
const strengthOf = (tree: CompactTree): LineStrength | undefined => {
  if (!strengthReady) { for (const [id, t] of Object.entries(AUGMENT_TREES)) { const s = LINE_STRENGTH[id]; if (s && s.l.length === t.lines.length) strengthByTree.set(t, s); } strengthReady = true; }
  return strengthByTree.get(tree);
};
/** T349: each line's measured win edge (points) with these cards: the line's shrunk win plus each held card's extra on that line. */
export function lineStrengthScores(tree: CompactTree, held: number[], s: LineStrength | undefined = strengthOf(tree)): number[] | undefined {
  if (!s) return undefined;
  held = lineCards(tree, held); // T511
  // T421: card terms are keyed by the twin group's first id; a card held under two twin ids counts once
  const ids = [...new Set(held.map(oneId))];
  return s.l.map((m, l) => m + ids.reduce((acc, h) => acc + (s.c[String(h)]?.find(([li]) => li === l)?.[1] ?? 0), 0));
}
/** T349 (owner 2026-12-01 «نعم، ضع الشرط»): the strongest line replaces the popular one only when it is measured at least this many win
 *  points above it; a smaller edge keeps the line most players build (small edges flipped Nasus to a tank line after 3 AP picks). */
export const MIN_STRONG_EDGE = 2;
/** T349 (T348: "most chosen is not strongest"): the line whose players won most with these cards; with no card, the champion's strongest
 *  line. Ties go to the popular line; without strength data, undefined. */
export function strongestLine(tree: CompactTree, held: number[], s: LineStrength | undefined = strengthOf(tree)): LineView | undefined {
  const sc = lineStrengthScores(tree, held, s); if (!sc) return undefined;
  const top = Math.max(...sc), tied = sc.map((x, i) => (Math.abs(x - top) < 1e-9 ? i : -1)).filter((i) => i >= 0);
  if (tied.length > 1) { const pop = popularLine(tree, held), pi = pop ? tree.lines.findIndex((l) => l[0] === pop.name) : -1; if (tied.includes(pi)) return lineAt(tree, pi); }
  return lineAt(tree, tied[0]);
}
/** T349: the line most players build with these cards (heldLine), else the champion's most built line, else the first line. */
export function popularLine(tree: CompactTree, held: number[]): LineView | undefined {
  // T420 (Codex re-review P2): what players build, from the data alone (no tree-membership weight)
  const pop = heldLine(tree, held, 0); if (pop) return pop;
  const L = tree.lines.length, prior = new Array<number>(L).fill(0); for (const r of Object.values(tree.lt ?? {})) if (r.length === L) r.forEach((x, i) => (prior[i] += x));
  if (!L) return undefined;
  if (!prior.some((x) => x > 0)) return lineAt(tree, 0);
  // T420: two builds of one kind share their players (same items), so the most built kind is chosen first (hx.tk), then its most built line
  const tk = tree.hx?.tk.length === L ? tree.hx.tk : undefined;
  if (tk) { const byK = new Map<number, number>(); tk.forEach((k, i) => byK.set(k, (byK.get(k) ?? 0) + prior[i]));
    const top = [...byK].sort((x, y) => y[1] - x[1])[0][0]; let best = -1; tk.forEach((k, i) => { if (k === top && (best < 0 || prior[i] > prior[best])) best = i; }); return lineAt(tree, best); }
  return lineAt(tree, prior.indexOf(Math.max(...prior)));
}
/** T349: how many win points the strongest line is measured above the popular one (0 when they are the same line or there is no data). */
export function strongEdge(tree: CompactTree, held: number[], s: LineStrength | undefined = strengthOf(tree)): number {
  const sc = lineStrengthScores(tree, held, s), strong = strongestLine(tree, held, s), pop = popularLine(tree, held);
  if (!sc || !strong || !pop || strong.name === pop.name) return 0;
  return sc[tree.lines.findIndex((l) => l[0] === strong.name)] - sc[tree.lines.findIndex((l) => l[0] === pop.name)];
}
/** T349: the main line: the strongest when it beats the popular line by MIN_STRONG_EDGE or more, else the popular line (heldLine; with no
 *  card, or held cards that give no line signal, the most built line); without strength data, heldLine. T372: once cards are held, the
 *  strongest line does not replace the popular line when the two are opposite damage kinds (AD vs AP), see strongLeads. buildLine shows it
 *  and fitOffer follows it. */
export function strongLine(tree: CompactTree, held: number[], s: LineStrength | undefined = strengthOf(tree)): LineView | undefined {
  if (!lineStrengthScores(tree, held, s)) return heldLine(tree, held);
  // T421: when the strong line does not lead, the line his cards point to (heldLine, with the tree-membership weight LINE_LOGIC), as
  // without strength data; popularLine (data only) is the fallback before any card signal.
  return strongLeads(tree, held, s) ? strongestLine(tree, held, s) : heldLine(tree, held) ?? popularLine(tree, held);
}
/** T372 (owner 2026-12-02, Ben D0ver's Shaco: Upgrade Collector moved the tree to the AP boxes line, so Ultra Hydra lost 8 as wrong-kind):
 *  once cards are held, the strongest line does not replace the popular line (the one the held cards point to) when the two lines are of
 *  opposite damage kinds (buildKind AD vs AP); strength alone never flips a build's kind. */
/** T453 (FRESH, knowledge/codex-claude/T453-line-win): with LINE_STRENGTH refit on 321k games, letting the strongest line lead at any
 *  edge (0) and dropping the T441 held-card count rule raised the win gap of players who built the shown line over other lines from +0.90 to
 *  +1.54 pts after 1 card and +0.71 to +1.18 after 4; with the owner's 2-point edge (T349) kept: +1.17 and +0.94. The edge and the AD/AP kind
 *  guard (owner case, T372) stay. The T441 count rule stays too (owner 2026-12-14: the line that fits his cards must not vanish, as the
 *  crit Poppy family would; with it +1.04 / +0.76, a cost inside the noise). */
export const STRONG_GATE = { edge: MIN_STRONG_EDGE, kind: true, member: true };
function strongLeads(tree: CompactTree, held: number[], s: LineStrength | undefined): boolean {
  held = lineCards(tree, held); // T511
  const edge = strongEdge(tree, held, s);
  if (!(edge >= STRONG_GATE.edge)) return false; // Codex T372: a positive check, so NaN never lets the strong line lead
  if (!held.length) return true;
  // T421 (Codex P3): the kind guard compares with the line his cards point to (what shows when strength does not lead)
  const strong = strongestLine(tree, held, s), pop = heldLine(tree, held) ?? popularLine(tree, held);
  const ks = strong ? buildKind(strong.items) : null, kp = pop ? buildKind(pop.items) : null;
  if (STRONG_GATE.kind && ks && kp && ks !== kp) return false;
  // T441 (Codex, owner «يبني حسب التعزيز الاول وترابطه»): the strongest line does not replace the line his cards point to when it lists
  // fewer of his held cards (Jinx Weapon of Destiny, Soraka Butterflies + Spirit Bomb landed on a line without them).
  const members = (name: string | undefined) => { const i = tree.lines.findIndex((l) => l[0] === name); return new Set(held.filter((h) => (tree.a[h]?.[2] ?? []).includes(i)).map(oneId)).size; };
  return !(STRONG_GATE.member && strong && pop && members(strong.name) < members(pop.name));
}
/** T420 (Codex review P2): the shown line is the measured strongest one (not a direction switch, and strength data leads), so a
 *  win-point comparison with the popular line may be shown. */
export const strongShown = (tree: CompactTree, cards: number[], held = dirCards(tree, cards)) => hiddenIndex(tree, held) < 0 && strongLeads(tree, held, strengthOf(tree)) && !isSwitched(buildLine(tree, held));
/** T420 (Codex re-review P3): the line most players build, shown under the main line only when it differs from it by more than 3
 *  non-boot items (the same rule altLine uses), else undefined. */
export function popularOther(tree: CompactTree, held: number[], shown: LineView | undefined): LineView | undefined {
  if (altTree) return undefined; // T545
  const pop = popularLine(tree, held); if (!pop || !shown || pop.name === shown.name) return undefined;
  const core = (items: string[]) => items.filter((n) => !BOOTS.test(n)), mine = new Set(core(shown.items));
  return core(pop.items).filter((n) => mine.has(n)).length <= 3 ? pop : undefined;
}
/** A card's key: twin ids of one card share it (the tree page offers one of them only). */
export const cardKey = (id: number) => oneId(id);
/** Strength data exists for this tree (else no claim about stronger lines is shown). */
export const hasStrength = (tree: CompactTree) => !!strengthOf(tree);
/** T520: a tree line's name and sentence speak of its own cards («كل إصابة تطلق نحلاً»). False when none of the held cards is one of them; lines the cards themselves chose (hidden, switched) always hold. */
export function holdsLine(tree: CompactTree, held: readonly number[], line: { name: string; items: readonly string[] } | undefined): boolean {
  const i = line ? tree.lines.findIndex((l) => l[2] === line.items && l[0] === line.name) : -1;
  return i < 0 || held.some((id) => tree.a[id]?.[2].includes(i));
}
/** T349: the main line's title: «أقوى خط …» when the strong line leads, else «خطك …» (the popular line, no clearly stronger one). */
export function lineTitle(tree: CompactTree, held: number[], s: LineStrength | undefined = strengthOf(tree)): string {
  held = dirCards(tree, held); // T980
  if (held.length && isSwitched(buildLine(tree, held))) return 'بلد تعزيزاتك'; // T462 (Codex T460 P2-7)
  if (hiddenIndex(tree, held) >= 0) return 'خطك مع بطاقاتك'; // T418: the player's own choice, never «أقوى»
  const strong = strongLeads(tree, held, s);
  return held.length && holdsLine(tree, held, buildLine(tree, held)) ? (strong ? 'أقوى خط مع بطاقاتك' : 'خطك مع بطاقاتك') : strong ? 'أقوى خط لبطلك' : 'خط بطلك';
}

/** The line the held cards point to most (ties: the earlier line), with its items; undefined before any held card serves a line. */
/** Weight of the tree's own line membership in the line choice, in nats per held card (knowledge/two-keys/line-follow.mjs part 4). */
// owner 2026-11-27: 0 (old lines: the data said Brand burns and Jinx crits with everything). T420 (owner 2026-12-06 «اعتمد», with
// card-following): 1. The new builds share items within a kind, so only the cards tell them apart; on unseen games (T420 RESULTS.md) the
// shown line holds a held card 68.0% of the time after 4 cards (0: 48.7%) for about 0.4 points of item match.
export const LINE_LOGIC = 1;
/** T347 (owner 2026-12-01 «نعم، ابدأ», fix A): a held card's line shares are smoothed toward the champion's own line shares (L pseudo-holders
 *  spread like the prior), not toward equal shares. With add-one smoothing a line no holder ever built (lt prior 0, e.g. a line whose items
 *  repeat another's) gained ~+5 nats per held card and won after 2-3 picks (Nasus). Held-out item match 47.6% -> 51.9% (line-follow.mjs frame). */
const smoothedShare = (row: number[], i: number, prior: number[], ptot: number) => {
  const L = row.length, n = row.reduce((a, b) => a + b, 0);
  return ptot ? (row[i] + (L * (prior[i] + 1)) / (ptot + L)) / (n + L) : (row[i] + 1) / (n + L);
};

/** T420 (Codex review P3): the line-table rows of the held cards, a card held under two twin ids once; a row stored under the twin
 *  group's first id (T420 data) or under the held id itself (older data). */
export const ltRows = (tree: CompactTree, held: number[]): number[][] => {
  const L = tree.lines.length, seen = new Set<number>(), out: number[][] = [];
  // (the group is marked seen only once a row is taken: Codex re-review P3)
  for (const h of held) { const k = oneId(h); if (seen.has(k)) continue; const r = tree.lt?.[String(h)] ?? tree.lt?.[String(k)]; if (r && r.length === L) { seen.add(k); out.push(r); } }
  return out;
};
export function heldLine(tree: CompactTree, held: number[], logicW = LINE_LOGIC): { name: string; why: string; items: string[] } | undefined {
  held = lineCards(tree, held); // T511
  // Owner 2026-11-27 «نعم، طبّقه»: with the data table, Bayes over the lines: the champion's prior (all rows summed) counted once, plus
  // how far each held card moves the share of each line. On held-out games: players' items matched 45.7% (old count 43.2%), and the shown
  // line leaves his most common line 58.8% of the time (summing raw shares gave 48.0% but stayed on the common line 93% of the time).
  const L = tree.lines.length, rows = ltRows(tree, held);
  if (rows.length) {
    const prior = new Array<number>(L).fill(0); for (const r of Object.values(tree.lt ?? {})) if (r.length === L) r.forEach((x, i) => (prior[i] += x));
    const ptot = prior.reduce((a, b) => a + b, 0), lp = (i: number) => Math.log((prior[i] + 1) / (ptot + L));
    // Logic counts too (owner: Jinx builds crit always, with Hexoptics when she plays range): LINE_LOGIC nats per held card the tree writes
    // into the line. Held-out cost 0.4 points of item match (45.3%), and the line follows the cards more often (64.5%).
    const logic = (i: number) => logicW * new Set(held.filter((h) => (tree.a[h]?.[2] ?? []).includes(i)).map(oneId)).size;
    // T347: each card's shares smoothed toward the prior (smoothedShare), so a never-built line gains nothing from more cards.
    const score = tree.lines.map((_, i) => lp(i) + logic(i) + rows.reduce((s, r) => s + Math.log(smoothedShare(r, i, prior, ptot)) - lp(i), 0));
    const l = tree.lines[score.indexOf(Math.max(...score))];
    return { name: l[0], why: l[1], items: l[2] };
  }
  const count = new Map<number, number>();
  for (const h of held) for (const l of tree.a[h]?.[2] ?? []) count.set(l, (count.get(l) ?? 0) + 1);
  const best = [...count].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0];
  const l = best && tree.lines[best[0]];
  return l ? { name: l[0], why: l[1], items: l[2] } : undefined;
}

/** Owner 2026-11-27 «1، بلد بديل»: a second build under the shown one, the best-scored line that really differs from it (shares at most 3 of
 *  its non-boot items). Scores: the data table's Bayes with his cards (the champion's prior alone before any card), else the tree's order. */
export function altLine(tree: CompactTree, held: number[]): { name: string; why: string; items: string[] } | undefined {
  if (altTree) return undefined; // T545
  const shown = buildLine(tree, held); if (!shown) return undefined;
  const L = tree.lines.length, rows = ltRows(tree, held);
  const prior = new Array<number>(L).fill(0); for (const r of Object.values(tree.lt ?? {})) if (r.length === L) r.forEach((x, i) => (prior[i] += x));
  const ptot = prior.reduce((a, b) => a + b, 0), lp = (i: number) => (ptot ? Math.log((prior[i] + 1) / (ptot + L)) : -i);
  const score = tree.lines.map((_, i) => lp(i) + rows.reduce((s, r) => s + Math.log(smoothedShare(r, i, prior, ptot)) - lp(i), 0)); // T347
  const core = (items: string[]) => items.filter((n) => !BOOTS.test(n));
  const mine = new Set(core(shown.items));
  const pick = tree.lines.map((l, i) => ({ l, s: score[i] })).filter(({ l }) => l[0] !== shown.name && core(l[2]).filter((n) => mine.has(n)).length <= 3).sort((x, y) => y.s - x.s)[0];
  return pick ? { name: pick.l[0], why: pick.l[1], items: pick.l[2] } : undefined;
}

/** Owner 2026-11-27 «اكمل»: the tree line's items answer the enemy team with one swap per need, from the end of the list (boots and the
 *  first items stay): anti-heal against 2+ healers, penetration against 3+ tanks, magic resist against 3+ magic damage dealers. The item
 *  for each need follows his own damage (magic, physical, or a frontline tank) and whether the line already crits. */
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
export interface ItemSwap { out: string; in: string; why: string; /** T448: suggested, not put in the build */ opt?: boolean }
/** Items that share one unique passive: only one of each group can be held (owner 2026-11-27: Lord Dominik's and Mortal Reminder together). */
// Owner, same day: «وكثير ايمات نفس الشي من عائله واحدة»; Hydras stay allowed together when a held card's quest asks for them.
// The groups come from the game item file's unique limits (ITEM_GROUPS, made by bundle-trees.mjs).
const UNIQUE_GROUPS = ITEM_GROUPS;
let questItems = new Set<string>(); // set by adaptItems: a held card's quest lifts its group's limit (Ultra Hydra needs all three Hydras)
// An item in two groups (Archangel's, Terminus) conflicts with both: its group is their union.
// T455 (Codex T454 P1): one item under two names (Seraph's Embrace is Archangel's Staff) is one item; two items clash when they are one
// item or share a unique group, unless one held quest needs both (Ultra Hydra's three Hydras; Stridebreaker still clashes with them).
const CANON_ITEM: Record<string, string> = { Muramana: 'Manamune', "Seraph's Embrace": "Archangel's Staff", Fimbulwinter: "Winter's Approach", 'Diadem of Songs': 'Whispering Circlet', 'Rite of Ruin': 'Rite Of Ruin' /* T949: the win tables hold the shop's names */ };
const canonItem = (n: string) => CANON_ITEM[n] ?? n;
const hasItem = (list: readonly string[], it: string) => list.some((x) => canonItem(x) === canonItem(it));
const clashes = (a: string, b: string, quest: ReadonlySet<string>) => canonItem(a) === canonItem(b) || (ITEM_GROUPS.some((g) => (g.includes(a) || g.includes(canonItem(a)) || g.includes(shopName(a))) && (g.includes(b) || g.includes(canonItem(b)) || g.includes(shopName(b)))) && !(quest.has(a) && quest.has(b)));
/** T480 (Codex review 5, knowledge/codex-claude/T480-review5-fixes): alias = win tables read an item under its other name (they hold
 *  Muramana, the lines Manamune); sheen = Upgrade Sheen needs a finished Spellblade item, not the Sheen part; needRank = an any-of need takes
 *  the option of the build's kind with the best champion number; fillRank = fillers by the champion number; basis = winItems compares two
 *  items on one basis per card; notes = a note whose replaced item is still in the build is dropped. */
export const T480 = { alias: true, sheen: true, needRank: true, fillRank: false, basis: false, notes: true };
/** T481 (web research 2026-12-15, LoL wiki; owner 2026-12-15 «اعتمد» on the preview): three quests merge their items into one item, which
 *  frees slots: Wooglet's Witchcap (Rabadon's + Zhonya's, 1 slot), Icathia's Fall (Sunfire Aegis + Hollow Radiance into Void Immolation, 1),
 *  Ultra Hydra (the three Hydras, 2). The screens frame the quest's items as one and show the freed slots empty: on 51,950 held-out games
 *  neither fill passed (knowledge/codex-claude/T481-quest-merge): the line items the quest pushed out K4 -0.64 [-1.86, 0.58] against the
 *  shown items' +1.63; the best ITEM_WIN item with the cards +0.89 [-0.24, 2.02] (fill 'win', off until new games confirm it).
 *  Keyed by the quest tag's item list (src/ai/augmentTags.ts). */
export const QUEST_MERGE: Record<string, string> = { "Rabadon's Deathcap|Zhonya's Hourglass": "Wooglet's Witchcap", 'Sunfire Aegis|Hollow Radiance': 'Void Immolation', 'Profane Hydra|Ravenous Hydra|Titanic Hydra': 'Ultra Hydra' };
/** T877 (owner 2026-12-29 «اذا توفرت مساحه بالانفنتوري مايعرضها»): the freed slots show the next items (fill 'win'). */
export const T481: { on: boolean; fill: 'none' | 'win' } = { on: true, fill: 'win' };
/** A quest's merge in the shown build: its items (all in the build), the item they become, how many slots it frees, and the items shown
 *  in them (none while fill is 'none'). */
export interface QuestMerge { card: string; items: string[]; into: string; slots: number; freed: string[] }
/** T481: one shown slot for the screens: a merged quest item carries its merge; a freed slot is marked (name '' when empty). */
export interface ShownSlot { name: string; merge?: QuestMerge; freed?: boolean }
/** T481: the shown build in buy order (order: the screen's buyOrder) with the freed slots last, after the merge that frees them. */
export function shownSlots(build: { items: string[]; merged?: QuestMerge[] }, order: (items: string[]) => string[]): ShownSlot[] {
  const freed = new Set((build.merged ?? []).flatMap((m) => m.freed));
  const base = order(build.items.filter((x) => !freed.has(x)));
  return [...base.map((name) => { const merge = build.merged?.find((m) => m.items.includes(name)); return merge ? { name, merge } : { name }; }),
    ...build.items.filter((x) => freed.has(x)).map((name) => ({ name, freed: true })),
    ...(build.merged ?? []).flatMap((m) => Array.from({ length: Math.max(0, m.slots - m.freed.length) }, () => ({ name: '', freed: true })))];
}
/** T481: the note under the build (owner's approved preview wording). */
export function mergeNote(m: QuestMerge): string {
  const k = m.slots;
  return `المهمة تدمج ${m.items.join(' و')} في قطعة واحدة (${m.into})، فتبقى لك ${k === 1 ? 'خانة' : 'خانتان'}${m.freed.length ? `: ${m.freed.join(' و')}` : ` ${k === 1 ? 'إضافية' : 'إضافيتان'}`}.`;
}
const winAt = (rec: Readonly<Record<string, number>> | undefined, it: string): number | undefined => {
  if (!rec) return undefined; const v = rec[it]; if (v !== undefined || !T480.alias) return v;
  const c = canonItem(it); if (c !== it && rec[c] !== undefined) return rec[c];
  for (const [k, base] of Object.entries(CANON_ITEM)) if (base === c && k !== it && rec[k] !== undefined) return rec[k];
  return undefined;
};
/** Upgrade Sheen (1996): Spellblade effects; any one finished Spellblade item carries it (src/ai/mechanicsData.ts). */
const SPELLBLADE = ['Trinity Force', 'Lich Bane', 'Iceborn Gauntlet', 'Essence Reaver', 'Dusk and Dawn'];
/** T480 needRank: the option of the build's damage kind with the best champion number (list order breaks ties). */
const pickNeed = (opts: string[], out: string[], champion: number | undefined): string => {
  if (!T480.needRank || opts.length < 2) return opts[0]!;
  const row = champion === undefined ? undefined : ITEM_WIN[String(champion)];
  const lean = buildKind(out);
  const ok = opts.filter((o) => { const k = ITEM_KIND[o]; return !lean || !k || k === 'none' || k === 'both' || k === lean; });
  // T528: an item his players hardly buy has no win number; read as 0 it beat the one they do buy (Galio: Trinity Force over Lich Bane)
  // Where his holders of the card were counted, their most bought one that fits the build is taken.
  const bought = NEED_BUY[opts.join('|')]?.[String(champion)], share = (o: string) => bought?.[opts.indexOf(o)] ?? 0;
  const fit = ok.length ? ok : opts; if (bought && Math.max(...fit.map(share)) >= 10) return fit.reduce((b, o) => (share(o) > share(b) ? o : b));
  const known = fit.filter((o) => winAt(row?.b, o) !== undefined), pool = known.length ? known : fit;
  return pool.reduce((best, o) => ((winAt(row?.b, o) ?? 0) > (winAt(row?.b, best) ?? 0) ? o : best), pool[0]!);
};
const groupOf = (item: string) => { const gs = UNIQUE_GROUPS.filter((g) => g.includes(item) && !g.some((x) => questItems.has(x))); return gs.length ? [...new Set(gs.flat())] : undefined; };
// T302: Guardian Angel left the fillers; Mayhem does not sell it (0 holders in 16,254 games on 16.23+).
const FILLERS: Record<string, string[]> = { magic: ["Zhonya's Hourglass", "Banshee's Veil", "Rabadon's Deathcap", 'Void Staff', 'Shadowflame', "Liandry's Torment"], physical: ["Sterak's Gage", "Death's Dance", 'Black Cleaver', 'Spear of Shojin', 'Spirit Visage'], tank: ["Thornmail", "Force of Nature", "Randuin's Omen", "Spirit Visage", "Kaenic Rookern", "Jak'Sho, The Protean"] };
/** Items a held card asks for (owner 2026-11-27 «نعم، أضفه»): its needs_item and quest tags (src/ai/augmentTags.ts); any one of a card's
 *  items answers it. held: each held card's ids (twins) and name. */
// A quest (Wooglet's: Rabadon's and Zhonya's; Ultra Hydra: all three Hydras) needs every item: all is true and each missing one goes in.
/** T329 (owner 2026-11-30 «نعم، ابنه», Codex T328): one optional target pair per build line, a hint only (fitOffer still ranks).
 *  With a line followed (heldLine), that line's pair; with none yet, up to 3 lines' pairs. 'aim': neither held; 'next': one held, the other
 *  is the follow-up to look for. A finished pair is not shown. offeredNow: the pair's missing cards in the current offer. */
export interface TargetHint { line: string; a: number; b: number; why: string; state: 'aim' | 'next'; have?: number; missing: number[]; offeredNow: number[] }
export function targetHints(tree: CompactTree, champion: number | undefined, held: number[], offered: number[] = []): TargetHint[] {
  const pairs = champion === undefined ? undefined : TARGET_PAIRS[String(champion)];
  if (!pairs) return [];
  const current = heldLine(tree, held);
  const idx = current ? [tree.lines.findIndex((l) => l[0] === current.name)].filter((i) => i >= 0) : tree.lines.map((_, i) => i);
  const out: TargetHint[] = [];
  for (const i of idx) {
    const p = pairs[String(i)]; if (!p) continue;
    // T420: a pair card held under its twin id counts as held
    const has = (x: number) => held.some((h) => oneId(h) === oneId(x));
    const [a, b, why] = p, hasA = has(a), hasB = has(b);
    if (hasA && hasB) continue;
    const missing = [a, b].filter((x) => !has(x));
    out.push({ line: tree.lines[i][0], a, b, why, state: hasA || hasB ? 'next' : 'aim', ...(hasA ? { have: a } : hasB ? { have: b } : {}), missing, offeredNow: missing.filter((x) => offered.includes(x)) });
    if (out.length >= 3) break;
  }
  return out;
}

/** T330 (owner «هل يمكنك اضافة خانه جديده بالاجواز المحتمله لكل شخصية؟»): the champion's measured pairs, best first, with what he holds
 *  and what is on offer now: 'done' both held, 'half' one held (the other is the one to look for), 'open' neither. */
export interface ChampionPair { a: number; b: number; why: string; state: 'done' | 'half' | 'open'; offeredNow: number[] }
export function championPairs(champion: number | undefined, held: number[], offered: number[] = []): ChampionPair[] {
  const list = champion === undefined ? undefined : CHAMPION_PAIRS[String(champion)];
  if (!list) return [];
  return list.map(([a, b, why]) => { const n = [a, b].filter((x) => held.includes(x)).length;
    return { a, b, why, state: n === 2 ? 'done' : n === 1 ? 'half' : 'open', offeredNow: [a, b].filter((x) => !held.includes(x) && offered.includes(x)) } as ChampionPair; })
    // A pair he can still finish comes first: half-held, then one on offer now, then the rest in the data's order.
    .sort((x, y) => (x.state === 'half' ? 0 : x.state === 'open' ? 1 : 2) - (y.state === 'half' ? 0 : y.state === 'open' ? 1 : 2) || y.offeredNow.length - x.offeredNow.length);
}

// T312 (owner 2026-11-30 «نعم، أضفها»): a card with no item of its own may still pull one: CARD_ITEM_PAIRS holds the items measured stronger
// with the card than without it in our games (soft: added only when it fits the build's damage kind, after the cards' own items).
export function neededItems(held: { ids: number[]; name: string }[]): { card: string; items: string[]; all?: boolean; soft?: boolean }[] {
  return held.flatMap((h) => {
    const tags = h.ids.flatMap((id) => AUGMENT_TAGS[id]?.tags ?? []);
    const quest = [...new Set(tags.flatMap((t) => (t.startsWith('quest:') ? t.slice(6).split('|') : [])))];
    if (quest.length) return [{ card: h.name, items: quest, all: true }];
    const items = [...new Set(tags.flatMap((t) => (t.startsWith('needs_item:') ? (T480.sheen && t.slice(11) === 'Sheen' ? SPELLBLADE : [t.slice(11)]) : [])))];
    if (items.length) return [{ card: h.name, items }];
    const paired = [...new Set(h.ids.flatMap((id) => CARD_ITEM_PAIRS[id] ?? []))];
    return paired.length ? [{ card: h.name, items: paired, soft: true }] : [];
  });
}

/** T413 (owner 2026-12-05 «تقترح افضل ايتمات على بناء التعزيزات»): up to ITEM_WIN_STEP.swaps of the line's items are replaced by an item of
 *  the same kind (ITEM_KIND) that wins at least ITEM_WIN_STEP.min points more on this champion with the held cards (src/ai/itemWinData.ts,
 *  win above players on the same champion, finished-item count and enemy frontline count). Only items 10%+ of the champion's players hold
 *  can come in; boots stay; no unique-group clash. Measured (knowledge/tree-improve-2026-12-05): learned on even game ids, on the odd ids
 *  following the list goes with winning r 0.0319 -> 0.0398, gain [0.0066, 0.0089]; creator items 161 -> 155 of 79 games (noise). */
export const ITEM_WIN_STEP = { swaps: 2, min: 1 };
/** T551: the items his players buy, plus the rare ones whose win lead held on separate game sets (src/ai/rareItemsData.ts). */
export const RARE_STEP = { on: true };
const buys = (row: { in: string[] }, champion: number | undefined): readonly string[] => { const r = RARE_STEP.on && champion !== undefined ? RARE_ITEMS[String(champion)] : undefined; return r ? [...row.in, ...r.filter((x) => !row.in.includes(x))] : row.in; };
/** A rare item, or any swap in a build that already took one, never removes the build's only magic-resist item or only armor item (item
 *  texts): defence against both kinds stays. */
const rareBlocked = (row: { in: string[] }, champion: number | undefined, out: readonly string[], i: number, it: string, more: readonly string[] = []): boolean => {
  const rare = (x: string) => !row.in.includes(x) && (buys(row, champion).includes(x) || more.includes(x));
  if (!rare(it) && !out.some(rare)) return false;
  return ['mr', 'armor'].some((t) => defends(out[i]!, t) && !defends(it, t) && !out.some((x, j) => j !== i && !BOOTS.test(x) && defends(x, t)));
};
/** T481 fill 'win': the item his players buy (ITEM_WIN in-list) that wins most with the held cards (as winItems), of the given kind, not in
 *  the build, no clash, the kept route's. */
function bestWinItem(champion: number | undefined, held: number[], have: string[], kind: string | undefined, quest: ReadonlySet<string>, bad: (it: string) => boolean = () => false): string | undefined {
  const row = champion === undefined ? undefined : ITEM_WIN[String(champion)];
  if (!row) return undefined;
  const hs = [...new Set(held.map(oneId))];
  const rowOf = (h: number) => row.c[String(h)] ?? Object.entries(row.c).find(([k]) => oneId(Number(k)) === h)?.[1];
  const val = (it: string) => { const b = winAt(row.b, it) ?? 0; return hs.length ? hs.reduce((s, h) => s + (winAt(rowOf(h), it) ?? b), 0) / hs.length : b; };
  let best: { it: string; v: number } | undefined;
  for (const it of buys(row, champion)) {
    if (BOOTS.test(it) || unused.has(it) || bad(it) || (routeKeep && ITEM_ROUTE[it] !== routeKeep) || hasItem(have, it) || (kind !== undefined && (ITEM_KIND[it] ?? '-') !== kind) || have.some((x) => clashes(x, it, quest))) continue;
    const v = val(it); if (!best || v > best.v) best = { it, v };
  }
  return best?.it;
}
/** T549 (owner 2026-12-22 «نعم»): crit chance stops at 100%, so a crit item whose whole crit is over 100% (items and held cards together; Yasuo and Yone count double) gives its
 *  place to the strongest item of the same kind without crit. Never a card's own or a bought item, never one that makes crits hit harder or the
 *  build's only percent penetration,
 *  and T518 stands: a crit build keeps 3 crit items. 239,780 players in newer games, same champion, item count and card crit: the wasted item wins
 *  1.19 points less (0.59 to 1.79). */
export const CRIT_SPILL = { on: true };
/** T976: what that step brings in for an attack-speed item must give attack speed or attack damage too; ITEM_KIND alone calls Phantom Dancer and Jak'Sho the same. */
export const T976 = { on: true };
function critSpill(items: string[], champion: number | undefined, held: number[], keep: ReadonlySet<string>, quest: ReadonlySet<string>): { items: string[]; swaps: ItemSwap[] } {
  const out = [...items], swaps: ItemSwap[] = [], row = champion === undefined ? undefined : ITEM_WIN[String(champion)];
  if (!CRIT_SPILL.on || !row) return { items: out, swaps };
  const times = ALT_CHAMPS[String(champion)]?.kc?.x2 ? 2 : 1, pens = () => out.filter((x) => ALT_PEN_PCT.includes(x)).length;
  const cards = [...new Set(held.map(oneId))].reduce((s, h) => s + critOf(h), 0), crit = (it: string) => ITEM_CRIT[it] ?? 0;
  for (;;) {
    const spare = (out.reduce((s, x) => s + crit(x), 0) + cards) * times - 100;
    const from = out.map((x, i) => ({ x, i, v: winAt(row.b, x) ?? 0 })).filter(({ x }) => crit(x) > 0 && crit(x) * times <= spare && !ALT_CRIT_AMP.includes(x) && !(ALT_PEN_PCT.includes(x) && pens() === 1) && !keep.has(x) && !BOOTS.test(x)).sort((a, b) => a.v - b.v || b.i - a.i);
    let done = false;
    for (const { x, i } of from) {
      const pick = (kind: string | undefined, no: (n: string) => boolean = () => false) => bestWinItem(champion, held, out.filter((_, j) => j !== i), kind, quest, (n) => crit(n) > 0 || mixesSupport(n) || badSwap(out, i, n) || no(n)), still = (n: string) => !ITEM_TAGS[n]?.as && !ITEM_TAGS[n]?.ad;
      let it = pick(ITEM_KIND[x] ?? '-');
      if (it && T976.on && ITEM_TAGS[x]?.as && still(it)) it = pick(undefined, still);
      if (!it) continue;
      swaps.push({ out: x, in: it, why: 'الحرجة وصلت 100%:' }); out[i] = it; done = true; break;
    }
    if (!done) return { items: out, swaps };
  }
}
/** T939: on tanks by role a win swap brings no crit item unless the build or a held card has crit (owner 12-20), and never takes the only magic-resist or the only armor item. */
export const T939 = { on: true };
/** T952: see edit note above winItems: one defence item of a tank against an item with health that also fights. */
export const T952 = { on: true, min: 2 };
const fightsWithHealth = (out: readonly string[], i: number, it: string, champion: number | undefined): boolean => { const cur = out[i]!; return T952.on && cur !== 'Heartsteel' /* the owner: bought first by whoever grows with it */ && !['mr', 'armor'].some((t) => defends(cur, t) && !defends(it, t) && !out.some((x, j) => j !== i && !BOOTS.test(x) && defends(x, t))) && !!ALT_CHAMPS[String(champion)]?.roles.includes('tank') && (ITEM_KIND[cur] ?? 'none') === 'none' && !!ALT_ITEMS[cur]?.some((t) => t === 'hp' || t === 'armor' || t === 'mr') && ['ad', 'ap', 'both'].includes(ITEM_KIND[it] ?? '-') && !!ALT_ITEMS[it]?.includes('hp'); };
const tankGuard939 = (champion: number | undefined, held: readonly number[], out: readonly string[], i: number, it: string): boolean => {
  const c = ALT_CHAMPS[String(champion)]; if (!T939.on || !c?.roles.includes('tank') || c.sc.includes('crit')) return false;
  if (isCrit(it) && !out.some(isCrit) && !held.some((h) => critOf(h) > 0)) return true;
  if (c.roles[0] !== 'tank') return false;
  const has = (x: string, t: string): boolean => !BOOTS.test(x) && defends(x, t);
  return ['mr', 'armor'].some((t) => has(out[i]!, t) && !has(it, t) && out.filter((x) => has(x, t)).length === 1);
};
/** T969: a weak item often stayed with a card because two swaps were spent on others. A third may go past them, but it never takes boots or the first two items
 *  (owner's line 304), Heartsteel, his last mana item (line 62), or Infinity Edge / Lord Dominik's Regards of a crit build. */
export const T969 = { on: true };
/** T998: an item with neither attack damage nor ability power that serves attacks (attack speed or crit) belongs to an attack build: a losing Rapid Firecannon
 *  could only be traded for a tank item, never for an attack damage one. */
export const T998 = { on: true, min: 1.5, supp: true, second: true };
const attackOnly = (it: string): boolean => { const t = ITEM_TAGS[it] ?? ITEM_TAGS[canonItem(it)]; return (ITEM_KIND[it] ?? 'none') === 'none' && ((t?.as ?? 0) > 0 || (t?.crit ?? 0) > 0) && !defends(it, 'armor') && !defends(it, 'mr') && !((t?.hp ?? 0) > 0); };
const sameAttack = (out: readonly string[], a: string, b: string): boolean => T998.on && attackOnly(a) !== attackOnly(b) && [a, b].every((x) => attackOnly(x) || ITEM_KIND[x] === 'ad') && out.filter((x) => ITEM_KIND[x] === 'ad').length > out.filter((x) => ITEM_KIND[x] === 'ap').length;
const MANA969 = /Luden|Blackfire|Manamune|Muramana|Archangel|Seraph|Rod of Ages/;
const third969 = (out: readonly string[], i: number, it: string): boolean => {
  const cur = out[i]!;
  if (out.slice(0, i).filter((x) => !BOOTS.test(x)).length < 2 || cur === 'Heartsteel') return true;
  if (MANA969.test(cur) && !MANA969.test(it) && out.filter((x) => MANA969.test(x)).length === 1) return true;
  return /^(Infinity Edge|Lord Dominik's Regards)$/.test(cur) && out.filter(isCrit).length >= 3;
};
export function winItems(items: string[], champion: number | undefined, held: number[], lock: ReadonlySet<string> = new Set(), ban: ReadonlySet<string> = new Set(), quest: ReadonlySet<string> = new Set()): { items: string[]; swaps: ItemSwap[] } {
  const row = champion === undefined ? undefined : ITEM_WIN[String(champion)];
  const out = [...items], swaps: ItemSwap[] = [];
  if (!row) return { items: out, swaps };
  // T455 (Codex T454 P2): one card under two ids reads one row (its own id first, else a twin's)
  const hs = [...new Set(held.map(oneId))];
  const rowOf = (h: number) => row.c[String(h)] ?? Object.entries(row.c).find(([k]) => oneId(Number(k)) === h)?.[1];
  const bOf = (it: string) => winAt(row.b, it) ?? 0;
  const val = (it: string) => { const b = bOf(it); return hs.length ? hs.reduce((s, h) => s + (winAt(rowOf(h), it) ?? b), 0) / hs.length : b; };
  // T480 basis (Codex review 5: Mundo's Warmog's -5.9 on the card row against Randuin's base): per card both items from its row, else both from the base
  const gain = (cur: string, it: string) => !T480.basis ? val(it) - val(cur) : hs.length ? hs.reduce((s, h) => { const r = rowOf(h), a = winAt(r, it), c = winAt(r, cur); return s + (a !== undefined && c !== undefined ? a - c : bOf(it) - bOf(cur)); }, 0) / hs.length : bOf(it) - bOf(cur);
  let crossed = false; // T952
  for (let k = 0; k < ITEM_WIN_STEP.swaps + (T969.on ? 1 : 0); k++) {
    let best: { i: number; it: string; g: number } | undefined;
    const ldr953 = (it: string, i: number): number => (it === "Lord Dominik's Regards" && out[i] !== 'Infinity Edge' && out.includes('Infinity Edge') && out.filter(isCrit).length >= 3 ? 0.999 : 0); // T953: the owner's crit build carries it
    out.forEach((cur, i) => {
      if (BOOTS.test(cur) || lock.has(cur) || swaps.some((s) => s.in === cur)) return;
      for (const it of buys(row, champion)) {
        if (ban.has(it) || (routeKeep && ITEM_ROUTE[it] !== routeKeep) || hasItem(out, it) || out.some((x, j) => j !== i && clashes(x, it, quest))) continue;
        if (crossed && (cur === 'Heartsteel' || swaps.some((s) => s.out === it))) continue; // after it Heartsteel stays, and what gave way does not come back
        const attack = sameAttack(out, cur, it), cross = !attack && (ITEM_KIND[it] ?? '-') !== (ITEM_KIND[cur] ?? '-'); if (cross && (crossed || swaps.some((s) => s.out === 'Heartsteel') || !fightsWithHealth(out, i, it, champion))) continue;
        const g = gain(cur, it); if (g >= (cross ? T952.min : attack ? Math.max(T998.min, ITEM_WIN_STEP.min) : ITEM_WIN_STEP.min) && (!best || g + ldr953(it, i) > best.g + ldr953(best.it, best.i)) && !mixesSupport(it) && !badSwap(out, i, it) && !rareBlocked(row, champion, out, i, it) && !tankGuard939(champion, held, out, i, it) && !(k >= ITEM_WIN_STEP.swaps && third969(out, i, it))) best = { i, it, g };
      }
    });
    if (!best) break;
    if (!sameAttack(out, out[best.i]!, best.it) && (ITEM_KIND[best.it] ?? '-') !== (ITEM_KIND[out[best.i]!] ?? '-')) crossed = true;
    swaps.push({ out: out[best.i], in: best.it, why: held.length ? 'أقوى مع بطاقاتك:' : 'أقوى على بطلك:' });
    out[best.i] = best.it;
  }
  return { items: out, swaps };
}

/** T450 (owner 2026-12-13 «يبني حسب التعزيز الاول وترابطه»): the build answers the held cards. Up to CARD_SWAP.swaps of the line's
 *  items give way to an item of the same kind that his players buy (ITEM_WIN in-list) and that adds at least CARD_SWAP.min more win points
 *  with the held cards together (src/ai/cardItemWinData.ts: item x card interaction, pooled over champions, TRAIN only, FRESH-checked).
 *  These swaps are the cards' build, so they stay in the shown build (not optional). Boots stay; no unique-group clash. */
/** T476 (owner 2026-12-15: Ekko lost Dusk and Dawn to Lich Bane on Multishot): veto = the item's own number on the champion (ITEM_WIN b)
 *  can stop a card swap, never make one; the cards alone must reach min. On 51,950 held-out games the swaps it stops lost (K2 -1.24
 *  [-2.28, -0.19], K4 -1.06), kept swaps +2.0 vs +0.9 before; follow-win r k4 0.0306 -> 0.0312 (knowledge/codex-claude/T476-card-swap-base). */
/** T515: a swap never turns the build into another route (strictRoute): a crit line stayed named crit while its items became on-hit. And it
 *  never brings in what only a held quest makes (QUEST_MERGE). swapRoute: the build's route before the swaps, set by shownBuildIn. */
let swapRoute: string | undefined;
const MERGED_ITEMS = new Set(Object.values(QUEST_MERGE));
/** T527: what a card asks for without the items only a quest makes: the shop has no Wooglet's Witchcap (Upgrade Zhonya's put it in builds). */
const buyable = (xs: string[]): string[] => { const l = xs.filter((x) => !MERGED_ITEMS.has(x)); return l.length ? l : xs; };
/** T518: crit items need each other: a swap never leaves a crit build (3+ crit items) with fewer than 3. */
export const T518 = { on: true };
export const T1024 = { on: true };
const isCrit = (it: string): boolean => (ITEM_TAGS[it]?.crit ?? ITEM_TAGS[canonItem(it)]?.crit ?? 0) > 0;
/** T1024: Yun Tal Wildarrows earns its crit by attacks, so the tags have none for it; the item's own crit list does. Read only by this rule: the crit cap counts by itself. */
const critItem = (it: string): boolean => isCrit(it) || (ITEM_CRIT[it] ?? 0) > 0;
/** T949: armor or magic resist by the item's own numbers as well: Bandlepipes and Locket of the Iron Solari give both. */
const defends = (it: string, t: string): boolean => !!ALT_ITEMS[it]?.includes(t) || (ITEM_TAGS[it]?.[t] ?? 0) > 0;
const breaksCrit = (out: readonly string[], i: number, it: string): boolean => T518.on && isCrit(out[i]!) && !isCrit(it) && out.filter(isCrit).length === 3;
/** T1011, the owner's two Heartsteel rulings as rules. Sona («لا، خطأ»): a ranged champion who is no front liner does not stand near enemies, so no step brings Heartsteel in
 *  (one whose cards made the whole build a tank's, a fighter, a tank or a kit that grows with health may; a card that asks for it still gets it). Pyke («لا، خطأ»): his kit keeps no bonus health, so no Heartsteel and no tank build. */
export const T1011 = { on: true };
/** T1015: a mana mage whose ability power build holds no mana item at all gets one in place of his weakest free item: the one his players start with most often. Only where a mana
 *  item is what they start with (Azir's start with Nashor's Tooth), and never in a health build (Heartsteel, Warmog's). */
export const T1015 = { on: true };
const addMana = (out: readonly string[], champion: number | undefined, held: readonly number[], hard: ReadonlySet<string>, quest: ReadonlySet<string>): { i: number; in: string } | undefined => {
  if (!T1015.on || champion === undefined || !MANA_MAGES.has(champion) || out.some((x) => manaIn(x) || /^(Heartsteel|Warmog's Armor)$/.test(x))) return undefined;
  const core = out.filter((x) => !BOOTS.test(x)), of = (...k: string[]) => core.filter((x) => k.includes(ITEM_KIND[x] ?? '')).length;
  if (of('ap', 'both') < 3 || of('ap') <= of('ad')) return undefined;
  const first = Object.entries(FIRST_BUY[String(champion)] ?? {}).sort((a, b) => b[1] - a[1]);
  if (!first.length || !manaIn(first[0]![0]) || ITEM_KIND[first[0]![0]] !== 'ap') return undefined;
  const rec = ITEM_WIN[String(champion)], worth = (x: string) => winAt(rec?.c?.[held[0] ?? -1], x) ?? winAt(rec?.b, x) ?? 0;
  const free = [...out.keys()].filter((i) => !BOOTS.test(out[i]!) && !hard.has(out[i]!) && !quest.has(out[i]!)).sort((a, b) => worth(out[a]!) - worth(out[b]!));
  for (const [it] of first) { if (!manaIn(it) || ITEM_KIND[it] !== 'ap' || unused.has(it)) continue; const i = free.find((k) => !out.some((y, j) => j !== k && clashes(y, it, quest))); if (i !== undefined) return { i, in: it }; }
  return undefined;
};
const PYKE = '555';
const noHeart = (champ: string): boolean => { const k = ALT_CHAMPS[champ]; return T1011.on && !!k && (champ === PYKE || (k.has.includes('ranged') && !k.roles.some((r) => r === 'tank' || r === 'fighter') && !k.sc.includes('hp'))); };
/** T525: items nobody finishes on this champion or with a held card (Draw Your Sword makes him melee, so no Runaan's Hurricane). Set by shownBuild;
 *  no step brings one in, and one standing in the line gives its place. A card's own item and a bought item stay. */
let unused: ReadonlySet<string> = new Set();
const unusedFor = (champion: number | undefined, held: readonly number[], items: readonly string[]): Set<string> => new Set([...championUnused(champion), ...held.flatMap((h) => CARD_UNUSED[String(oneId(h))] ?? CARD_UNUSED[String(h)] ?? []),
  ...(MELEE_CARD.on && champion !== undefined && wasRanged(String(champion)) && held.some(takesRange) ? DISTANCE_ITEMS : []), ...(champion !== undefined && noHeart(String(champion)) && (String(champion) === PYKE || strictRoute([...items]) !== 'tank') ? ['Heartsteel'] : [])]); // T550: no step brings in an item that pays for distance
/** T977 (owner: «كل ساحر يبدأ بغرض مانا سحري», Ezreal starts with Manamune): no swap takes a mage's last mana item for one without mana while the build
 *  is on ability power, nor Ezreal's Manamune. The buy order can only put first what the swaps left. manaKeep: whose rule holds, set for the swaps. */
export const T977 = { on: true };
let manaKeep: 'mage' | 'ezreal' | undefined;
const manaIn = (it: string): boolean => ((ITEM_TAGS[it] ?? ITEM_TAGS[canonItem(it)])?.mana ?? 0) > 0;
const losesMana = (out: readonly string[], i: number, it: string): boolean => {
  if (!T977.on || !manaKeep) return false;
  if (manaKeep === 'ezreal') return canonItem(out[i]!) === canonItem('Manamune');
  const magic = (x: string): boolean => manaIn(x) && (!T986.on || ITEM_KIND[x] === 'ap' || ITEM_KIND[x] === 'both');
  if (!magic(out[i]!) || magic(it) || out.some((x, j) => j !== i && magic(x))) return false;
  const kinds = out.filter((x) => !BOOTS.test(x)).map((x) => ITEM_KIND[x]), n = (k: string) => kinds.filter((x) => x === k || x === 'both').length;
  return n('ap') > n('ad');
};
/** T1011 (owner, 2026-12-20: crit is bought only where the kit grows with it or a card asks for it): Infinity Edge pays for crit, so no swap brings it in with fewer
 *  than two other crit items (the swaps after it often take a single one away) in a build whose champion and cards have none. Set by shownBuild. */
let noCrit = false;
const hitsWith = (it: string): boolean => (ITEM_TAGS[it]?.onhit ?? 0) > 0;
/** T1011: an item that is mostly ability power does nothing for a kit without it. His cards' buyers bring it in only when its own effect works without ability power
 *  (Liandry's burn, Imperial Mandate's mark, a strike item), it heals or shields allies, or a held card gives ability power. */
const WORKS_BARE: readonly string[] = ["Liandry's Torment", 'Imperial Mandate'];
const deadPower = (champion: number | undefined, held: readonly number[], it: string, out: readonly string[]): boolean => {
  const k = ALT_CHAMPS[String(champion)]; if (!T1011.on || !k || k.sc.includes('ap') || ITEM_KIND[it] !== 'ap') return false;
  const n = (z: string): number => out.filter((x) => ITEM_KIND[x] === z || ITEM_KIND[x] === 'both').length; if (n('ap') > n('ad')) return false; // his build is on ability power already
  if (WORKS_BARE.includes(it) || ITEM_ROUTE[it] === 'supp' || ALT_ITEMS[it]?.includes('spellblade')) return false;
  return !held.some((h) => { const c = cardText(h); return !!c && [...c.g, ...c.h.flat(), ...c.s.flat()].includes('ap'); });
};
const growsWithCrit = (champion: number | undefined, held: readonly number[]): boolean => champion === undefined || !ALT_CHAMPS[String(champion)] || ALT_CHAMPS[String(champion)]!.sc.includes('crit')
  || held.some((h) => { const c = cardText(h); return !!CARD_CRIT[String(h)] || !!CARD_CRIT[String(oneId(h))] || (!!c && [...c.g, ...c.e, ...c.h.flat(), ...c.s.flat()].includes('crit')); });
/** T1022: Infinity Edge pays for crit, so it needs at least one other crit item beside it: no free swap brings it in alone and none takes the last one away. Not for a champion
 *  whose own kit gives crit chance (Yasuo, Yone, Tryndamere, Senna's souls) or with a card that gives it. Set by shownBuild. */
export const T1022 = { on: true };
const OWN_CRIT: readonly number[] = [157, 777, 23, 235];
let edgeNeeds = false;
const loneEdge = (out: readonly string[]): boolean => out.includes('Infinity Edge') && out.filter(isCrit).length < 2;
/** T1024 (owner: a crit build carries Infinity Edge and Lord Dominik's Regards): the tables weigh each item by itself, so a swap could take Infinity Edge out and leave the crit items it pays for. No free
 *  swap ends with three or more crit items and no Infinity Edge, unless his players do not buy it, and none takes the last armor penetration out of such a build. */
const noEdge = (out: readonly string[]): boolean => !out.includes('Infinity Edge') && out.filter(critItem).length >= 3;
const ARMOR_PEN: readonly string[] = ["Lord Dominik's Regards", 'Mortal Reminder', "Serylda's Grudge"];
const losesPen = (out: readonly string[], i: number, it: string): boolean => ARMOR_PEN.includes(out[i]!) && !ARMOR_PEN.includes(it) && !unused.has(out[i]!) && out.filter((x, j) => j !== i && critItem(x)).length + (critItem(it) ? 1 : 0) >= 3;
const badSwap = (out: readonly string[], i: number, it: string): boolean => {
  if (T1024.on && !unused.has('Infinity Edge') && !noEdge(out) && noEdge(out.map((x, j) => (j === i ? it : x)))) return true;
  if (T1024.on && losesPen(out, i, it)) return true;
  if (edgeNeeds && !loneEdge(out) && loneEdge(out.map((x, j) => (j === i ? it : x)))) return true;
  if (noCrit && it === 'Infinity Edge' && out.filter((x, j) => j !== i && isCrit(x)).length < 2) return true;
  if (losesMana(out, i, it)) return true;
  if (unused.has(it)) return true;
  if (breaksCrit(out, i, it)) return true;
  if (MERGED_ITEMS.has(it)) return true;
  // T1011 (owner on Kayle: the build is on-hit above all): an on-hit build does not give an on-hit item away for plain ability power (Nashor's Tooth for Shadowflame)
  if (T1011.on && swapRoute === 'onhit' && hitsWith(out[i]!) && ITEM_KIND[it] === 'ap' && !hitsWith(it)) return true;
  if (!swapRoute) return false;
  const r = strictRoute(out.map((x, j) => (j === i ? it : x)));
  return r !== undefined && r !== swapRoute;
};
/** T516: healing-and-shielding items and magic damage items are both 'ap' by kind, but they are two builds: a win or card swap keeps a damage
 *  build free of support items and a support build free of damage items (half a support build under Sorcerer's Shoes on Karma). A card pull may. */
export const T516 = { on: true };
const mixesSupport = (it: string): boolean => T516.on && swapRoute !== undefined && ITEM_ROUTE[it] !== undefined && (ITEM_ROUTE[it] === 'supp') !== (swapRoute === 'supp');
export const CARD_SWAP = { swaps: 2, min: 2, veto: true };
/** T553 (owner 2026-12-23 «ايوه»): a held card may bring in an item that is rare on the champion when the pair's win lead held on separate game sets. */
export const CARD_RARE = { on: true };
// T455 (Codex T454 P2): a card under two ids (Deft 22 / 1022) is one card: rows are read under the canonical id (twins averaged).
let cardWinCanon: Map<number, Record<string, number>> | undefined;
const cardWinRow = (id: number) => {
  if (!cardWinCanon) { const acc = new Map<number, Map<string, number[]>>();
    for (const [k, row] of Object.entries(CARD_ITEM_WIN)) { const c = oneId(Number(k)); const m = acc.get(c) ?? new Map<string, number[]>(); acc.set(c, m); for (const [it, v] of Object.entries(row)) m.set(it, [...(m.get(it) ?? []), v]); }
    cardWinCanon = new Map([...acc].map(([c, m]) => [c, Object.fromEntries([...m].map(([it, vs]) => [it, vs.reduce((a, b) => a + b, 0) / vs.length]))])); }
  return cardWinCanon.get(oneId(id));
};
export function cardSwaps(items: string[], champion: number | undefined, held: number[], lock: ReadonlySet<string> = new Set(), quest: ReadonlySet<string> = new Set()): { items: string[]; swaps: ItemSwap[] } {
  const row = champion === undefined ? undefined : ITEM_WIN[String(champion)];
  const out = [...items], swaps: ItemSwap[] = [];
  if (!row || !held.length || CARD_SWAP.swaps <= 0) return { items: out, swaps };
  const hs = [...new Set(held.map(oneId))];
  // T553: a held card may bring in an item rare on this champion that wins clearly more with the card, on the champions whose players hold both (src/ai/cardRareItemsData.ts)
  const pulls = (id: number) => (CARD_RARE.on ? CARD_RARE_ITEMS[String(id)] : undefined);
  const pull = (id: number, it: string) => { const p = pulls(id)?.[it]; return p && champion !== undefined && p.on.includes(champion) ? p.v : undefined; };
  const more = [...new Set(hs.flatMap((id) => Object.keys(pulls(id) ?? {}).filter((it) => pull(id, it) !== undefined)))].filter((x) => !buys(row, champion).includes(x));
  const val = (it: string) => hs.reduce((s, id) => s + ((more.includes(it) ? pull(id, it) : undefined) ?? winAt(cardWinRow(id), it) ?? 0), 0);
  for (let k = 0; k < CARD_SWAP.swaps; k++) {
    let best: { i: number; it: string; c: number } | undefined;
    out.forEach((cur, i) => {
      if (BOOTS.test(cur) || lock.has(cur) || swaps.some((s) => s.in === cur)) return;
      const now = val(cur);
      for (const it of [...buys(row, champion), ...more]) {
        if ((routeKeep && ITEM_ROUTE[it] !== routeKeep) || hasItem(out, it) || (ITEM_KIND[it] ?? '-') !== (ITEM_KIND[cur] ?? '-') || out.some((x, j) => j !== i && clashes(x, it, quest))) continue;
        const c = val(it) - now; if (c < CARD_SWAP.min || (CARD_SWAP.veto && c + (winAt(row.b, it) ?? 0) - (winAt(row.b, cur) ?? 0) < CARD_SWAP.min)) continue;
        if ((!best || c > best.c) && !mixesSupport(it) && !badSwap(out, i, it) && !rareBlocked(row, champion, out, i, it, more) && !tankGuard939(champion, held, out, i, it)) best = { i, it, c };
      }
    });
    if (!best) break;
    swaps.push({ out: out[best.i], in: best.it, why: `يفوز أكثر مع تعزيزاتك (+${Math.round(best.c)}%):` });
    out[best.i] = best.it;
  }
  return { items: out, swaps };
}

/** T492 (owner 2026-12-15 «اعتمد»): the build leans to what the holders of his cards buy. After cardSwaps, each held card may bring in ONE
 *  item its holders on this champion buy more than his other players (CARD_PULL), CARD_PULL_STEP.swaps in total. It replaces the item of the
 *  same group (ap / atk / tank) that no held card pulls and that has the lowest champion number, never one above CARD_PULL_STEP.keep,
 *  never boots, never a locked item. On unseen games owners of the pulled item beat owners of the replaced one by about 1.9 points. */
export const CARD_PULL_STEP = { swaps: 2, keep: 1, cross: true };
/** T1003: a pull from attack damage to ability power or back needs more than "his holders buy it": Jeweled Bracelet's holders include Ezreal's magic players, and
 *  their Rabadon's landed in his attack build. It is stopped when, on this champion's own numbers with that card (else without), the item it replaces or another
 *  item of that damage kind he buys does better in the place. An item without numbers is not stopped (ADAPt, Ethereal Weapon). */
export const T1003 = { on: true };
/** T1022: the damage kind by either of an item's names (Muramana, Manamune), and an item of attacks without attack damage (Runaan's Hurricane) is an attack item here. */
const kindSide = (it: string): string | undefined => { const k = ITEM_KIND[it] ?? ITEM_KIND[canonItem(it)], t = ITEM_TAGS[it] ?? ITEM_TAGS[canonItem(it)]; return T1022.on && k !== 'ap' && k !== 'both' && k !== 'ad' && !((t?.ap ?? 0) > 0) && ITEM_ROUTE[it] !== 'supp' && (isCrit(it) || (t?.as ?? 0) > 0) ? 'ad' : k; };
const worseAcross = (row: (typeof ITEM_WIN)[string], champion: number | undefined, card: number, out: readonly string[], i: number, it: string, quest: ReadonlySet<string>, held: readonly number[] = []): boolean => {
  const a = T1022.on ? kindSide(out[i]!) : ITEM_KIND[out[i]!], b = T1022.on ? kindSide(it) : ITEM_KIND[it]; if (!T1003.on || !((a === 'ad' && b === 'ap') || (a === 'ap' && b === 'ad'))) return false;
  const r = row.c[String(card)] ?? Object.entries(row.c).find(([k]) => oneId(Number(k)) === oneId(card))?.[1];
  // T1022: his other cards have a say too: worse than what it replaces on the average of the held cards with numbers for both
  if (T1022.on && held.length > 1) { const d = held.flatMap((h) => { const q = row.c[String(h)] ?? Object.entries(row.c).find(([k]) => oneId(Number(k)) === oneId(h))?.[1], n = winAt(q, it), o = winAt(q, out[i]!); return n !== undefined && o !== undefined ? [n - o] : []; }); if (d.length > 1 && d.reduce((x, y) => x + y, 0) < 0) return true; }
  const better = (x: string): boolean => { const n = winAt(r, it), o = winAt(r, x), pair = n !== undefined && o !== undefined ? [n, o] : [winAt(row.b, it), winAt(row.b, x)]; return pair[0] !== undefined && pair[1] !== undefined && pair[1] > pair[0]; };
  return [out[i]!, ...buys(row, champion).filter((x) => ITEM_KIND[x] === a && !hasItem([...out], x) && !out.some((y, j) => j !== i && clashes(y, x, quest)) && !badSwap(out, i, x) && !mixesSupport(x))].some(better);
};
export function pullSwaps(items: string[], champion: number | undefined, held: number[], lock: ReadonlySet<string> = new Set(), quest: ReadonlySet<string> = new Set()): { items: string[]; swaps: ItemSwap[] } {
  const out = [...items], swaps: ItemSwap[] = [];
  const row = champion === undefined ? undefined : ITEM_WIN[String(champion)], cp = champion === undefined ? undefined : CARD_PULL[String(champion)];
  if (!row || !cp || !held.length || CARD_PULL_STEP.swaps <= 0) return { items: out, swaps };
  const pulls: { it: string; r: number; z: number; by: number }[] = [];
  for (const h of new Set(held)) for (const [it, r, sh] of cp[String(h)] ?? cp[String(oneId(h))] ?? []) pulls.push({ it, r, z: r * sh, by: h });
  pulls.sort((a, b) => b.z - a.z);
  const wanted = new Set(pulls.map((p) => p.it)), used = new Set<number>();
  for (const p of pulls) {
    if (swaps.length >= CARD_PULL_STEP.swaps) break;
    if (used.has(p.by) || hasItem(out, p.it) || (routeKeep && ITEM_ROUTE[p.it] !== routeKeep) || deadPower(champion, held, p.it, out)) continue;
    let best: { i: number; b: number } | undefined;
    // T495: same group first; when the build has no item of the card's group (Lillia's all-AP build and Jak'Sho from Titan's Resolve),
    // the pulled item may take the place of the weakest item of another group.
    for (const same of CARD_PULL_STEP.cross ? [true, false] : [true]) {
      out.forEach((cur, i) => {
        if (BOOTS.test(cur) || lock.has(cur) || wanted.has(cur) || swaps.some((s) => s.in === cur) || (PULL_GROUP[cur] === PULL_GROUP[p.it]) !== same) return;
        const b = winAt(row.b, cur) ?? 0; if (b > CARD_PULL_STEP.keep || out.some((x, j) => j !== i && clashes(x, p.it, quest))) return;
        if ((!best || b < best.b) && !mixesSupport(p.it) && !badSwap(out, i, p.it) && !tankGuard939(champion, held, out, i, p.it) && !worseAcross(row, champion, p.by, out, i, p.it, quest, held)) best = { i, b };
      });
      if (best) break;
    }
    if (!best) continue;
    swaps.push({ out: out[best.i], in: p.it, why: `من أخذ تعزيزك يشتريه أكثر من غيره (×${p.r.toFixed(1)}) ويفوز به:` });
    out[best.i] = p.it; used.add(p.by);
  }
  return { items: out, swaps };
}

/** Night 12-05 (owner «تقترح افضل ايتمات», «مضطرين يشترونها عشان التيم اللي ضدهم»): the line's boots answer the enemy. With the enemy team
 *  known, the boots become the pair that wins at least BOOTS_WIN_MIN points more on this champion against this many magic damage dealers
 *  (3+ or fewer; src/ai/bootsWinData.ts). Only boots 10%+ of his players buy, of the same kind: magic boots (the line's magic
 *  penetration) and attack-speed boots stay in their kind; the other boots trade among themselves. Measured (knowledge/tree-improve-
 *  2026-12-05, phase 4c, the strict kind): learned on even ids, on odd ids following the boots goes with winning r 0.0023 -> 0.0037,
 *  gain [0.0005, 0.0023]; own performance +0.0016 [0.0004, 0.0026], absorbed per gold +0.0098, damage per gold unchanged. A looser kind
 *  (magic or attack-speed boots could become defensive) won more (+0.0023) but cost damage per gold (-0.0033), and took an AP line's
 *  Sorcerer's Shoes away. */
export const BOOTS_WIN_MIN = 1;
export function winBoots(items: string[], champion: number | undefined, enemy: EnemyCounts | undefined): { items: string[]; swaps: ItemSwap[] } {
  const row = champion === undefined ? undefined : BOOTS_WIN[String(champion)];
  const i = items.findIndex((x) => BOOTS.test(x));
  if (!row || !enemy || i < 0) return { items: [...items], swaps: [] };
  const many = (enemy.magic ?? 0) >= 3, t = many ? row.m : row.p, cur = items[i]!, kind = (b: string) => BOOT_KIND[b] ?? 'none';
  let best: { it: string; g: number } | undefined;
  for (const b of row.in) {
    if (b === cur || kind(b) !== kind(cur)) continue;
    const g = (t[b] ?? 0) - (t[cur] ?? 0); if (g >= BOOTS_WIN_MIN && (!best || g > best.g)) best = { it: b, g };
  }
  if (!best) return { items: [...items], swaps: [] };
  const out = [...items]; out[i] = best.it;
  return { items: out, swaps: [{ out: cur, in: best.it, why: many ? 'أفضل ضد السحر:' : 'أفضل ضد هذا الخصم:' }] };
}

/** T451 (FRESH layer test, knowledge/codex-claude/T450-aug-item-win/layer-test.mjs, duration-controlled): players who end with the swapped-in
 *  item win more than those who keep the line's item for the win swaps (+2.0 pts), boots (+2.3) and card swaps (+1.0 at 4 cards); less for
 *  enemy counters (-2.7); paired items show nothing (-0.1). So win, boots and card swaps stay in the shown build; counters, paired items and
 *  stat pulls stay optional suggestions.
 *  T448 (Codex T446 root audit: the adapted build matched players' final items 4/5 for 10-14% against 42-45% for its line): the line's
 *  core stays; besides a held card's own items (quests, needs), at most ADAPT_FLEX.slots items change, by priority: an enemy counter, a
 *  held card's paired item, a win swap, a stat pull. The others go back to the line's item in that place and stay as optional suggestions
 *  (ItemSwap.opt). Measured on FRESH (knowledge/goal-scoreboard): slots 0 -> shown build matches final items 4/5 for 42.4% (all changes:
 *  10.6%), and following it goes with winning as much (r 0.0156 vs 0.0159). The screens pass ADAPT_FLEX.slots; the default keeps the old
 *  behavior for direct callers. */
export const ADAPT_FLEX = { slots: 0 };
type Need = { card: string; items: string[]; all?: boolean; soft?: boolean };
/** T877: the merged items he holds (Wooglet's Witchcap, Void Immolation, Ultra Hydra), each with the items it was made of. */
const mergedOwned = (owned: readonly string[]): { into: string; parts: string[] }[] => Object.entries(QUEST_MERGE).filter(([, into]) => owned.includes(into)).map(([k, into]) => ({ into, parts: k.split('|') }));
const isQuest = (n: Need, m: { parts: string[] }): boolean => !!n.all && n.items.join('|') === m.parts.join('|');
/** T880: the card each merged item comes from: holding the item says he has the card, added on the page or not. */
const QUEST_CARD: Record<string, number> = { "Wooglet's Witchcap": 1156, 'Void Immolation': 1361, 'Ultra Hydra': 2141 };
/** One item by two names: as the shop sells it or as the tables name it (Whispering Circlet, Diadem of Songs). */
const sameItem = (a: string, b: string): boolean => canonItem(shopName(a)) === canonItem(shopName(b));
/** T880: an optional swap still means something: its item is not in the build, the one it replaces is, and it can stand beside the rest. */
const openSwap = (items: readonly string[], s: { in: string; out: string }, quest: ReadonlySet<string> = new Set()): boolean => !items.some((x) => sameItem(x, s.in)) && items.some((x) => sameItem(x, s.out)) && !items.some((x) => !sameItem(x, s.out) && clashes(tableName(x), tableName(s.in), quest));
/** What he bought that is a finished item of the lists. T877: the basic pair is a part, not the boots of a build. */
const knownItem = (n: string): boolean => n !== 'Boots' && (BOOTS.test(n) || ITEM_KIND[n] !== undefined || PULL_GROUP[n] !== undefined);
/** T880: the build without what a merge makes room for later: none of those can be the first item he buys. */
export const beforeMerge = (b: { items: string[]; merged?: { freed: string[] }[] }): string[] => { const later = new Set((b.merged ?? []).flatMap((m) => m.freed)); return b.items.filter((x) => !later.has(x)); };
/** T877: a merge already made: the build is worked out as if he held the parts, then they are one item again, his, and the places they left show what comes next. */
function afterMerge(made: { into: string; parts: string[] }[], needAll: Need[], owned: readonly string[], spare: readonly string[], run: (need: Need[], own: string[]) => { items: string[]; swaps: ItemSwap[]; merged?: QuestMerge[] }): { items: string[]; swaps: ItemSwap[]; merged?: QuestMerge[] } {
  const need = [...needAll, ...made.filter((m) => !needAll.some((n) => isQuest(n, m))).map((m) => ({ card: m.into, items: m.parts, all: true }))];
  const b = run(need, [...owned.filter((o) => !made.some((m) => m.into === o)), ...made.flatMap((m) => m.parts)]);
  let items = b.items;
  for (const m of made) { const at = items.findIndex((x) => m.parts.includes(x)); items = items.flatMap((x, i) => (i === at ? [m.into] : m.parts.includes(x) ? [] : [x])); if (at < 0) items = [m.into, ...items]; }
  // T880: a full bag with the parts counted again is more than six, so a bought item may have lost its place: it takes one the merge freed
  const his = (x: string) => made.some((m) => m.into === x) || owned.some((o) => sameItem(o, x));
  const wanted = (x: string) => needAll.some((n) => !n.soft && n.items.some((i) => sameItem(i, x))), gone = new Map<string, string>();
  const full = made.length + owned.map(tableName).filter((n) => knownItem(n) && !made.some((m) => m.into === n)).length >= 6; // six finished items, no boots among them: no place is left for boots
  for (const it of owned.map(tableName).filter((n) => knownItem(n) && !made.some((m) => m.into === n) && !items.some((x) => sameItem(x, n)))) {
    const free = items.filter((x) => !his(x) && (full || BOOTS.test(x) === BOOTS.test(it)));
    const to = free.find((x) => clashes(tableName(x), it, new Set())) ?? free.filter((x) => !wanted(x)).pop() ?? free.pop();
    if (to === undefined) continue;
    items[items.indexOf(to)] = shopName(it); gone.set(to, shopName(it));
  }
  const merged = b.merged?.filter((q) => !made.some((m) => m.into === q.into) && q.items.every((i) => items.some((x) => sameItem(x, i)))).map((q) => ({ ...q, freed: q.freed.map((x) => gone.get(x) ?? x) }));
  // two merges at once can leave the line short of six: the line's own items come back, then the usual ones of his damage
  for (const it of spare) { if (items.length - (merged ?? []).reduce((t, q) => t + q.slots, 0) >= 6) break; if (!BOOTS.test(it) && !made.some((m) => m.parts.includes(it)) && !items.some((x) => clashes(tableName(x), it, new Set()) || sameItem(x, it))) items.push(shopName(it)); }
  return { items, swaps: b.swaps.filter((s) => !made.some((m) => m.parts.includes(s.in)) && (s.opt ? openSwap(items, s) : items.some((x) => sameItem(x, s.in)))), ...(merged?.length ? { merged } : {}) };
}
export function adaptItems(items: string[], me: { damage: string; frontline: boolean }, enemy?: EnemyCounts, needAll: { card: string; items: string[]; all?: boolean; soft?: boolean }[] = [], win?: { champion?: number; held: number[] }, flexSlots = Infinity, owned: readonly string[] = []): { items: string[]; swaps: ItemSwap[]; merged?: QuestMerge[] } {
  const made = mergedOwned(owned);
  // T880: a merged item whose card he did not add: the alternate line is made again with that card, so it has room for the parts
  const silent = made.filter((m) => !needAll.some((n) => isQuest(n, m)));
  if (silent.length && win && ALT_BUILT.has(items)) items = altLineFor(win.champion, [...win.held, ...silent.map((m) => QUEST_CARD[m.into])])?.items ?? items;
  if (made.length && (ALT_BUILT.has(items) || Number.isFinite(flexSlots))) return afterMerge(made, needAll, owned, [...items, ...FILLERS[me.frontline ? 'tank' : me.damage === 'magic' ? 'magic' : 'physical']].filter((x) => !unusedFor(win?.champion, win?.held ?? [], items).has(x)), (need, own) => adaptItems(items, me, enemy, need, win, flexSlots, own));
  if (ALT_BUILT.has(items)) return altShown(items, needAll, owned);
  if (Number.isFinite(flexSlots)) return shownBuild(items, me, enemy, needAll, win, owned);
  const first = win ? winItems(items, win.champion, win.held) : { items, swaps: [] };
  const feet = win ? winBoots(first.items, win.champion, enemy) : { items: first.items, swaps: [] };
  const out = [...feet.items], swaps: ItemSwap[] = [...first.swaps, ...feet.swaps];
  const need = needAll.filter((n) => !n.soft), soft = needAll.filter((n) => n.soft);
  questItems = new Set(need.flatMap((n) => (n.all ? n.items : [])));
  let slot = out.length - 1;
  // A held card's own item comes first: it is the card's point (an upgrade, a quest).
  const pinned = new Set(need.flatMap((n) => n.items));
  for (const n of need) {
    const add = n.all ? n.items.filter((i) => !out.includes(i)) : n.items.some((i) => out.includes(i)) ? [] : [buyable(n.items)[0]];
    for (const item of add) {
      while (slot >= 1 && (BOOTS.test(out[slot]) || pinned.has(out[slot]))) slot--;
      if (slot < 1) break;
      swaps.push({ out: out[slot], in: item, why: `تعزيز ${n.card} يحتاج ${(n.all ? n.items : buyable(n.items)).join(n.all ? ' و' : ' أو ')}.` });
      out[slot] = item;
      slot--;
    }
  }
  // T427: every counter the enemy calls for stays through the stat pass (Codex review 2), the one already in the line too.
  const counters = new Set<string>();
  if (enemy) {
    const magic = me.damage === 'magic', crit = items.some((i) => (ITEM_CRIT[i] ?? 0) > 0);
    const needs: [boolean, string, string][] = [
      [(enemy.healers ?? 0) >= 2, magic ? 'Morellonomicon' : me.frontline ? 'Thornmail' : crit ? 'Mortal Reminder' : 'Chempunk Chainsword', 'ضد العلاج:'],
      [enemy.tanks >= 3, magic ? 'Void Staff' : me.frontline ? 'Black Cleaver' : crit ? "Lord Dominik's Regards" : "Serylda's Grudge", 'ضد المدرّعين:'],
      [(enemy.magic ?? 0) >= 3, me.frontline ? 'Force of Nature' : magic ? "Banshee's Veil" : 'Maw of Malmortius', 'ضد السحر:'],
    ];
    // T531: where his players were counted, the counter is the item they buy more against such a team and that fits the build's damage; when
    // they add none there is no suggestion (Maw of Malmortius was told to Miss Fortune, 1% of whose players buy it against 3+ magic foes).
    const buys = win?.champion === undefined ? undefined : COUNTER_BUY[String(win.champion)];
    const kindOf = out.map((n) => ITEM_KIND[n]), nAp = kindOf.filter((k) => k === 'ap').length, nAd = kindOf.filter((k) => k === 'ad').length;
    const suits = (i: string) => { const k = ITEM_KIND[i]; return k === 'ap' ? nAp >= nAd : k === 'ad' ? nAd >= nAp : true; };
    const rows = needs.map(([need, item, why], k): [boolean, string | undefined, string] => {
      const list = buys?.[(['h', 't', 'm'] as const)[k]!];
      return [need, list ? list.find((i) => out.includes(i)) ?? list.find((i) => suits(i) && !out.some((x) => clashes(x, i, questItems))) : item, why];
    });
    for (const [need, item, why] of rows) {
      if (!item) continue;
      if (need) counters.add(item);
      if (!need || out.includes(item)) continue;
      // Codex review (T312): a card's own item stays too.
      while (slot >= 2 && (BOOTS.test(out[slot]) || pinned.has(out[slot]) || swaps.some((s) => s.in === out[slot]))) slot--;
      if (slot < 2) break;
      swaps.push({ out: out[slot], in: item, why });
      out[slot] = item;
      slot--;
    }
  }
  // T312: last, the items a held card is measured stronger with, one per card, when none is in the build yet and its damage kind fits
  // the build's (an ap item never enters an ad build). They come after the enemy counters (Codex review), so they never push a counter out,
  // never sit over a card's own item, a counter, an item another card already found in the build, or the first item, and never clash
  // with a unique group already held. A tie in the build's kinds is broken by the champion's declared damage.
  const kinds = out.map((n) => ITEM_KIND[n]), ap = kinds.filter((k) => k === 'ap' || k === 'both').length, ad = kinds.filter((k) => k === 'ad' || k === 'both').length;
  const lean = ap > ad ? 'ap' : ad > ap ? 'ad' : me.damage === 'magic' ? 'ap' : me.damage === 'physical' ? 'ad' : 'any';
  const fits = (item: string) => { const k = ITEM_KIND[item]; return k === 'none' || k === 'both' || lean === 'any' || k === lean; };
  const kept = new Set<string>();
  for (const n of soft) { const have = n.items.find((i) => out.includes(i)); if (have) kept.add(have); }
  for (const n of soft) {
    if (n.items.some((i) => out.includes(i))) continue;
    // T532: only an item his players finish with the card, the most bought first
    const row = win?.champion === undefined ? undefined : PAIR_BUY[n.card], list = row ? row[String(win!.champion)] ?? [] : n.items;
    const item = list.find((i) => fits(i) && !out.some((x) => groupOf(i)?.includes(x)));
    if (!item) continue;
    while (slot >= 1 && (BOOTS.test(out[slot]) || pinned.has(out[slot]) || kept.has(out[slot]) || swaps.some((s) => s.in === out[slot]))) slot--;
    if (slot < 1) break;
    swaps.push({ out: out[slot], in: item, why: `مع ${n.card} يقوى ${item}: قيس في مبارياتنا.` });
    out[slot] = item;
    kept.add(item);
    slot--;
  }
  const clean = uniqueOnly(out, swaps, me);
  if (!win) return clean;
  // T427 (owner 2026-12-07 «اعتمد»): last, on the cleaned line, the held cards' stat pulls (src/app/statItems.ts). A card's own item, an
  // enemy counter, every item an earlier step brought in, and the boots when they were weighed against this enemy (winBoots) stay. The
  // stat pass checks clashes itself (one unique group, or one item under two names), so it adds no conflict to the line.
  const lock = new Set([...pinned, ...kept, ...counters, ...clean.swaps.map((s) => s.in)]);
  if (enemy && win.champion !== undefined && BOOTS_WIN[String(win.champion)]) for (const n of clean.items) if (BOOTS.test(n)) lock.add(n);
  const st = statItems(clean.items, win.held, lock, questItems);
  return { items: st.items, swaps: [...clean.swaps, ...st.swaps.map((s) => ({ out: s.out, in: s.in, why: s.why }))] };
}

/** T515: a Tear item that finished charging has a new name in the game; the builds and the win tables know it by the name it is bought under. */
/** T517: a build named after its items («بلد X وY») is named after the items it shows: a swapped or replaced item leaves the name, the next shown item takes its place. */
export function buildName(name: string, shown: readonly string[]): string {
  const parts = name.startsWith('بلد ') ? name.slice(4).split(' و') : [];
  if (!parts.length || !parts.every((p) => /^[A-Za-z]/.test(p))) return name;
  const items = shown.map(shopName), kept = parts.map(shopName).filter((p) => items.includes(p));
  const rest = items.filter((x) => !kept.includes(x) && !BOOTS.test(x));
  return `بلد ${[...kept, ...rest].slice(0, parts.length).join(' و')}`;
}
/** T519: «يبنيه 9% … (4 من 5 قطع) ويفوزون 53%» speaks of players who built 4 of the line's 5 items. When the shown build keeps fewer, the sentence says the share belongs to the original build and how many items changed. */
export function buildWhy(line: { name: string; why: string; items: readonly string[] }, shown: readonly string[], tree?: CompactTree, held: readonly number[] = []): string {
  const ans = ALT_ANSWERS.get(line.items);   // T791: only the answers still in the shown build
  if (ans) return answersLine(ans.counters.filter((c) => shown.map(shopName).includes(shopName(c.item)))) ?? ans.plain;
  if (!/^يبنيه \d/.test(line.why)) return tree && !holdsLine(tree, held, line) ? `إذا جاءتك بطاقاته: ${line.why}` : line.why;
  const items = shown.map(shopName), core = line.items.map(shopName).filter((x) => !BOOTS.test(x)), kept = core.filter((x) => items.includes(x)).length;
  return kept >= 4 ? line.why : `أصله بلد ${line.why.replace(/\.$/, '')}، وتغيّر منه هنا ${core.length - kept} أغراض.`.replace('تغيّر منه هنا 2 أغراض', 'تغيّر منه هنا غرضان').replace('تغيّر منه هنا 1 أغراض', 'تغيّر منه هنا غرض');
}
export const shopName = (n: string): string => (canonItem(n) === 'Rite Of Ruin' ? 'Rite of Ruin' : canonItem(n));
/** T515: the name the builds and the win tables use for a bought item (they hold Diadem of Songs, never its shop name). */
const tableName = (n: string): string => (n === 'Whispering Circlet' ? 'Diadem of Songs' : canonItem(n));
/** T515 (owner 2026-12-17 «اعمل على تحسين الايتمات واختيارها»): the finished items he bought take their places in the build (out is changed in
 *  place), so the rest of the build completes them. A bought item replaces, in this order: the boots (bought boots), the item it clashes with,
 *  the weakest item of its group on the champion, the weakest item left. A held card's own items are never replaced. Returns what he owns
 *  in the build, under the build's names. */
export function placeOwned(out: string[], owned: readonly string[], champion: number | undefined, keep: ReadonlySet<string>, quest: ReadonlySet<string> = new Set()): string[] {
  const row = champion === undefined ? undefined : ITEM_WIN[String(champion)], mine = new Set<string>();
  const known = owned.map(tableName).filter(knownItem);
  for (const it of known) { const at = out.find((x) => canonItem(x) === canonItem(it)); if (at) mine.add(at); }
  for (const it of known) {
    if (hasItem(out, it)) continue;
    const free = out.map((x, i) => ({ x, i })).filter(({ x }) => !keep.has(x) && !mine.has(x) && BOOTS.test(x) === BOOTS.test(it));
    const clash = out.map((x, i) => ({ x, i })).filter(({ x }) => !mine.has(x) && clashes(x, it, quest)); // two bought items that clash are both in his bag, so both stay
    if (clash.some(({ x }) => keep.has(x))) continue;
    const same = free.filter(({ x }) => PULL_GROUP[x] === PULL_GROUP[it]);
    const pool = clash.length ? clash : same.length ? same : free;
    if (!pool.length) continue;
    const b = (x: string) => winAt(row?.b, x) ?? 0;
    // on a tie the later item gives way: the line's first items are its core
    const best = pool.reduce((m, p) => (b(p.x) <= b(m.x) ? p : m));
    out[best.i] = it; mine.add(it);
  }
  return [...mine];
}
/** T515: what he already bought comes first, so the first item after it is the next to buy. */
export const boughtFirst = (order: readonly string[], owned: readonly string[]): string[] => { const mine = new Set(owned.map(shopName)); return [...order.filter((n) => mine.has(shopName(n))), ...order.filter((n) => !mine.has(shopName(n)))]; };
/** T515: the line his purchases belong to: another of the champion's lines that holds at least 2 more of his bought items than the line his
 *  cards point to (two magic items bought on a physical line); else the line itself. */
export const OWNED_LINE_LEAD = 2;
export function lineForOwned<T extends { name: string; why: string; items: string[] }>(tree: CompactTree, line: T, owned: readonly string[]): T {
  if (ALT_BUILT.has(line.items)) return line; // the alternate tree's build keeps its own items; his bought ones take their places when shown
  const core = owned.map(tableName).filter((n) => !BOOTS.test(n)), n = (items: string[]) => core.filter((x) => hasItem(items, x)).length;
  let best = line, most = n(line.items) + OWNED_LINE_LEAD - 1;
  for (const [name, why, items] of [...tree.lines, ...(tree.hx?.l ?? [])]) if (n(items) > most) { most = n(items); best = { ...line, name, why, items }; }
  return best;
}

/** T455 (Codex T454 P1/P2): the shown build, one plan in a fixed order so no later step undoes an earlier one: (1) a held card's own items
 *  (quests: every item; else one), and any line item that clashes with them gives way to a filler; (2) card swaps (T450), never over a
 *  card's own item; (3) measured win swaps (T413), never over (1)-(2) nor bringing back what (2) took out; (4) measured boots (winBoots).
 *  Enemy counters, paired items and stat pulls are optional suggestions, kept only when they would replace an item that is in the shown
 *  build and bring no clash. The notes are the swaps whose item is in the final build. */
/** T462 (self-review: Lillia's tank build turned back to Rabadon's): a build switched to a route by the held cards (T459) keeps it: the
 *  win and card swaps, measured over all the champion's players (mostly its usual route), may only bring items of that route. */
let routeKeep: string | undefined;
export const ROUTE_KEEP = { on: true };
// the item lists routeSwitch returned, with the route it switched to (by reference: a tree line with the same items is not switched).
// Review 2026-12-14: 6 templates (904 onhit/tank, 233 tank, 81/122/48 onhit) are not their route by strictRoute, so the route is kept here.
const SWITCHED = new WeakMap<string[], string>();
/** A build's route: the route a switch chose for it, else strictRoute. */
export const routeOfItems = (items: string[]) => SWITCHED.get(items) ?? strictRoute(items);
/** The alternate tree's build as shown: a held card's own items stay (a missing one takes the last free slot), what he bought takes the place
 *  of the item it clashes with, else of the last free item of its kind (boots for boots). No measured swap. */
function altShown(items: string[], needAll: { card: string; items: string[]; all?: boolean; soft?: boolean }[], owned: readonly string[]): { items: string[]; swaps: ItemSwap[]; merged?: QuestMerge[] } {
  const need = needAll.filter((n) => !n.soft), quest = new Set(need.flatMap((n) => (n.all ? n.items : [])));
  questItems = quest;
  const out = [...items], hard = new Set<string>(), applied: ItemSwap[] = [];
  // T791: the place an item from outside takes: from the end, an item that answers nothing (never one of the first three), then the least pressing answer, then from the end
  const answers = (ALT_ANSWERS.get(items)?.counters ?? []).filter((c) => !c.had).map((c) => canonItem(c.item)), boots0 = items.filter((x) => BOOTS.test(x)).length;
  const place = (ok: (k: number) => boolean): number => {
    const free = out.map((_, k) => k).filter(ok).reverse();
    if (!answers.length) return free[0] ?? -1;
    const rank = (k: number) => answers.indexOf(canonItem(out[k]));
    return free.find((k) => k >= ALT_COUNTER.core + boots0 && rank(k) < 0) ?? free.filter((k) => rank(k) >= 0).sort((a, b) => rank(b) - rank(a))[0] ?? free[0] ?? -1;
  };
  for (const n of need) {
    for (const i of n.items) if (hasItem(out, i)) hard.add(out.find((x) => canonItem(x) === canonItem(i))!);
    const add = n.all ? n.items.filter((i) => !hasItem(out, i)) : n.items.some((i) => hasItem(out, i)) ? [] : [n.items.find((i) => hasItem([...owned], i)) ?? buyable(n.items)[0]];
    for (const item of add) {
      const slot = place((k) => k >= 1 && !BOOTS.test(out[k]) && !hard.has(out[k]));
      if (slot < 1 || item === undefined) break;
      applied.push({ out: out[slot], in: item, why: `تعزيز ${n.card} يحتاج ${(n.all ? n.items : buyable(n.items)).join(n.all ? ' و' : ' أو ')}.` });
      out[slot] = item; hard.add(item);
    }
  }
  const mine = new Set<string>(), known = owned.map(tableName).filter(knownItem);
  for (const it of known) { const at = out.find((x) => canonItem(x) === canonItem(it)); if (at) mine.add(at); }
  for (const it of known) {
    if (hasItem(out, it)) continue;
    const clash = out.findIndex((x) => !mine.has(x) && !hard.has(x) && clashes(x, it, quest));
    let at = clash;
    if (at < 0) at = place((k) => !hard.has(out[k]) && !mine.has(out[k]) && BOOTS.test(out[k]) === BOOTS.test(it));
    if (at < 0) continue;
    out[at] = it; mine.add(it);
  }
  const merged: QuestMerge[] = [];
  if (T481.on) for (const n of need) {
    const into = n.all ? QUEST_MERGE[n.items.join('|')] : undefined;
    if (into && n.items.every((i) => hasItem(out, i))) merged.push({ card: n.card, items: n.items.map((i) => out.find((x) => canonItem(x) === canonItem(i)) ?? i), into, slots: n.items.length - 1, freed: [] });
  }
  if (merged.length) { // T877: what goes past six before the merge takes the places it frees, from the end of the line
    const parts = new Set(merged.flatMap((m) => m.items)), later = out.filter((x) => !BOOTS.test(x) && !parts.has(x) && !mine.has(x));
    const late = [...later.filter((x) => hard.has(x)), ...later.filter((x) => !hard.has(x))].slice(-Math.max(0, out.length - 6) || out.length); // T880: a card's own item waits only when nothing else can
    for (const m of merged) m.freed = late.splice(0, m.slots).map(shopName);
  }
  const named = (s: ItemSwap): ItemSwap => ({ ...s, in: shopName(s.in), out: shopName(s.out) });
  return { items: out.map(shopName), swaps: applied.filter((s) => out.includes(s.in)).map(named), ...(merged.length ? { merged } : {}) };
}
function shownBuild(items: string[], me: { damage: string; frontline: boolean }, enemy: EnemyCounts | undefined, needAll: { card: string; items: string[]; all?: boolean; soft?: boolean }[], win?: { champion?: number; held: number[] }, owned: readonly string[] = []): { items: string[]; swaps: ItemSwap[]; merged?: QuestMerge[] } {
  routeKeep = ROUTE_KEEP.on ? SWITCHED.get(items) : undefined;
  unused = unusedFor(win?.champion, win?.held ?? [], items); noCrit = T1011.on && !growsWithCrit(win?.champion, win?.held ?? []); edgeNeeds = T1022.on && win?.champion !== undefined && !OWN_CRIT.includes(win.champion) && !win.held.some((h) => !!CARD_CRIT[String(h)] || !!CARD_CRIT[String(oneId(h))]);
  try { return shownBuildIn(items, me, enemy, needAll, win, owned); } finally { routeKeep = undefined; swapRoute = undefined; unused = new Set(); noCrit = false; }
}
function shownBuildIn(items: string[], me: { damage: string; frontline: boolean }, enemy: EnemyCounts | undefined, needAll: { card: string; items: string[]; all?: boolean; soft?: boolean }[], win?: { champion?: number; held: number[] }, owned: readonly string[] = []): { items: string[]; swaps: ItemSwap[]; merged?: QuestMerge[] } {
  const need: typeof needAll = [...needAll.filter((n) => !n.soft), ...ownerNeeds(win?.champion, win?.held ?? [], items)];
  const quest = new Set(need.flatMap((n) => (n.all ? n.items : [])));
  questItems = quest;
  const out = [...items], applied: ItemSwap[] = [], hard = new Set<string>(), pushed = new Map<string, string[]>();
  let slot = out.length - 1;
  const manaRule = win?.champion === 81 ? (x: string) => canonItem(x) === canonItem('Manamune') : win?.champion !== undefined && MANA_MAGES.has(win.champion) ? (x: string) => manaIn(x) && ITEM_KIND[x] === 'ap' : undefined;
  const manaItem = T986.on && T977.on && manaRule ? out.find(manaRule) : undefined;
  for (const n of need) {
    // T530: the line answers the card with one item and he bought another that answers it: his takes its place
    const own = n.all ? undefined : n.items.find((i) => hasItem([...owned], i)), other = out.findIndex((x) => n.items.some((i) => canonItem(i) === canonItem(x)));
    if (own && other >= 0 && !hasItem(out, own) && !hard.has(out[other])) out[other] = own;
    for (const i of n.items) if (hasItem(out, i)) hard.add(out.find((x) => canonItem(x) === canonItem(i))!);
    const add = n.all ? n.items.filter((i) => !hasItem(out, i)) : n.items.some((i) => hasItem(out, i)) ? [] : [n.items.find((i) => hasItem([...owned], i)) ?? pickNeed(buyable(n.items), out, win?.champion)] /* T529: one he already bought answers the card */;
    for (const item of add) {
      while (slot >= 1 && (BOOTS.test(out[slot]) || hard.has(out[slot]))) slot--;
      if (manaItem && slot >= 1 && out[slot] === manaItem) { const o = [...out.keys()].reverse().find((j) => j >= 1 && j < slot && !BOOTS.test(out[j]) && !hard.has(out[j])); if (o !== undefined) { out[slot] = out[o]!; out[o] = manaItem; } }
      if (slot < 1) break;
      // T955: a tank's only armor or magic resist item, and Heartsteel, stay while another slot can give way
      const only955 = (i: number): boolean => out[i] === 'Heartsteel' || ['mr', 'armor'].some((t) => !BOOTS.test(out[i]!) && defends(out[i]!, t) && !defends(item, t) && !out.some((x, j) => j !== i && !BOOTS.test(x) && defends(x, t)));
      if (win?.champion !== undefined && ALT_CHAMPS[String(win.champion)]?.roles[0] === 'tank' && only955(slot)) { let i = slot - 1; while (i >= 1 && (BOOTS.test(out[i]!) || hard.has(out[i]!) || only955(i))) i--; if (i >= 1) { const keep = out[slot]!; out[slot] = out[i]!; out[i] = keep; } }
      applied.push({ out: out[slot], in: item, why: `تعزيز ${n.card} يحتاج ${(n.all ? n.items : buyable(n.items)).join(n.all ? ' و' : ' أو ')}.` });
      if (n.all) pushed.set(n.card, [...(pushed.get(n.card) ?? []), out[slot]]); // T481: what a quest pushed out
      out[slot] = item; hard.add(item); slot--;
    }
  }
  const fill0 = FILLERS[me.frontline ? 'tank' : me.damage === 'magic' ? 'magic' : 'physical'];
  const fRow = win?.champion === undefined ? undefined : ITEM_WIN[String(win.champion)];
  const fill = T480.fillRank && fRow ? [...fill0].sort((a, b) => (winAt(fRow.b, b) ?? 0) - (winAt(fRow.b, a) ?? 0)) : fill0;
  // T525: the place of an item he cannot use goes to the strongest item of the same kind and the same build (a crit line stays crit), then of
  // the same kind, then of the kind most of the build has.
  const standIn = (x: string, k: number): string | undefined => {
    swapRoute = strictRoute(out);
    const kinds = out.filter((y) => !BOOTS.test(y)).map((y) => ITEM_KIND[y] ?? '-'), lean = [...kinds].sort((a, b) => kinds.filter((y) => y === b).length - kinds.filter((y) => y === a).length)[0];
    const others = out.filter((_, j) => j !== k), same = (it: string) => badSwap(out, k, it) || mixesSupport(it);
    const pick = (kind: string, bad?: (it: string) => boolean) => bestWinItem(win?.champion, win?.held ?? [], others, kind, quest, (it) => it === x || !!bad?.(it));
    const found = pick(ITEM_KIND[x] ?? '-', same) ?? pick(lean, same) ?? pick(ITEM_KIND[x] ?? '-') ?? pick(lean);
    if (found) return found;
    // the line's own route has no item left (Ashe on-hit holds them all): any item he buys of the build's kind, then of his damage
    const keep = routeKeep; routeKeep = undefined;
    // (T550: Twisted Fate's players buy no other attack item: the fixed list of the build's kind)
    try { return pick(lean) ?? pick(me.damage === 'magic' ? 'ap' : 'ad') ?? FILLERS[lean === 'ap' ? 'magic' : lean === 'ad' ? 'physical' : 'tank'].find((it) => !unused.has(it) && !hasItem(others, it) && !others.some((y) => clashes(y, it, quest))); } finally { routeKeep = keep; }
  };
  out.forEach((x, k) => {
    if (hard.has(x) || BOOTS.test(x) || !unused.has(x) || DISTANCE_ITEMS.includes(x)) return;
    const f = standIn(x, k); if (!f) return;
    applied.push({ out: x, in: f, why: `${x} لا يُشترى مع بطاقاتك:` }); out[k] = f;
  });
  out.forEach((x, k) => {
    if (hard.has(x) || BOOTS.test(x) || !out.some((y, j) => j !== k && (hard.has(y) || j < k) && clashes(y, x, quest))) return;
    const free = (c: string) => !unused.has(c) && !out.some((y, j) => j !== k && clashes(y, c, quest));
    // T525: a filler his players buy; else the best item they buy (the fixed list gave Ezreal Sterak's Gage, a melee item)
    const f = fill.find((c) => free(c) && (!fRow || fRow.in.includes(c))) ?? standIn(x, k) ?? fill.find(free); if (!f) return;
    applied.push({ out: x, in: f, why: `${x} لا يُجمع مع ما في البلد: ميزة واحدة لا تتكرر.` }); out[k] = f;
  });
  // T515: what he already bought is in the build before any swap, and no later step replaces it.
  for (const it of placeOwned(out, owned, win?.champion, hard, quest)) hard.add(it);
  const mana1015 = addMana(out, win?.champion, win?.held ?? [], hard, quest);
  if (mana1015) { applied.push({ out: out[mana1015.i]!, in: mana1015.in, why: 'ساحر يبدأ بغرض مانا:' }); out[mana1015.i] = mana1015.in; }
  let cur = out;
  swapRoute = strictRoute(cur);
  manaKeep = win?.champion === 81 ? 'ezreal' : win?.champion !== undefined && MANA_MAGES.has(win.champion) ? 'mage' : undefined;
  if (win) {
    const cs = cardSwaps(cur, win.champion, win.held, hard, quest); applied.push(...cs.swaps); cur = cs.items;
    const ps = pullSwaps(cur, win.champion, win.held, new Set([...hard, ...cs.swaps.map((s) => s.in)]), quest); applied.push(...ps.swaps); cur = ps.items;
    const lock = new Set([...hard, ...cs.swaps.map((s) => s.in), ...ps.swaps.map((s) => s.in)]), ban = new Set([...cs.swaps, ...ps.swaps].map((s) => s.out));
    const w = winItems(cur, win.champion, win.held, lock, ban, quest); applied.push(...w.swaps); cur = w.items;
    const b = cur.some((x) => BOOTS.test(x) && hard.has(x)) ? { items: cur, swaps: [] } : winBoots(cur, win.champion, enemy); applied.push(...b.swaps); cur = b.items;
    const sp = critSpill(cur, win.champion, win.held, hard, quest); applied.push(...sp.swaps); cur = sp.items;
  }
  // T550: a distance item the swaps left in a build turned melee gives its place last, so the swaps still take the weak item first and not Infinity Edge
  if (cur !== out) out.splice(0, out.length, ...cur);
  out.forEach((x, k) => {
    if (hard.has(x) || !unused.has(x) || !DISTANCE_ITEMS.includes(x)) return;
    const f = standIn(x, k); if (!f) return;
    applied.push({ out: x, in: f, why: `${x} يحتاج مسافة، وبطاقتك تخليك تضرب من قريب:` }); out[k] = f;
  });
  cur = out;
  const manaKept = manaKeep; swapRoute = undefined; manaKeep = undefined;
  const final = cur;
  const all = adaptItems(items, me, enemy, needAll, win, Infinity);
  questItems = quest;
  const opt: ItemSwap[] = [];
  for (const s of all.swaps) {
    if (unused.has(s.in) || hasItem(final, s.in) || !final.includes(s.out) || hard.has(s.out) || opt.some((o) => o.in === s.in || o.out === s.out)) continue;
    if (final.some((x) => x !== s.out && clashes(x, s.in, quest))) continue;
    if (applied.some((a) => a.in === s.out)) continue; // never suggest undoing a measured or card change
    manaKeep = manaKept; const mana = losesMana(final, final.indexOf(s.out), s.in); manaKeep = undefined; if (mana) continue; // T998: a suggestion keeps his last mana item too
    opt.push({ ...s, opt: true });
  }
  // Review 2026-12-14 (Sion: Titanic Hydra -> filler Thornmail -> Warmog's showed «Warmog's بدل Thornmail»): a swap of an item an earlier
  // step brought in joins that step's note, so each note names the line's own item and the final one, with both reasons.
  const notes: ItemSwap[] = [];
  for (const a of applied) { const e = notes.find((n) => n.in === a.out); if (e) { e.in = a.in; e.why = `${e.why} ${a.why}`; } else notes.push({ ...a }); }
  // T481: a held quest that merges its items frees slots, shown empty; with fill 'win' each gets the best ITEM_WIN item with the cards of
  // the kind of the line item the quest pushed out there. A note naming an item that is back in the build drops.
  const merged: QuestMerge[] = [], extra: string[] = [];
  // T986 (B1): a freed place takes no crit item that carries crit past 100%
  const critNow = () => ([...final, ...extra].reduce((s, x) => s + (ITEM_CRIT[x] ?? 0), 0) + [...new Set((win?.held ?? []).map(oneId))].reduce((s, h) => s + critOf(h), 0)) * (ALT_CHAMPS[String(win?.champion)]?.kc?.x2 ? 2 : 1);
  const overCrit = (x: string) => T986.on && (ITEM_CRIT[x] ?? 0) > 0 && critNow() + (ITEM_CRIT[x] ?? 0) * critTimes(win?.champion) > 100;
  if (T481.on) for (const n of need) {
    const into = n.all ? QUEST_MERGE[n.items.join('|')] : undefined;
    if (!into || !n.items.every((i) => hasItem(final, i))) continue;
    const back = [...(pushed.get(n.card) ?? [])].sort((a, b) => items.indexOf(a) - items.indexOf(b)), freed: string[] = [];
    if (T481.fill === 'win') {
      const kinds = final.filter((x) => !BOOTS.test(x) && !n.items.includes(x)).map((x) => ITEM_KIND[x] ?? '-');
      const lean = [...new Set(kinds)].sort((a, b) => kinds.filter((k) => k === b).length - kinds.filter((k) => k === a).length)[0];
      for (let k = 0; k < n.items.length - 1; k++) {
        const kind = back[k] !== undefined && !BOOTS.test(back[k]) ? ITEM_KIND[back[k]] ?? '-' : lean;
        const own = manaItem && manaRule && ![...final, ...extra].some(manaRule) && !unused.has(manaItem) && ![...final, ...extra].some((y) => clashes(y, manaItem, quest)) ? manaItem : undefined;
        const it = own ?? bestWinItem(win?.champion, win?.held ?? [], [...final, ...extra], kind, quest, overCrit) ?? [...back, ...fill].find((x) => !BOOTS.test(x) && !overCrit(x) && !unused.has(x) && !hasItem([...final, ...extra], x) && ![...final, ...extra].some((y) => clashes(y, x, quest))) /* T877: never an empty place while an item is left */;
        if (it) { freed.push(it); extra.push(it); }
      }
    }
    merged.push({ card: n.card, items: n.items.map((i) => final.find((x) => canonItem(x) === canonItem(i)) ?? i), into, slots: n.items.length - 1, freed: freed.map(shopName) /* T877: the shown names */ });
  }
  const shown = [...final, ...extra];
  // T515: the screens find an item's picture by the name the shop sells it under (Seraph's Embrace is bought as Archangel's Staff).
  const named = (s: ItemSwap): ItemSwap => ({ ...s, in: shopName(s.in), out: shopName(s.out) });
  return { items: shown.map(shopName), swaps: [...notes.filter((s) => s.in !== s.out && shown.includes(s.in) && !(T480.notes && hasItem(shown, s.out))), ...opt.filter((s) => openSwap(shown, s, quest)) /* T880: the freed places may hold it already */].map(named), ...(merged.length ? { merged } : {}) };
}

/** Keeps one item of each unique group: a swapped-in item replaces its group's earlier item in place; a second item of a group already in
 *  the line becomes a filler of his damage kind not yet held. */
function uniqueOnly(items: string[], swaps: ItemSwap[], me: { damage: string; frontline: boolean }): { items: string[]; swaps: ItemSwap[] } {
  const out = [...items];
  for (const s of swaps) { const g = groupOf(s.in); if (!g) continue; const i = out.findIndex((x, k) => g.includes(x) && x !== s.in && k !== out.indexOf(s.in)); if (i >= 0 && i < out.indexOf(s.in)) { out[out.indexOf(s.in)] = s.out; out[i] = s.in; s.out = items[i]; } }
  const fill = FILLERS[me.frontline ? 'tank' : me.damage === 'magic' ? 'magic' : 'physical'];
  out.forEach((x, k) => {
    const g = groupOf(x); if (!g) return;
    if (out.findIndex((y) => g.includes(y)) === k) return;
    const f = fill.find((c) => !out.includes(c) && !out.some((y) => groupOf(c)?.includes(y))); if (!f) return;
    swaps.push({ out: x, in: f, why: `${x} لا يُجمع مع ${out.find((y) => g.includes(y))}: ميزة واحدة لا تتكرر.` });
    out[k] = f;
  });
  return { items: out, swaps };
}
