import { CARD_CRIT, CARD_CRIT_FROM, CARD_STAT, CARD_TWIN, ITEM_BASE, ITEM_TAGS, STAT_POOL, STAT_RULE } from '../ai/cardStatData.js';
import { ITEM_CRIT, ITEM_GROUPS, ITEM_KIND } from '../ai/augmentTreesData.js';
// T427 (owner 2026-12-06 «ليس فقط السرعه اي استات بالاعتماد على المنطق», 2026-12-07 «اعتمد»): a held card whose effect grows with a stat adds
// gold worth to each point of it (CARD_STAT, from the card's own numbers, signed after its multipliers). The line's items are weighed again
// with that worth: a stat no non-boot item of the line gives ("open") may come in through a same-kind item, in place of a free item, when the
// card makes it worth 100 gold more and it still suits the rest of the line alone (LINE_KEEP); the boots become the best boots of their kind
// that give a wanted stat. Never moved: locked items (a card's own item, an enemy counter, boots chosen against the enemy, an earlier step's
// pick) and the first non-boot item. An item that is the line's only source of a stat leaves only for one that also gives it; crit counts up
// to 100% with the held cards' own crit; a card never turns the damage kind; no two items of one unique group (an upgraded form counts as
// the item bought). Logic only, no win data. Held-out games: knowledge/codex-claude/T427-card-stat-items/README.md.

export const BOOTS_RE = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
/** Boots kinds shared with winBoots: magic boots and attack-speed boots stay in their kind; the other boots trade among themselves. */
export const BOOT_KIND: Record<string, string> = { "Sorcerer's Shoes": 'ap', "Spellslinger's Shoes": 'ap', "Berserker's Greaves": 'ad', 'Gunmetal Greaves': 'ad' };
const bootKind = (b: string) => BOOT_KIND[b] ?? 'none';

/** Codex T427 review 2: an item that only exists as another item's later form (Muramana, Seraph's Embrace, Fimbulwinter) is the item bought. */
export const canon = (n: string) => ITEM_BASE[n] ?? n;
/** The unique group of an item in canonical names (an item in two groups gets both), without the groups a held card's quest lifts: the
 *  app's cleanup (uniqueOnly) as shipped. The stat pass uses clash, which lifts the limit only between the quest's own items. */
export function uniqueGroup(item: string, quest: ReadonlySet<string> = new Set()): string[] | undefined {
  const c = canon(item), q = new Set([...quest].map(canon));
  const gs = ITEM_GROUPS.filter((g) => g.includes(c) && !g.some((x) => q.has(x)));
  return gs.length ? [...new Set(gs.flat())] : undefined;
}
/** Two items that cannot both be held: the same item under two names, or one unique group (an item in two groups clashes with both).
 *  A held card's quest lifts the limit only between its own items (Ultra Hydra: the three Hydras it names, not Stridebreaker). */
export function clash(a: string, b: string, quest: ReadonlySet<string> = new Set()): boolean {
  const ca = canon(a), cb = canon(b);
  if (ca === cb) return true;
  if ([...quest].some((q) => canon(q) === ca) && [...quest].some((q) => canon(q) === cb)) return false;
  return ITEM_GROUPS.some((g) => g.includes(ca) && g.includes(cb));
}

const STAT_AR: Record<string, string> = { ad: 'AD', ap: 'AP', crit: 'الضربة الحرجة', as: 'سرعة الهجوم', haste: 'تسريع المهارات', hp: 'الصحة', armor: 'الارمر',
  mr: 'مقاومة السحر', mana: 'المانا', ms: 'السرعة', vamp: 'سرقة الحياة', lethality: 'الفتك', hsp: 'قوة الهيل والشيلد' };
/** crit tag (gold/1000 at 40 gold per %) to crit % */
const CRIT_PCT = 25;
// Codex review 4: an item's crit is the app's own crit table (ITEM_CRIT: Yun Tal's 25% too), for every item of the build
const tagsOf = (n: string): Record<string, number> => { const t = ITEM_TAGS[n] ?? ITEM_TAGS[canon(n)] ?? {}, c = ITEM_CRIT[n] ?? ITEM_CRIT[canon(n)];
  return c === undefined ? t : { ...t, crit: c / CRIT_PCT }; };

export interface StatSwap { out: string; in: string; why: string; stat: string }
/** The line's items after the held cards' stat pulls. locked: items that must stay. quest: items a held card's quest asks for (their
 *  unique group is lifted, as in uniqueOnly). */
export function statItems(items: string[], held: number[], locked: ReadonlySet<string> = new Set(), quest: ReadonlySet<string> = new Set()): { items: string[]; swaps: StatSwap[] } {
  const want = new Map<string, number>();
  const seen = new Set<number>();
  let cardCrit = 0;
  const critFrom: [string, number, number][] = [];
  for (const h of held) { const key = CARD_TWIN[String(h)] ?? h; if (seen.has(key)) continue; seen.add(key);
    cardCrit += CARD_CRIT[String(h)] ?? 0; critFrom.push(...(CARD_CRIT_FROM[String(h)] ?? []));
    for (const [s, w] of CARD_STAT[String(h)] ?? []) want.set(s, (want.get(s) ?? 0) + w); }
  if (!want.size && !critFrom.length) return { items: [...items], swaps: [] };
  const lock = new Set([...locked].map(canon)), isLocked = (n: string) => lock.has(canon(n));
  const lineOf = (list: string[]) => { const l: Record<string, number> = {}; for (const n of list) for (const [k, v] of Object.entries(tagsOf(n))) l[k] = (l[k] ?? 0) + v; return l; };
  const all = lineOf(items);
  if (!Math.max(0, ...Object.values(all))) return { items: [...items], swaps: [] };
  // Codex review 3: the build's crit % from items, the held cards' own crit and the crit their conversions make (Gauntlet: AP into crit)
  const critOf = (l: Record<string, number>) => (l.crit ?? 0) * CRIT_PCT + cardCrit + critFrom.reduce((s, [src, , pct]) => s + pct * (l[src] ?? 0), 0);
  const plus = (l: Record<string, number>, t: Record<string, number>) => { const m = { ...l }; for (const [k, v] of Object.entries(t)) m[k] = (m[k] ?? 0) + v; return m; };
  // an item's tags with its crit cut to what is left under 100% after the rest of the build (its own conversions included)
  const usable = (n: string, others: string[]) => { const t = { ...tagsOf(n) };
    if (t.crit) { const room = 100 - critOf(plus(lineOf(others), { ...t, crit: 0 })); t.crit = Math.max(0, Math.min(t.crit, room / CRIT_PCT)); } return t; };
  // Codex review 4: a conversion into crit pulls the part of its source whose crit still fits under 100%
  // (Codex review 6: all the card conversions share the room: their crit from this item is capped once, jointly)
  const convWorth = (l: Record<string, number>, t: Record<string, number>) => {
    const t0 = { ...t }; for (const [src] of critFrom) t0[src] = 0;
    const add = critFrom.reduce((s, [src, , pct]) => s + pct * (t[src] ?? 0), 0); if (!(add > 0)) return 0;
    const frac = Math.max(0, Math.min(1, (100 - critOf(plus(l, t0))) / add));
    return critFrom.reduce((s, [src, w]) => s + w * (t[src] ?? 0), 0) * frac; };
  // Codex review 2: an item suits the line as the rest of the line (without the item it replaces) asks for it
  const scorer = (others: string[]) => { const l = lineOf(others), top = Math.max(1e-9, ...Object.values(l));
    return { fits: (t: Record<string, number>) => Object.entries(t).reduce((s, [k, v]) => s + v * ((l[k] ?? 0) / top), 0),
      worth: (t: Record<string, number>) => Object.entries(t).reduce((s, [k, v]) => s + v * ((l[k] ?? 0) / top + (want.get(k) ?? 0)), 0) + convWorth(l, t) }; };
  const off = (s: string) => (s === 'ap' && !(all.ap > 0)) || (s === 'ad' && !(all.ad > 0));
  const out = [...items], swaps: StatSwap[] = [];
  const why = (s: string) => `بطاقتك تكبر مع ${STAT_AR[s] ?? s}:`;
  const firstCore = out.findIndex((n) => !BOOTS_RE.test(n));
  // the stats the cards ask for: their pulls, and a conversion's source while the build's crit is under 100%
  const wanted = () => [...new Set([...want.keys(), ...(critOf(lineOf(out)) < 100 ? critFrom.map(([src]) => src) : [])])];
  const openNow = () => wanted().filter((s) => !off(s) && !out.some((n) => !BOOTS_RE.test(n) && (tagsOf(n)[s] ?? 0) > 0));
  while (swaps.filter((x) => !BOOTS_RE.test(x.in)).length < STAT_RULE.SWAPS) {
    const open = openNow(); if (!open.length) break;
    let best: { i: number; it: string; s: string; g: number } | undefined;
    for (let i = 0; i < out.length; i++) {
      const cur = out[i]; if (i === firstCore || BOOTS_RE.test(cur) || isLocked(cur) || swaps.some((x) => x.in === cur)) continue;
      const others = out.filter((_, j) => j !== i), { fits, worth } = scorer(others);
      const own = Object.keys(tagsOf(cur)).filter((k) => !others.some((x) => !BOOTS_RE.test(x) && (tagsOf(x)[k] ?? 0) > 0));
      const tc = usable(cur, others), wc = worth(tc), fc = fits(tc);
      for (const it of STAT_POOL) {
        if (BOOTS_RE.test(it) || (ITEM_KIND[it] ?? '-') !== (ITEM_KIND[cur] ?? '-') || out.some((x) => canon(x) === canon(it))) continue;
        // Codex review 6: the open stat must come in usable (crit over 100% does not count)
        const ti = usable(it, others), s = open.find((k) => (ti[k] ?? 0) > 0); if (!s) continue;
        if (own.some((k) => !((tagsOf(it)[k] ?? 0) > 0)) || others.some((x) => clash(it, x, quest))) continue;
        if (fits(ti) < STAT_RULE.LINE_KEEP * fc) continue;
        const g = worth(ti) - wc; if (g >= STAT_RULE.MARGIN && (!best || g > best.g)) best = { i, it, s, g };
      }
    }
    if (!best) break;
    swaps.push({ out: out[best.i], in: best.it, why: why(best.s), stat: best.s }); out[best.i] = best.it;
  }
  const bi = out.findIndex((n) => BOOTS_RE.test(n));
  // (Codex review 6 P3: a line with two boots is left as it is)
  if (bi >= 0 && !isLocked(out[bi]) && out.filter((n) => BOOTS_RE.test(n)).length === 1) {
    const cur = out[bi], others = out.filter((_, j) => j !== bi), { fits, worth } = scorer(others), tc = usable(cur, others);
    // Codex review 2 P3: only boots that give a wanted stat (more than the current boots) are ranked
    const more = (n: string) => wanted().find((k) => (usable(n, others)[k] ?? 0) > (tc[k] ?? 0));
    const b = STAT_POOL.filter((n) => BOOTS_RE.test(n) && n !== cur && bootKind(n) === bootKind(cur) && more(n) && !others.some((x) => clash(n, x, quest)) && fits(usable(n, others)) >= STAT_RULE.LINE_KEEP * fits(tc))
      .sort((x, y) => worth(usable(y, others)) - worth(usable(x, others)))[0];
    const g = b ? worth(usable(b, others)) - worth(tc) : 0;
    if (b && g >= STAT_RULE.MARGIN) { const s = more(b)!; swaps.push({ out: cur, in: b, why: why(s), stat: s }); out[bi] = b; }
  }
  return { items: out, swaps };
}
