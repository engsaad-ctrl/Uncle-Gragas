// T427 (owner 2026-12-06 «ليس فقط السرعه اي استات بالاعتماد على المنطق»): a held card whose effect grows with a stat adds gold worth to
// every point of that stat; the line's items are re-weighed with that worth and the weakest one (and the boots) may turn into an item
// that gives the stat. Logic and arithmetic only: no win data. Exports cardDemand and statItems.
// After Codex review 2 the app's src/app/statItems.ts is the rule (test-3.mjs replays the app); statItems below is the round-2 prototype,
// kept for preview.mjs and examples.mjs. cardDemand, cardCrit and ITEM_BASE feed src/ai/cardStatData.ts (make-data.mjs).
import { readFileSync } from 'node:fs';
import { itemTags } from '../T416-free-build/compose.mjs';
const ROOT = new URL('../../../', import.meta.url);
const dist = (p) => import(new URL('dist/' + p, ROOT).href);
const { CARD_NUMBERS } = await dist('ai/cardMathData.js');
const { CRIT_SCALE, ITEM_KIND, ITEM_GROUPS, AUGMENT_TREES } = await dist('ai/augmentTreesData.js');
const TEXTS = JSON.parse(readFileSync(new URL('knowledge/augment-texts.json', ROOT), 'utf8'));
const RAW = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/items.json`, 'utf8')).data.filter((i) => i.id < 10000);
export const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const byName = new Map(RAW.map((i) => [i.name, i]));
export const tagsOf = (name) => { const i = byName.get(name); return i ? itemTags(i) : {}; };

// 1. What a card grows with, and how much: w = extra gold per gold of the stat (0.2 = the stat is worth 20% more for him).
// Gold per unit of each stat in the card numbers' own units (fractions for crit, attack speed, life steal; points for the rest), the
// standard gold values the item tags use (T416 compose.mjs). The tag key the item side uses is the second entry.
const G = { ad: [35, 'ad'], bonus_ad: [35, 'ad'], ap: [21.75, 'ap'], crit: [4000, 'crit'], attack_speed: [2500, 'as'], haste: [26.67, 'haste'],
  hp: [2.67, 'hp'], bonus_hp: [2.67, 'hp'], armor: [20, 'armor'], mr: [18, 'mr'], mana: [1.4, 'mana'], item_mana: [1.4, 'mana'],
  move_speed: [12, 'ms'], life_steal: [3750, 'vamp'], omnivamp: [3975, 'vamp'], lethality: [30, 'lethality'], heal_shield_power: [5400, 'hsp'] };
// Assumptions (declared, no magnitude in the numbers): abilities that crit make crit worth double (w 1); a card whose effect grows with crit
// chance (CRIT_SCALE) w 0.5; 1% of damage is worth 100 gold (a 10,000-gold damage build), for "X% damage per N <stat>" texts.
// Codex review 1: abilities that crit scale with the op's own extra crit damage (Gauntlet 0.45 -> w 1, Bracelet 0.15 -> 0.33); crit over
// time counts half of that (part of the damage); an effect with a condition in its text (while, toward, below X% health, for Ns, after
// a/an/each, on kill or takedown) counts half (uptime assumption).
export const ASSUME = { critAbilities: 1, critDotShare: 0.5, critScale: 0.5, goldPerDamagePct: 100, condUptime: 0.5 };
// Codex review 2: "based on missing health" (full only at low health) and "over/than the target" (needs an edge on the target) are conditions too.
const COND = /\bwhile\b|\btoward\b|below [\d.]+% (max(imum)? )?health|for [\d.]+s\b|\bafter (a|an|each)\b|\bon (kill|takedown)\b|missing health|(over|than) (the|your) target/i;
const WORD = [[/move(ment)? ?speed/i, 'move_speed'], [/attack speed/i, 'attack_speed'], [/crit(ical strike)? chance/i, 'crit'], [/ability haste/i, 'haste'],
  [/ability power|\bAP\b/, 'ap'], [/attack damage|\bAD\b/, 'ad'], [/health\b/i, 'hp'], [/\barmor\b/i, 'armor'], [/magic resist/i, 'mr'], [/\bmana\b/i, 'mana']];
const PER_DMG = /([\d.]+)% (bonus )?damage per ([\d.]+) (bonus )?([a-z ]+?)(?=[,.;)]| you| over| above|$)/gi;
// a card's twin ids (one card under two ids in the game files): the numbers and texts may sit under either
const AUG = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/augments.json`, 'utf8')).data.augments;
const TWINS = new Map(); for (const a of AUG) { const ids = a.ids ?? [a.id]; for (const i of ids) TWINS.set(i, ids); }
const memo = new Map();
// twin records: most ops, then the lowest id, then the text of the ops (Codex review 3: a stable last tie-break)
const byRecord = (a, b) => (b.ops?.length ?? 0) - (a.ops?.length ?? 0) || a.id - b.id || (JSON.stringify(a.ops) < JSON.stringify(b.ops) ? -1 : JSON.stringify(a.ops) > JSON.stringify(b.ops) ? 1 : 0);
export function cardDemand(id) { if (!memo.has(id)) memo.set(id, demandOf(id)); return memo.get(id); }
function demandOf(id) {
  const ids = TWINS.get(id) ?? [id];
  // signed sums per item tag; only a positive total pulls (a card that removes a stat makes it worth less: no pull)
  const sum = new Map(); const add = (s, w, why) => { const t = G[s]?.[1]; if (!t || !Number.isFinite(w) || !w) return; const o = sum.get(t); sum.set(t, { w: (o?.w ?? 0) + w, why: o?.why ?? why }); };
  // the record with the most ops among the twins (Codex P3: an empty twin must not shadow the populated one); a tie goes to the lower id.
  // Codex review 2 P3: the note too is chosen the same way every time: the chosen record's own, else the lowest twin id's.
  const c = CARD_NUMBERS.filter((x) => ids.includes(x.id)).sort(byRecord)[0];
  const notes = TEXTS.filter((x) => x.note && (x.ids ?? [x.id]).some((i) => ids.includes(i))).sort((a, b) => Math.min(...(a.ids ?? [a.id])) - Math.min(...(b.ids ?? [b.id])) || (a.note < b.note ? -1 : a.note > b.note ? 1 : 0));
  const note = (c && notes.find((x) => (x.ids ?? [x.id]).includes(c.id))?.note) ?? notes[0]?.note ?? '';
  const out = new Map();
  const ops = []; const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o.op) ops.push(o); Object.values(o).forEach(walk); };
  if (c) walk(c.ops);
  // works away from fights only (Codex review 2: a card whose numbers carry states, one of which holds at a time, is read by its states)
  const states = [...new Set(ops.filter((o) => o.state).map((o) => o.state))];
  if (/fountain|out of combat|disabled for [\d.]+s after taking damage/i.test(note) || (/respawn/i.test(note) && !states.length)) return out;
  // Codex P1: a stat's own multiplier, after every mult op on it (0 = the card removes it); a conversion's output after its multipliers.
  // A multiplier that holds in one of the card's states counts its share (1 / the number of states).
  const tagOf = (s) => G[s]?.[1];
  const M = new Map(); for (const o of ops) if (o.op === 'mult' && !o.after_quest && tagOf(o.stat)) { const f = o.state ? 1 + (Number(o.factor) - 1) / states.length : Number(o.factor); M.set(tagOf(o.stat), (M.get(tagOf(o.stat)) ?? 1) * f); }
  // Codex review 4: a replacing conversion in one of the card's states removes its source for that state's share only
  // (Codex review 5: once per distinct state: replacements in every state leave nothing)
  const gone = new Map(); for (const o of ops) if (o.op === 'convert' && o.replace && tagOf(o.from)) { const t = tagOf(o.from), g = gone.get(t) ?? new Set(); g.add(o.state ?? '*'); gone.set(t, g); }
  for (const [t, g] of gone) M.set(t, g.has('*') ? 0 : (M.get(t) ?? 1) * Math.max(0, 1 - g.size / states.length));
  for (const [t, m] of M) add(Object.keys(G).find((k) => G[k][1] === t), m - 1, m > 1 ? 'يضاعف' : 'يحوّل');
  // A conversion into crit is left to the app (cardCritFrom): it pulls only while crit is under 100%, and its crit counts toward the cap.
  // Codex review 3: a conversion in one of the card's states counts its share too.
  const share = (o) => (o.state ? 1 / states.length : 1);
  for (const o of ops) if (o.op === 'convert' && G[o.from] && G[o.to] && tagOf(o.to) !== 'crit') add(o.from, share(o) * Number(o.ratio) * G[o.to][0] / G[o.from][0] * (M.get(tagOf(o.to)) ?? 1), 'يحوّل');
  let critOps = false;
  for (const o of ops) if ((o.op === 'crit_abilities' || o.op === 'crit_dot') && Number.isFinite(Number(o.extra ?? 0.45)) && Number(o.extra ?? 0.45) > 0) { critOps = true; add('crit', ASSUME.critAbilities * Number(o.extra ?? 0.45) / 0.45 * (o.op === 'crit_dot' ? ASSUME.critDotShare : 1), 'يضرب حرجًا'); }
  // Codex P2: the crit-scaling list only when the numbers carry no crit pull of their own (Crit 'n Cast was counted twice)
  // Codex review 2: only a conversion the reader prices (its output has a gold value) stands in for the list (Upgrade IE's crit damage does not)
  // Codex review 3: only a positive priced contribution (after the output's multipliers) stands in
  if (!critOps && !ops.some((o) => o.op === 'convert' && tagOf(o.from) === 'crit' && G[o.to] && Number(o.ratio) * (M.get(tagOf(o.to)) ?? 1) > 0) && CRIT_SCALE.some((i) => ids.includes(i))) add('crit', ASSUME.critScale, 'يكبر مع');
  for (const m of note.matchAll(PER_DMG)) { const w = WORD.find(([re]) => re.test(m[5])); if (w) add(w[1], (ASSUME.goldPerDamagePct * +m[1] / +m[3]) / G[w[1]][0], 'يكبر مع'); }
  const k = COND.test(note) ? ASSUME.condUptime : 1;
  for (const [t, v] of sum) if (v.w > 0) out.set(t, { w: v.w * k, why: v.why });
  return out;
}
/** Codex review 2: the crit chance (%) a card gives by itself (its plain crit adds), so the item crit cap leaves room for it. */
export function cardCrit(id) {
  const ids = TWINS.get(id) ?? [id];
  const c = CARD_NUMBERS.filter((x) => ids.includes(x.id)).sort(byRecord)[0];
  const ops = []; const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o.op) ops.push(o); Object.values(o).forEach(walk); };
  if (c) walk(c.ops);
  return 100 * ops.filter((o) => o.op === 'add' && o.stat === 'crit' && !o.state && !o.after_quest).reduce((s, o) => s + (typeof o.value === 'number' ? o.value : Number(o.value?.max ?? 0)), 0);
}
/** Codex review 3: a card's conversions into crit (Jeweled Gauntlet: AP into crit): [item tag of the source, w while crit is under 100%,
 *  crit % per 1 tag unit (1000 gold) of the source]. */
export function cardCritFrom(id) {
  const ids = TWINS.get(id) ?? [id];
  const c = CARD_NUMBERS.filter((x) => ids.includes(x.id)).sort(byRecord)[0];
  const ops = []; const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o.op) ops.push(o); Object.values(o).forEach(walk); };
  if (c) walk(c.ops);
  const states = new Set(ops.filter((o) => o.state).map((o) => o.state)).size;
  return ops.filter((o) => o.op === 'convert' && G[o.to]?.[1] === 'crit' && G[o.from] && !o.after_quest && Number(o.ratio) > 0).map((o) => {
    const r = Number(o.ratio) * (o.state ? 1 / states : 1);
    return [G[o.from][1], Math.round(r * G.crit[0] / G[o.from][0] * 1e4) / 1e4, Math.round(r * 100 * 1000 / G[o.from][0] * 1e4) / 1e4]; });
}
/** Codex review 2: an item that only exists as another item's later form (no shop entry; the game file's specialRecipe) counts as that item
 *  for unique limits and for "already in the line" (the upgraded Tear items). */
export const ITEM_BASE = (() => { const byId = new Map(RAW.map((i) => [i.id, i])), m = {};
  for (const i of RAW) { let b = i; const seen = new Set(); while (b?.specialRecipe && !seen.has(b.id)) { seen.add(b.id); b = byId.get(b.specialRecipe); } if (b && b !== i) m[i.name] = b.name; }
  return m; })();

// 2. The rule. An item's worth to the line = sum over its stats of (its gold in the stat) x (the line's demand for the stat over the
// line's top demand); the line's demand per stat = its items' gold in that stat. The cards add (its gold in the stat) x w. A stat a card
// grows with that no non-boot item of the line gives is "open": the line's lowest-worth non-boot item after the first may become the
// pool item of the same kind (no unique-group clash) that gives it, when its worth with the cards is at least MARGIN (in 1000s of gold)
// higher; at most SWAPS. The boots become the boots of highest worth with the cards, by the same margin. A card never turns the damage kind.
// The new item must also suit the line by itself: its worth without the cards at least LINE_KEEP of the item it replaces. Boots keep
// their kind as winBoots does (magic boots and attack-speed boots stay; the other boots trade among themselves).
export const RULE = { MARGIN: 0.1, SWAPS: 2, LINE_KEEP: 0.85 };
const BOOT_KIND = { "Sorcerer's Shoes": 'ap', "Spellslinger's Shoes": 'ap', "Berserker's Greaves": 'ad', 'Gunmetal Greaves': 'ad' };
const bootKind = (b) => BOOT_KIND[b] ?? 'none';
const group = (n) => ITEM_GROUPS.filter((g) => g.includes(n)).flat();
export const POOL = [...new Set(Object.values(AUGMENT_TREES).flatMap((t) => t.lines.flatMap((l) => l[2])))].filter((n) => byName.has(n));
// Codex review 4: stat tags for every finished item and boots in the shop (counters and fillers come from outside the trees)
export const ALL_ITEMS = [...new Set([...POOL, ...RAW.filter((i) => i.inStore && (i.priceTotal >= 2000 || BOOTS.test(i.name))).map((i) => i.name)])].filter((n) => Object.keys(tagsOf(n)).length);
// Codex review 1 fixes: (P1) locked items (a card's own item, an enemy counter, an earlier step's pick) and the first non-boot item never
// leave; (P2) an item that is the line's only source of one of its stats (burn, anti-heal, penetration, magic resist ...) leaves only for
// an item that also gives it; crit counts only up to 100% (the other items' crit first); (P3) each swap is the best one over every open
// stat and every free slot, and the open stats are found again after it.
const CRIT_PCT = 25; // crit tag (gold/1000 at 40 gold per %) -> crit %
export function statItems(items, held, locked = new Set()) {
  const seenCard = new Set(); held = held.filter((h) => { const k = (TWINS.get(h) ?? [h])[0]; if (seenCard.has(k)) return false; seenCard.add(k); return true; });
  const want = new Map(); for (const h of held) for (const [s, v] of cardDemand(h)) { const o = want.get(s); want.set(s, { w: (o?.w ?? 0) + v.w, why: o?.why ?? v.why, card: o?.card ?? h }); }
  if (!want.size) return { items: [...items], swaps: [], want };
  const line = {}; for (const n of items) for (const [k, v] of Object.entries(tagsOf(n))) line[k] = (line[k] ?? 0) + v;
  const top = Math.max(0, ...Object.values(line)); if (!top) return { items: [...items], swaps: [], want };
  // an item's tags with its crit cut to what is left under 100% after the other items
  const usable = (n, others) => { const t = { ...tagsOf(n) }; if (t.crit) { const rest = others.reduce((s, x) => s + (tagsOf(x).crit ?? 0), 0); t.crit = Math.max(0, Math.min(t.crit, 100 / CRIT_PCT - rest)); } return t; };
  const fits = (t) => Object.entries(t).reduce((s, [k, v]) => s + v * ((line[k] ?? 0) / top), 0);
  const worth = (t) => Object.entries(t).reduce((s, [k, v]) => s + v * ((line[k] ?? 0) / top + (want.get(k)?.w ?? 0)), 0);
  const off = (s) => (s === 'ap' && !(line.ap > 0)) || (s === 'ad' && !(line.ad > 0));
  const out = [...items], swaps = [];
  const firstCore = out.findIndex((n) => !BOOTS.test(n));
  const openNow = () => [...want.keys()].filter((s) => !off(s) && !out.some((n) => !BOOTS.test(n) && (tagsOf(n)[s] ?? 0) > 0));
  while (swaps.filter((x) => !BOOTS.test(x.in)).length < RULE.SWAPS) {
    const open = openNow(); if (!open.length) break;
    let best;
    for (let i = 0; i < out.length; i++) {
      const cur = out[i]; if (i === firstCore || BOOTS.test(cur) || locked.has(cur) || swaps.some((x) => x.in === cur)) continue;
      const others = out.filter((_, j) => j !== i);
      const own = Object.keys(tagsOf(cur)).filter((k) => !others.some((x) => !BOOTS.test(x) && (tagsOf(x)[k] ?? 0) > 0)); // only source in the line
      const tc = usable(cur, others), wc = worth(tc), fc = fits(tc);
      for (const it of POOL) {
        if (out.includes(it) || BOOTS.test(it) || (ITEM_KIND[it] ?? '-') !== (ITEM_KIND[cur] ?? '-')) continue;
        const s = open.find((k) => (tagsOf(it)[k] ?? 0) > 0); if (!s) continue;
        if (own.some((k) => !((tagsOf(it)[k] ?? 0) > 0)) || others.some((x) => group(it).includes(x))) continue;
        const ti = usable(it, others); if (fits(ti) < RULE.LINE_KEEP * fc) continue;
        const g = worth(ti) - wc; if (g >= RULE.MARGIN && (!best || g > best.g)) best = { i, it, s, g };
      }
    }
    if (!best) break;
    swaps.push({ out: out[best.i], in: best.it, stat: best.s, card: want.get(best.s).card, why: want.get(best.s).why, gain: best.g }); out[best.i] = best.it;
  }
  const bi = out.findIndex((n) => BOOTS.test(n));
  if (bi >= 0 && !locked.has(out[bi])) { const cur = out[bi], others = out.filter((_, j) => j !== bi), tc = usable(cur, others);
    const b = POOL.filter((n) => BOOTS.test(n) && bootKind(n) === bootKind(cur) && fits(usable(n, others)) >= RULE.LINE_KEEP * fits(tc)).sort((x, y) => worth(usable(y, others)) - worth(usable(x, others)))[0];
    const s = b && [...want.keys()].find((k) => (tagsOf(b)[k] ?? 0) > (tagsOf(cur)[k] ?? 0));
    const g = b ? worth(usable(b, others)) - worth(tc) : 0;
    if (b && s && g >= RULE.MARGIN) { swaps.push({ out: cur, in: b, stat: s, card: want.get(s).card, why: want.get(s).why, gain: g }); out[bi] = b; } }
  return { items: out, swaps, want };
}
