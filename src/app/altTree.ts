// T545 (owner 2026-12-19 «ابي الشجرة شاملة الشخصية والاغراض»): the alternate tree, whole. A card's number comes from what its text needs and
// what the champion's kit and the held cards supply; the items come from what the held cards and the champion use. Nothing here is made from
// games. The reading lives in knowledge/claude-tree (tree.mjs, items.mjs); this file is the same arithmetic on the generated tables, and
// tests/app/altTree.t545.test.ts holds the two together. Used only when the settings choose the alternate tree.
import { ALT_LINKS } from '../ai/altLinkData.js';
import { ALT_SIM } from '../ai/altSimData.js';
import { ITEM_GROUPS } from '../ai/augmentTreesData.js';
import { ALT_BLADE_CARDS, ALT_CARD_AT, ALT_CARDS, ALT_CHAMPS, ALT_CRITPCT, ALT_FREED, ALT_ITEM_CAN, ALT_ITEM_DEEP, ALT_ITEMS, ALT_MANA_HEAL, ALT_LASTING, ALT_NEEDS_CAST, ALT_AMP, ALT_CRIT_AMP, ALT_SHRED, ALT_PEN_FLAT, ALT_IMMOB, ALT_GRIEV, ALT_PEN_PCT, ALT_QUEST, ALT_QUEST_ONE, ALT_ROUTE, ALT_SLOTW, ALT_TEAR, ALT_WINDOW, type AltCard, type AltChamp } from '../ai/altTreeData.js';

const cardOf = (id: number): AltCard | undefined => { const i = ALT_CARD_AT[String(id)]; return i === undefined ? undefined : ALT_CARDS[i]; };
/** The held cards, one per card (two twin ids of one card count once), with the id that was held. */
const heldCards = (held: readonly number[]): { id: number; c: AltCard }[] => {
  const out: { id: number; c: AltCard }[] = [];
  for (const id of held) { const c = cardOf(id); if (c && !out.some((h) => h.c === c)) out.push({ id, c }); }
  return out;
};
const MANA_HEAL = new Set(ALT_MANA_HEAL);
const ITEM_CAN = new Set(ALT_ITEM_CAN), ALWAYS = ['chosen', 'ult', 'flash', 'snowball'];
export const altLinkPoints = (id: number, heldId: number): number => (ALT_LINKS[String(id)] ?? []).find(([ids]) => ids.includes(heldId))?.[1] ?? 0;

export interface AltFit { fit: number; dead: boolean; /** 50, then what the champion moves, the crit cap, the held cards. */ champion: number; crit: number; link: number; linked: number[]; note?: string; /** what the direction of the held cards, chains and partners still to come add */ ahead?: number; aheadNote?: string }
/** The card's number on this champion with these cards held: 50 neutral; 8 when what it cannot work without is missing. */
function altFitCore(champion: number | undefined, id: number, held: readonly number[] = [], key?: 'Q' | 'W' | 'E'): AltFit {
  held = [...new Map(held.map((h) => [ALT_CARD_AT[String(h)] ?? h, h])).values()];   // one card held twice counts once
  const c = cardOf(id), ch = champion === undefined ? undefined : ALT_CHAMPS[String(champion)];
  if (!c) return { fit: 50, dead: false, champion: 0, crit: 0, link: 0, linked: [] };
  const H = heldCards(held.filter((h) => h !== id)).filter((h) => h.c !== c), has = new Set(ch?.has ?? []);
  if (ch?.ro && H.some((h) => h.c.e.includes('ult'))) for (const x of ch.ro) has.delete(x);   // a locked ultimate supplies nothing
  const dead = (note: string): AltFit => ({ fit: 8, dead: true, champion: -42, crit: 0, link: 0, linked: [], note });
  const supplied = (x: string) => has.has(x) || (!c.co && H.some((h) => h.c.d.includes(x)));
  if (H.some((h) => h.c.e.includes('ult')) && [...c.h, ...c.s].flat().includes('ult')) return dead('الألتي مقفل ببطاقة عندك');
  // a card that locks the ultimate turns off a held card that needs it (review 7)
  if (c.e.includes('ult') && H.some((h) => [...h.c.h, ...h.c.s].flat().some((x) => x === 'ult' || x === 'ult_damage'))) return { fit: 25, dead: false, champion: -25, crit: 0, link: 0, linked: [], note: 'تقفل الألتي اللي تحتاجه بطاقة عندك' };
  let v = 50, note: string | undefined;
  // the chosen ability: the card sits on ONE of Q, W, E, and that ability itself must do what the card needs
  const sw = ALT_SLOTW[c.n];
  if (sw && ch) {
    const sc = (k: 'Q' | 'W' | 'E' | 'R'): number | null => {
      const T = k === 'Q' ? ch.q : k === 'W' ? ch.w : k === 'E' ? ch.e : ch.r ?? [];
      if (T.includes('no_cast') && ALT_NEEDS_CAST.includes(c.n)) return null;   // fires on a cast or brings a cooldown back: an ability never cast cannot carry it
      const t1 = (x: string) => x === 'lasting' ? ALT_LASTING.some((y) => T.includes(y)) : x === 'window' ? ALT_WINDOW.some((y) => T.includes(y)) && !T.includes('channel') : T.includes(x);
      const tt = (x: string) => x.split('&').every(t1);
      if (sw.must.length && !sw.must.some(tt)) return sw.must[0] === 'lasting' || sw.must[0] === 'window' ? -15 : null;
      return 4 * Math.min(3, sw.like.filter(tt).length) - 6 * sw.avoid.filter(tt).length - (T.includes('no_cast') ? 10 : 0);
    };
    // a card whose text gives ultimates more may sit on the ultimate too, unless a held card locked it (review 7)
    const got = (key ? [key] : [...(['Q', 'W', 'E'] as const), ...(sw.r && ch.r?.length && !H.some((h) => h.c.e.includes('ult')) ? ['R' as const] : [])]).map(sc).filter((x): x is number => x !== null);
    if (!got.length) return dead(key ? 'القدرة المعروضة لا تفعل ما تحتاجه البطاقة' : 'لا توجد عندك قدرة تفعل ما تحتاجه البطاقة');
    v += Math.max(...got);
    // a card that powers ONE ability is worth that ability's damage: a tank's or a support's abilities hold and protect more than they hurt
    // not a card that powers a heal or a shield: that is what a support's ability does
    if (['tank', 'support'].includes(ch.roles[0]) && !sw.must.some((x) => /heal|shield/.test(x)) && !c.r.includes('enchanter')) v -= 6;
  }
  const SC: Record<string, string> = { hp: 'hp', as: 'as', crit: 'crit', haste: 'haste', ms: 'ms', armor: 'armor', mr: 'mr', mana: 'mana', hsp: 'heal_power' };
  let grow = 0;
  for (const g of new Set(c.g)) if (ch && SC[g] && ch.sc.includes(SC[g]) && grow < 2) { grow++; v += 5; }
  // the ability numbers (game files): an AP card on a kit whose abilities have no AP ratio is weak, and strong where they have a lot
  if (ch?.kap !== undefined) { const g = new Set(c.g); if (g.has('ap') && !g.has('ad')) { if (ch.kap >= 1.5) v += 3; else if (ch.kap < 0.3) v -= 4; } if (g.has('ad') && !g.has('ap') && (ch.kad ?? 0) < 0.3 && ch.atk <= 1) v -= 4;
    if (g.has('ad') && !g.has('ap')) { if ((ch.kad ?? 0) >= 1.5) v += 3; if (ch.atk >= 3 && ch.sc.includes('ad')) v += 3; } }   // an AD card where the abilities or the attacks grow with AD
  // a card that turns AD (or AP) into something else takes away the damage of what grows with it (owner 12-19, Tickle Monster on Olaf)
  if (ch?.kad !== undefined) for (const x of ['ad', 'ap']) if (c.e.includes(x)) { const k = x === 'ad' ? ch.kad : (ch.kap ?? 0), on = H.some((h) => h.c.n !== c.n && h.c.r.includes('onhit')); let d = Math.min(12, 6 * k) + (x === 'ad' && ch.atk >= 2 && ch.sc.includes('ad') ? 3 : 0); if (on) d *= 0.25; if (d >= 1) v -= d; }   // on the on-hit road little is lost
  // a close-fight card does little for one who hits from far; a card that only makes you tanky does little for a damage dealer (owner 12-20)
  if (ch && c.e.includes('close') && has.has('melee')) v -= 8;
  // a card built on dashes counts little when his only dash is the ultimate or the passive (review 7)
  if (ch && c.h.some((alt) => alt.includes('dash') && alt.every((x) => x === 'dash' || x === 'dash_spell')) && ![ch.q, ch.w, ch.e].some((T) => T.some((x) => x === 'dash' || x === 'blink'))) v -= 15;   // knocks a melee champion out of his fight
  if (ch?.us !== undefined && c.e.includes('ult')) v -= Math.max(-9, Math.min(9, 3 * (ch.us - 2)));   // locking the ultimate costs what it is worth
  if (ch && c.r.includes('enchanter') && !has.has('heal_ally') && !has.has('shield_ally')) v -= 6;   // his heals and shields are only for himself
  if (ch && c.r.includes('bruiser') && !c.e.includes('range') && has.has('ranged') && has.has('long_range')) v -= 6;
  if (ch && c.r.includes('tank') && !c.r.some((x) => ['caster','attack','crit','onhit','hybrid','speed','summoner','utility','ap_burst','ap_dot','enchanter'].includes(x)) && ['marksman', 'mage', 'assassin'].includes(ch.roles[0])) v -= 6;
  // a card that gives only one damage type is wasted on a champion who builds none of it (owner 12-20)
  if (ch) { const g = new Set(c.g); for (const [x, y] of [['ap', 'ad'], ['ad', 'ap']]) if (g.has(x) && !g.has(y) && !ch.sc.includes(x) && !H.some((h) => h.c.e.includes(x) && h.c.g.includes(y) && ch.sc.includes(y))) v -= 8; }   // unless a held card converts it into his stat (review 8, escAPADe)
  // every stat a card takes away costs the growth his kit has with it (owner 12-19); less damage suits a tank, not a damage dealer
  if (ch) for (const x of c.e) if (['as', 'hp', 'mana', 'ms'].includes(x) && ch.sc.includes(x)) v -= ch.sc[0] === x ? 10 : 7;
  if (ch && c.e.includes('damage')) v += ['tank', 'support'].includes(ch.roles[0]) ? 4 : -6;
  if (ch && c.g.includes('vamp') && has.has('heal_self') && has.has('melee')) v += 5;   // he heals himself in melee
  // ultimate cards are worth what the ultimate is worth
  if (ch?.us !== undefined && ([...c.h, ...c.s].flat().includes('ult') || c.g.includes('ult_haste'))) v += Math.max(-9, Math.min(9, 3 * (ch.us - 2)));
  const missing = c.h.filter((alt) => !alt.some(supplied));
  if (missing.length && missing.every((alt) => alt.includes('item_quest'))) note = 'تحتاج غرضها، يُشترى أولاً'; else if (missing.length && missing.every((alt) => alt.some((x) => ITEM_CAN.has(x)))) { v = 40; note = 'تحتاج غرضاً يشغّلها'; } else if (missing.length) return dead('شرطها لا يتحقق عندك');
  for (const alt of c.h) if (alt.some((x) => has.has(x)) && !alt.every((x) => ALWAYS.includes(x))) { const m = alt.find((x) => has.has(x)); if (m === 'mana') continue; v += m === 'cc' ? Math.min(18, 6 * (ch?.cc ?? 0)) : 12; }
  let s = 0;
  for (const alt of c.s) { const m = alt.find((x) => has.has(x)); if (m && s < 3) { s++; v += 6; } }
  // a pure damage card on a champion who opens as a tank or a support, unless his kit hits on-hit
  if (ch && (ch.roles[0] === 'tank' || ch.roles[0] === 'support') && !has.has('onhit') && c.r.length && c.r.every((r) => DMGR.includes(r) || r === 'caster') && c.r.some((r) => DMGR.includes(r))) v -= 4;
  if (ch && c.sd) { const at = has.has('attack') || has.has('onhit') || has.has('crit'), ab = has.has('ability'); if (c.sd === 1 && !at && ab) v -= 12; if (c.sd === -1 && !ab && at) v -= 12; }
  if (c.h.flat().includes('ranged') && has.has('melee')) return dead('تحتاج بطلاً بعيد المدى');
  // crit counts as the kit counts it (doubled, or 50 from the kit itself); a card that gives only crit keeps of its links the share of its crit still under 100 (review 7)
  const cxF = ch?.kc?.x2 ? 2 : 1, eff = H.reduce((t, h) => t + h.c.cr, 0) * cxF + (ch?.kc?.kit ? 50 : 0), cc = c.cr * cxF, crit = cc && eff + cc > 100 ? -15 : 0;
  const use = cc && c.g.length === 1 && c.g[0] === 'crit' ? Math.max(0, Math.min(1, (100 - eff) / cc)) : 1;
  const links = H.map((h) => [h.id, altLinkPoints(id, h.id)] as const).filter(([, p]) => p !== 0), link = 6 * links.reduce((t, [, p]) => t + (p > 0 ? p * use : p), 0);
  return { fit: Math.max(0, Math.min(100, Math.round(v + crit + link))), dead: false, champion: v - 50, crit, link, linked: links.filter(([, p]) => p > 0).map(([h]) => h), note };
}

/** T791 (owner 2026-12-28 «ابي الشجرة تركب لي ايتمات كور وايتمات المساعده ضد العدو»): the first `core` items are the build's own; after them up to `most`
 *  items answer what the enemy team has. From the item texts, never from games. */
export const ALT_COUNTER = { core: 3, most: 2 };
/** Shop items that are bought for the enemy only, with the tags of their live texts (12-28). */
const COUNTER_TAGS: Record<string, string[]> = { "Serpent's Fang": ['ad', 'apen'], 'Chempunk Chainsword': ['ad', 'hp', 'haste'] };
export type FoeNeed = 'tanks' | 'heal' | 'shield' | 'dive' | 'magic';
export interface AltCounter { item: string; need: FoeNeed; /** it took the place of an item of its own shop group */ group?: boolean; /** the build had it anyway */ had?: boolean }
/** What the enemy team has a lot of, the most pressing first: two tanks (as the burn cards read it), one strong healer or shielder (Soraka, Karma) or three
 *  lesser ones, three who dive or deal physical damage, three who deal magic damage. */
export const foeNeeds = (t: AltTeams): FoeNeed[] => {
  const all: [FoeNeed, number][] = [['tanks', t.tanks / 2], ['heal', (t.heal ?? 0) / 3], ['shield', (t.shield ?? 0) / 3], ['dive', Math.max(t.dive ?? 0, t.physical ?? 0) / 3], ['magic', (t.magic ?? 0) / 3]];
  return all.filter(([, r]) => r >= 1).sort((a, b) => Number(a[0] === 'magic') - Number(b[0] === 'magic') || b[1] - a[1]).map(([k]) => k);   // plain magic damage comes last: magic resist boots and items answer it already
};
/** The items whose own text answers each need, by the kind of build: health-percent damage for tanks, a healing cut, a shield cut, a stasis or armor for divers, a magic shield. */
const COUNTERS: Record<FoeNeed, Partial<Record<'ap' | 'crit' | 'hits' | 'ad' | 'tank', string[]>>> = {
  tanks: { ap: ["Liandry's Torment"], hits: ['Blade of The Ruined King'], crit: ["Lord Dominik's Regards", 'Mortal Reminder'], ad: ['Black Cleaver', "Serylda's Grudge"] },
  heal: { ap: ['Morellonomicon'], crit: ['Mortal Reminder'], hits: ['Chempunk Chainsword'], ad: ['Chempunk Chainsword'], tank: ['Thornmail'] },
  shield: { crit: ["Serpent's Fang"], hits: ["Serpent's Fang"], ad: ["Serpent's Fang"] },
  dive: { ap: ["Zhonya's Hourglass"], crit: ['Immortal Shieldbow'], ad: ["Death's Dance"] },
  magic: { ap: ["Banshee's Veil"], hits: ["Wit's End"], ad: ['Maw of Malmortius'] },
};
export interface AltBuild { side: 'AP' | 'AD'; items: string[]; tank: boolean; noDefence: boolean; freed: number; /** T579: for the items asked about, how each scores for him now and the least of the items he buys. */ worth?: { item: string; s: number }[]; last?: number; /** T791: the items that answer the enemy team, with what they answer. */ counters?: AltCounter[] }
/** The items for this champion with these cards: every item has a card or the champion using it; merge pieces first, then one stacking item,
 *  then boots; crit with the cards never passes 100%; one Spellblade item; one Tear item; two magic-penetration items at most. */
// ---- Flexible builds (owner 2026-12-19 «اعتمدها كلها»): the card's number also asks where the build is going.
// haste (caster) serves a tank or a support as much as a mage: it is no direction against them
const DMGR = ['ap_burst', 'ap_dot', 'attack', 'crit', 'onhit', 'lethality', 'hybrid'];
const grp = (r: string): string | null => DMGR.includes(r) ? 'dmg' : r === 'tank' ? 'tank' : r === 'enchanter' ? 'sup' : null;
const vote1 = (c: AltCard): number => {
  const all = [...c.g, ...c.s.flat(), ...c.h.flat()];
  if (all.includes('ap') && !all.includes('ad')) return 1;
  if (all.includes('ad') && !all.includes('ap')) return -1;
  if (!all.includes('ap') && !all.includes('ad')) { if (c.r.some((x) => x === 'ap_burst' || x === 'ap_dot')) return 1; if (c.r.some((x) => x === 'crit' || x === 'lethality')) return -1; }
  return 0;
};
const STATCH: Record<string, (ch: AltChamp) => boolean> = {
  hp: (c) => c.sc.includes('hp'), ap: (c) => (c.kap ?? 0) >= 1.5, ad: (c) => (c.kad ?? 0) >= 1.5 || c.atk >= 2, as: (c) => c.sc.includes('as'), crit: (c) => c.sc.includes('crit'),
  haste: (c) => c.sc.includes('haste'), ms: (c) => c.sc.includes('ms'), armor: (c) => c.sc.includes('armor'), mr: (c) => c.sc.includes('mr'), mana: (c) => c.has.includes('mana'),
};
/** A stat both cards meet on (one gives it, the other grows with it) that the champion grows with too. */
const chainStat = (a: AltCard, b: AltCard, ch: AltChamp): string | null => {
  for (const [x, y] of [[a, b], [b, a]] as const) for (const s of x.g) if (y.s.flat().includes(s) && STATCH[s]?.(ch)) return s;
  return null;
};
let REP: number[] | undefined, LI: Map<number, Map<number, number>> | undefined;
/** Link points between two cards by their place in the card list (twin ids of one card share it). */
const linkAt = (a: number, b: number): number => {
  if (!LI) { LI = new Map(); for (const [k, rows] of Object.entries(ALT_LINKS)) { const i = ALT_CARD_AT[k]; if (i === undefined) continue; let m = LI.get(i); if (!m) LI.set(i, m = new Map()); for (const [ids, p] of rows) { const j = ALT_CARD_AT[String(ids[0])]; if (j !== undefined) m.set(j, p); } } }
  return LI.get(a)?.get(b) ?? 0;
};
const BASE = new Map<string, AltFit>();
/** The card's number on this champion with these cards held, and where it takes the build. */
/** T661: a held card that turns one damage stat into the other (toward the build's side) turns every item's stat; false (default, the owner's choice 12-27): only together with a card that lets abilities crit. */
export const ALT_T661 = { turnAll: false };
/** T983: a card that only ability casts set off (Skilled Sniper, Infernal Conduit, Archmage…) and that gives no damage stat of its own. */
export const ALT_T983 = { on: true, winter: true };
const castOnly = (c: AltCard): boolean => { const all = [...c.h, ...c.s].flat(); return c.sd < 0 && c.r.includes('caster') && all.includes('ability') && !all.includes('attack') && !c.g.includes('ad') && !c.g.includes('ap'); };
/** 1 AD costs 35 gold and 1 AP 20: abilities pay as well for AP items as for AD items when their AP ratios times this reach their AD ratios. */
const AP_PER_AD = 35 / 20;
/** T579: the most a card loses when the item it needs gives this champion nothing (the size the tree uses for the wrong way of dealing damage). */
export const ALT_FOREIGN = 12;
/** At this share of his least own item, or above, the item is his: the card loses nothing. The item scores rank a build; between near items they are not exact, so only an item that gives him next to nothing counts. */
export const ALT_FOREIGN_SHARE = 0.25;
const FOREIGN = new Map<string, number>();   // by the hand in its own order: the builder reads it in that order
/** 0 when the card's item is worth at least ALT_FOREIGN_SHARE of the least item he buys with these cards, 1 when it is worth nothing to him; the mean over a quest's items, the best of a choice. */
function foreignItem(champion: number, c: AltCard, held: readonly number[]): number {
  const all = ALT_QUEST[c.n], one = ALT_QUEST_ONE[c.n], ask = all ?? one;
  if (!ask) return 0;
  const key = `${champion}:${c.n}:${held.join()}`, was = FOREIGN.get(key);
  if (was !== undefined) return was;
  const b = altBuild(champion, held, undefined, ask, c), last = b?.last ?? 0;
  const lack = (b?.worth ?? []).map((w) => b!.items.includes(w.item) || !(last > 0) || !Number.isFinite(last) ? 0 : 1 - Math.max(0, Math.min(1, w.s / (ALT_FOREIGN_SHARE * last))));
  const v = !lack.length ? 0 : all ? lack.reduce((t, x) => t + x, 0) / lack.length : Math.min(...lack);
  if (FOREIGN.size > 20000) FOREIGN.clear();
  FOREIGN.set(key, v);
  return v;
}
export function altFit(champion: number | undefined, id: number, held: readonly number[] = [], key?: 'Q' | 'W' | 'E'): AltFit {
  held = [...new Map(held.map((h) => [ALT_CARD_AT[String(h)] ?? h, h])).values()];   // one card held twice counts once
  const r = altFitCore(champion, id, held, key), c = cardOf(id), ch = champion === undefined ? undefined : ALT_CHAMPS[String(champion)];
  if (r.dead || !ch || !c) return r;
  const H = heldCards(held.filter((h) => h !== id)).filter((h) => h.c !== c), has = new Set(ch.has);
  let v = r.fit, ahead: string | undefined;
  // T579: a card that works only through an item it makes him buy costs what that item is short of the least item of his own build
  const short = foreignItem(champion!, c, H.map((h) => h.id));   // H leaves out the card itself and its twin ids
  if (short > 0) { v -= ALT_FOREIGN * short; if (short >= 0.5) ahead = 'غرضها لا يناسب بلدك'; }
  // 1) two held cards one way: a card that only goes another way loses; same for the other damage side
  const n: Record<string, number> = {};
  for (const h of H) for (const g of new Set(h.c.r.map(grp).filter((x): x is string => !!x))) n[g] = (n[g] ?? 0) + 1;
  const top = Object.entries(n).filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1]);
  if (top.length && (top.length === 1 || top[0][1] > top[1][1])) { const cg = new Set(c.r.map(grp).filter(Boolean)); if (cg.size && !cg.has(top[0][0])) { v -= 8; ahead = 'تعاكس اتجاه بطاقاتك'; } }
  const vote = H.reduce((s, h) => s + vote1(h.c), 0), cv = vote1(c);
  if (Math.abs(vote) >= 2 && cv && Math.sign(cv) !== Math.sign(vote)) { v -= 8; ahead = 'تعاكس نوع ضرر بطاقاتك'; }
  // 2) a chain: this card, a held card and the champion all on one stat
  if (H.some((h) => chainStat(c, h.c, ch))) { v += 3; ahead ??= 'سلسلة مع بطاقة عندك وبطلك'; }
  // 3) an item can power what the champion lacks for it
  if (c.s.some((alt) => alt.some((x) => ITEM_CAN.has(x)) && !alt.some((x) => has.has(x) || H.some((h) => h.c.d.includes(x))))) { v += 3; ahead ??= 'غرض يشغّلها'; }
  // 4) what it opens next: its best partners still to come that suit this champion (worth less as picks run out)
  const left = Math.max(0, 3 - H.length) / 3;
  if (left > 0) {
    if (!REP) { REP = []; for (const [k, i] of Object.entries(ALT_CARD_AT)) if (REP[i] === undefined) REP[i] = Number(k); }
    const ps: number[] = [];
    const ci = ALT_CARD_AT[String(id)];
    ALT_CARDS.forEach((p, i) => {
      if (p === c || H.some((h) => h.c === p)) return;
      const pid = REP![i], l = linkAt(ci, i);
      if (l < 2) return;
      const bk = `${champion}:${i}`;
      let b = BASE.get(bk);
      if (!b) { b = altFitCore(champion, pid, []); BASE.set(bk, b); }
      if (b.dead || b.fit < 55) return;
      const hs = H.reduce((s, h) => s + linkAt(i, ALT_CARD_AT[String(h.id)]), 0);
      if (hs < 0) return;
      ps.push(l + 0.5 * hs + (chainStat(c, p, ch) ? 1 : 0));
    });
    if (ps.length) { ps.sort((a, b) => b - a); const f = Math.min(6, ps[0] + 0.5 * (ps[1] ?? 0)) * left; if (f >= 0.5) { v += f; ahead ??= 'تفتح بلداً قوياً مع بطاقات قادمة'; } }
  }
  const fit = Math.max(0, Math.min(100, Math.round(v)));
  return { ...r, fit, ahead: fit - r.fit, aheadNote: ahead };
}

/** T557 (owner 2026-12-23 «ايوه جهّزها»): the simulator's ORDER inside a first offer. The offered cards the simulator knows on this champion and
 *  the text rule does not call dead keep the LEVEL of their text numbers (their mean) and stand in the simulator's order, ALT_SIM_STEP points
 *  apart; cards whose values are closer than the simulator's own minimum gap share a place. Every other card keeps its text number, so a card
 *  the simulator does not know is still compared by the texts. A card the texts call unsuited to the champion (a negative champion part)
 *  is left to the texts too: the simulator counts damage and durability only, not reach, control or movement, so it must not lift such a card. Returns the points to add to each such card. Nothing moves with fewer than two
 *  known cards, or once a card is held: the simulator's table is a first pick with no card, and that is all that was read (T556: order only,
 *  never the size of a gap). ALT_SIM holds no card's win rate or pick count: it is the fight engine run on the texts. The engine's fixed fight does
 *  hold general numbers taken from games and screens (attack uptime, kills and takedowns a level, target switches from the time between deaths,
 *  stack growth): the owner accepted those in this tree on 2026-12-23 (T556 S6-ALT-SIM.md). */
export const ALT_SIM_STEP = 6;
/** The simulator's minimum gap between two cards, in ALT_SIM's thousandths of log value (the scorer's 0.01). */
export const ALT_SIM_TIE = 10;
export function altSimShift(champion: number | undefined, offered: readonly number[], held: readonly number[] = [], keys: Readonly<Partial<Record<number, string>>> = {}): Map<number, number> {
  const out = new Map<number, number>(), row = champion === undefined ? undefined : ALT_SIM[String(champion)];
  if (!row || held.length) return out;
  const at = (id: number): number | undefined => ALT_CARD_AT[String(id)];
  // A card whose ability the player named is judged by the texts for that ability: the simulator did not run it that way.
  const keyed = new Set(offered.filter((id) => keys[id] !== undefined).map(at));
  // One entry per text card: two ids of one card (aliases) are one card and get one number.
  const g: number[] = [];
  for (const id of offered) { const i = at(id); if (i === undefined || g.includes(i) || keyed.has(i) || row[String(i)] === undefined) continue; const a = altFit(champion, id); if (a.dead || a.champion < 0) continue; g.push(i); }
  if (g.length < 2) return out;
  const base = g.map((i) => altFit(champion, offered.find((id) => at(id) === i)!).fit), v = g.map((i) => row[String(i)]!);
  // Places from the lowest value up: a card shares the place of the lowest card of its group while it is under the minimum gap above THAT card,
  // so a chain of near-ties cannot hide a clear gap between its two ends.
  const order = g.map((_, k) => k).sort((x, y) => v[x]! - v[y]!), place: number[] = [];
  let p = 0, lo = v[order[0]!]!;
  for (const k of order) { if (v[k]! - lo >= ALT_SIM_TIE) { p++; lo = v[k]!; } place[k] = p; }
  const mt = base.reduce((s, x) => s + x, 0) / g.length, mp = place.reduce((s, x) => s + x, 0) / g.length;
  g.forEach((i, k) => { const target = Math.max(10, Math.min(100, Math.round(mt + ALT_SIM_STEP * (place[k]! - mp)))); for (const id of offered) if (at(id) === i) out.set(id, target - altFit(champion, id).fit); });
  return out;
}

/** One card leans a little, two cards turn the build (T546: with ONE odd card the best players kept their own build). */
const lean = (n: number): number => n >= 2 ? 1 : 0.25 * n;
/** T587: two items with the same score are a tie; the table's order decides it, not the rounding of a sum. */
const BY_SCORE = (a: { s: number }, b: { s: number }): number => Math.abs(b.s - a.s) < 1e-9 ? 0 : b.s - a.s;
export function altBuild(champion: number | undefined, held: readonly number[] = [], teams?: AltTeams, ask?: readonly string[], asker?: AltCard): AltBuild | undefined {
  held = held.filter((h) => !altFitCore(champion, h, []).dead);   // a card that cannot work on this champion does not steer his items
  const ch = champion === undefined ? undefined : ALT_CHAMPS[String(champion)];
  if (!ch) return undefined;
  const H = heldCards(held).map((h) => h.c), D: Record<string, number> = {}, src: Record<string, Set<string>> = {}, has = new Set(ch.has.filter((x) => !(ch.ro?.includes(x) && heldCards(held).some((h) => h.c.e.includes('ult'))))), R = new Set(ch.roles), magic = ch.magic;
  if (H.some((c) => c.e.includes('range'))) { has.delete('ranged'); has.add('melee'); }   // a card that takes the attack range away makes him melee: no ranged-only items (review 8, Draw Your Sword)
  const add = (k: string, v: number, who: string) => { D[k] = (D[k] || 0) + v; if (v > 0) (src[k] ??= new Set()).add(who); };
  const open = R.has('marksman') ? (ch.sc.includes('ap') && !ch.sc.includes('crit') ? ['onhit', 'attack'] : ['crit', 'attack']) : R.has('tank') ? ['tank'] : R.has('mage') ? ['ap_burst', 'caster'] : R.has('assassin') ? [magic ? 'ap_burst' : 'lethality'] : R.has('fighter') ? ['bruiser'] : R.has('support') ? [(has.has('heal_ally') || has.has('shield_ally')) && ch.roles[0] === 'support' ? 'enchanter' : magic ? 'ap_burst' : 'tank'] : [magic ? 'ap_burst' : 'bruiser'];
  // the cards can turn the whole build: each held damage card, with no support or tank card held, takes half of the champion's support/tank opening away
  // haste alone is no direction
  const DMG = ['ap_burst', 'ap_dot', 'attack', 'crit', 'onhit', 'lethality', 'hybrid'];
  const dmgN = H.filter((c) => c.r.some((x) => DMG.includes(x)) && !c.r.some((x) => x === 'enchanter' || x === 'tank')).length;
  const turn = H.some((c) => c.r.some((x) => x === 'enchanter' || x === 'tank')) ? 0 : lean(dmgN);
  const tankN = H.filter((c) => c.r.includes('tank')).length, supN = H.filter((c) => c.r.includes('enchanter')).length;
  const spdN = H.filter((c) => c.r.includes('speed') && !c.r.some((x) => x === 'enchanter' || x === 'tank' || DMG.includes(x))).length;
  const off = (r: string) => r === 'enchanter' ? (supN ? 0 : lean(dmgN + tankN + spdN)) : r === 'tank' ? (tankN ? 0 : lean(dmgN + supN + spdN)) : 0;
  const tankTurn = dmgN || supN || (!['tank', 'support'].includes(ch.roles[0]) && tankN < 2) ? 0 : lean(tankN);
  // every direction: two held cards that build in a direction the champion does not open with step his own stats back
  // a damage card on a champion who deals damage keeps his own stats (owner 12-20 games, Yasuo went full tank)
  const dd = !['tank', 'support'].includes(ch.roles[0]), own = H.some((c) => c.r.some((x) => open.includes(x) || (dd && DMG.includes(x)))), turnAll = own ? 0 : lean(H.filter((c) => c.r.some((x) => ALT_ROUTE[x])).length);
  const w0 = (H.length ? Math.max(0.4, 1 - 0.3 * H.length) : 1) * (1 - 0.7 * turnAll);
  const top = Math.max(1, ...Object.entries(ch.ans).filter(([k]) => !((k === 'crit' || k === 'as') && !has.has('attack'))).map(([, v]) => v));
  for (const [k, v] of Object.entries(ch.ans)) if (v > 0 && !((k === 'crit' || k === 'as') && !has.has('attack'))) add(k, Math.min(k === 'mpen' || k === 'apen' ? 2.5 : 4, 4 * v / top) * w0 * (ch.roles[0] === 'tank' ? 0.4 : 1), 'the champion');
  if ((has.has('heal_ally') || has.has('shield_ally')) && ch.roles[0] === 'support' && !open.includes('enchanter')) open.push('enchanter');
  const wide = (r: string) => r === 'tank' || r === 'enchanter' || r === 'bruiser';
  for (const r of open.filter((x) => !wide(x))) for (const [k, v] of Object.entries(ALT_ROUTE[r])) if (k !== 'ad' && k !== 'ap') add(k, v * w0 * 0.6, 'the champion');
  for (const r of open.filter(wide)) for (const [k, v] of Object.entries(ALT_ROUTE[r])) if (k !== 'ad' && k !== 'ap') add(k, v * w0 * 1.5 * (1 - off(r)), 'the champion');
  if (has.has('mana')) add('mana', 0.3, 'the champion');
  const SM: Record<string, string> = { hp: 'hp', armor: 'armor', mr: 'mr', as: 'as', crit: 'crit', mana: 'mana', haste: 'haste', ms: 'ms', heal_power: 'hsp', lethality: 'apen' };
  for (const k of ch.sc) { const m = SM[k]; if (m && !((m === 'crit' || m === 'as') && !has.has('attack'))) add(m, 1.5 * w0 * (m === 'hsp' ? 1 - off('enchanter') : 1), 'the champion'); }
  if (has.has('onhit') && !ch.sc.includes('crit')) add('onhit', 1.5 * w0, 'the champion');
  // a magic caster who rarely attacks and grows with no attack stat takes a card's crit, not its attack road nor items for its attacks (owner 12-20, Veigar)
  const noAtk = ch.atk <= 1 && ch.magic && ['mage', 'support'].includes(ch.roles[0]) && !ch.sc.some((s) => ['as', 'crit', 'onhit'].includes(s));
  // a card that lets abilities apply on-hit keeps on-hit items for a caster (review 8, creators on Ethereal Weapon)
  // T661 (creators 12-27; texts: ADAPt «تحوّل ضرر الهجوم الإضافي إلى قوة قدرة», escAPADe the reverse): a held card that turns one damage stat into the other, on a kit that grows with what it becomes,
  // turns every item's stat toward the build's side (not only the asked items'); with a card that lets abilities crit held too, crit is his own stat: a crit item is an item of his side,
  // the crit multiplier comes in, crit fills to 100. turned661: the AD↔AP turn only (Tickle Monster's AD → attack speed keeps the asked-items rule of T579)
  const uses = (y: string): boolean => ch.sc.includes(y) || ((y === 'ap' || y === 'ad') && STATCH[y](ch)) || (y === 'as' && ch.atk >= 2);   // the tree's own marks for a kit that grows with it
  const turned = (x: string): string => { if (x !== 'ap' && x !== 'ad') return x; return ['ap', 'ad', 'as'].find((y) => y !== x && H.some((c) => c.e.includes(x) && c.g.includes(y)) && uses(y)) ?? x; };   // a held card turns this stat into another (its text: all AD becomes AP, or attack speed), and his kit grows with what it becomes: the card's own demand is no use for it
  const turned661 = (x: string): string => { const y = turned(x); return y === 'ad' || y === 'ap' ? y : x; };
  const spellCrit661 = H.some((c) => c.r.includes('crit') && [...c.h, ...c.s].flat().includes('ability'));
  let sideScore = ((ch.ans.ap || 0) - (ch.ans.ad || 0) - (has.has('crit') && ch.kad !== undefined && ch.kad >= (ch.kap ?? 0) ? (ch.ans.crit || 0) : 0)) / 8 + (ch.sc.includes('ap') && !ch.sc.includes('ad') ? 2 : 0) - (ch.sc.includes('ad') && !ch.sc.includes('ap') ? 2 : 0);
  for (const c of H) { const all = [...c.g, ...c.s.flat(), ...c.h.flat()]; if (all.includes('ap') && !all.includes('ad')) sideScore += 1.5; if (all.includes('ad') && !all.includes('ap')) sideScore -= 1.5; }
  { const uN = H.filter((c) => [...c.h, ...c.s].flat().includes('ult') || c.g.includes('ult_haste')).length; if (uN && ch.ur) sideScore += ch.ur * 1.5 * Math.min(2, uN); }
  { const hy = H.filter((c) => c.r.includes('hybrid')).length; if (hy && ch.kap !== undefined && Math.abs(ch.kap - (ch.kad ?? 0)) >= 0.5) sideScore += Math.sign(ch.kap - (ch.kad ?? 0)) * 1.5 * Math.min(2, hy); }
  let vote = 0;
  for (const c of H) { const all = [...c.g, ...c.s.flat(), ...c.h.flat()]; if (all.includes('ap') && !all.includes('ad')) vote++; if (all.includes('ad') && !all.includes('ap')) vote--; if (!all.includes('ap') && !all.includes('ad')) { if (c.r.some((x) => x === 'ap_burst' || x === 'ap_dot')) vote++; else if (c.r.includes('lethality') || (c.r.includes('crit') && !all.includes('ability') && !c.r.some((x) => x === 'onhit' || x === 'caster'))) vote--; } }   // a crit card that crits abilities or repeats on-hit effects is no physical vote (review 7)
  // T983: attack damage also feeds his attacks, AP only his abilities. Cards that only casts set off say he plays by his abilities: two of them more than the attack cards (three on a champion who lives by his attacks) make an AP build where his ratios pay for it
  let turned983 = false;
  if (ALT_T983.on && ch.kap && (ch.kad ?? 0) <= ch.kap * AP_PER_AD && vote >= 0) {
    const casts = H.filter(castOnly).length, hits = H.filter((c) => c.sd > 0 || c.g.includes('ad') || c.g.includes('as')).length;
    const burn = H.some((c) => !c.r.includes('tank') && (c.d.includes('dot') || c.s.some((x) => x.includes('dot') && !x.includes('ability') && !x.includes('attack'))) && c.r.length + c.d.length + c.cr > 0);   // the burn items (Liandry's Torment, Blackfire Torch) are AP items only: without a card that asks for burning, casts alone keep his AD (owner line 66: Ezreal opens with Manamune)
    if (burn && casts >= 2 && casts + Math.max(0, vote - H.filter((c) => castOnly(c) && c.r.some((x) => x === 'ap_burst' || x === 'ap_dot')).length) - hits >= (ch.atk >= 3 ? 3 : 2)) { vote = Math.max(vote, 2); turned983 = sideScore < 0; }
  }
  // two cards more on one damage side than the other decide the side outright, whatever the champion is; his own stats of the other side step back
  const ap = Math.abs(vote) >= 2 ? vote > 0 : sideScore >= 0;
  // T661: the turn counts when what the stat becomes is the build's side (ADAPt on an AP build, escAPADe on an AD build); crit is his own with an ability-crit card
  const conv661 = turned661(ap ? 'ad' : 'ap') === (ap ? 'ap' : 'ad') && (ALT_T661.turnAll || spellCrit661), critOwn661 = conv661 && spellCrit661;
  const tagsOf661 = (n: string): string[] => (conv661 ? ALT_ITEMS[n].map((x) => (x === (ap ? 'ad' : 'ap') ? (ap ? 'ap' : 'ad') : x)) : ALT_ITEMS[n]);   // only the off-side stat turns into the side
  const spellOn = H.some((c) => c.r.includes('onhit') && [...c.h, ...c.s].flat().includes('ability')), atkOff = (k: string) => noAtk && ['attack', 'crit', 'as', 'onhit'].includes(k) && !(k === 'onhit' && spellOn) && !(k === 'crit' && critOwn661);
  // a champion who deals damage and holds a damage card takes a tank card's road at half: the card brings its own defence (owner 12-20 games, Yasuo)
  const tankHalf = !['tank', 'support'].includes(ch.roles[0]) && H.some((c) => c.r.some((x) => DMG.includes(x)));
  // a card's road against the champion's own role counts half until two such cards are held (sweep 12-21: Evelynn full tank, Dr. Mundo full marksman)
  const offRole = (r: string) => !['tank', 'support'].includes(ch.roles[0]) ? r === 'tank' : ch.roles[0] === 'tank' ? !['tank', 'bruiser', 'enchanter'].includes(r) : false, offN = H.filter((c) => c.r.some(offRole)).length;
  for (const c of H) {
    for (const r of c.r) if (!(['tank', 'bruiser'].includes(r) && has.has('ranged') && !['tank', 'fighter'].includes(ch.roles[0])) && !(['crit', 'attack', 'onhit'].includes(r) && atkOff(r))) for (const [k, v] of Object.entries(ALT_ROUTE[r] ?? {})) if (!(r === 'crit' && critOwn661 && noAtk && k === 'as')) add(k, offRole(r) && (offN < 2 || tankHalf) ? v / 2 : v, c.n);   // a ranged damage dealer takes a card's damage, not its tank or bruiser road; T661: his abilities crit, his attacks still don't
    for (const alt of c.s) for (const x of alt) if (x !== 'pen' && alt.length === 1 && !atkOff(x)) add(x, 2, c.n);
    for (const alt of c.h) for (const x of alt) if (x !== 'pen' && alt.length === 1 && !atkOff(x)) add(x, 3, c.n);
    // an item powers what nothing else gives this card
    for (const alt of [...c.s, ...c.h]) if (alt.length > 1 && !alt.some((x) => has.has(x) || H.some((h) => h.d.includes(x)))) { const x = alt.find((y) => ITEM_CAN.has(y)); if (x) add(x, 2, c.n); }
    // T561: a card that turns an amount into damage asks the items for more of every kind of it he already makes (Circle of Death on a healer)
    if (c.d.includes('convert')) for (const alt of c.h) if (alt.length > 1) for (const x of alt) if (has.has(x) && x !== 'pen' && !atkOff(x)) add(x, 2, c.n);
    if (c.g.includes('ap') && !c.g.includes('ad')) add('ap', 1, c.n);
    if (c.g.includes('ad') && !c.g.includes('ap')) add('ad', 1, c.n);
    if (c.n === 'No Mana, No Problem') add('mana', 3, c.n);
    if (c.n === 'Gift of the Drowned') add('apen', 1.5, c.n);
  }
  // an ultimate build: cards that fire on the ultimate or bring it back sooner ask for the items that bring it back sooner
  { const u = H.filter((c) => [...c.h, ...c.s].flat().includes('ult') || c.g.includes('ult_haste')).length; if (u && !H.some((c) => c.e.includes('ult'))) add('ult_haste', 2 * Math.min(2, u), 'your ultimate cards'); }
  for (const c of H) for (const x of c.e) if (x !== 'mana' && D[x] > 0) D[x] = 0;
  // a melee champion who is not an assassin walks into five enemies: he needs to last
  if (has.has('melee') && !ch.roles.includes('assassin') && !(tankTurn > 0)) { add('hp', 1.5, 'the champion is melee'); add('armor', 0.75, 'the champion is melee'); add('mr', 0.75, 'the champion is melee'); if (has.has('heal_self')) add('hsp', 1, 'the champion heals himself'); }
  // crit is bought only where the kit grows with it or a card asks for it (owner 12-20, Lee Sin)
  if (!ch.sc.includes('crit') && !ch.kc?.kit && !H.some((c) => c.g.includes('crit') || [...c.h, ...c.s].flat().includes('crit') || c.r.includes('crit'))) D.crit = 0;
  if (ch.kc?.noDmg && D.crit > 0) D.crit *= 0.5;
  if (ch.kc?.fixedAS && D.as > 0) D.as *= 0.4;
  // T661: the side (sideScore, vote, ap) is decided above, before the roads; two cards more on one side decide it outright and his own stats of the other side step back
  if (turned983) { D.ap = Math.max(0, D.ap ?? 0) + 0.7 * Math.max(0, D.ad ?? 0); D.mpen = Math.max(D.mpen ?? 0, D.apen ?? 0); }   // T983: the damage he wanted from AD items he now wants from AP items
  if (Math.abs(vote) >= 2 && (sideScore - 1.5 * vote >= 0) !== ap) for (const k of ap ? ['ad', 'crit', 'apen', 'onhit'].filter((x) => !(x === 'crit' && critOwn661)) : ['ap', 'mpen']) if (D[k] > 0) D[k] *= 0.3;
  if (turn > 0) add(ap ? 'ap' : 'ad', 2 * turn, 'your cards');
  if (tankTurn > 0) { for (const k of ['ap', 'ad', 'mpen', 'apen', 'crit', 'as', 'haste']) if (D[k] > 0) D[k] *= 1 - 0.7 * tankTurn; add('hp', 2 * tankTurn, 'your cards'); add('armor', tankTurn, 'your cards'); add('mr', tankTurn, 'your cards'); }
  if (spdN) add('ms', 1.5 * Math.min(2, spdN), 'your cards');
  if (D.pen) add(ap ? 'mpen' : 'apen', D.pen, 'pen');
  D[ap ? 'apen' : 'mpen'] = 0;
  // a kit that doubles crit doubles the cards' crit too
  const cx = ch.kc?.x2 ? 2 : 1, cardCrit = H.reduce((t, c) => t + c.cr, 0) * cx + (ch.kc?.kit ? 50 : 0), critSlots = D.crit > 0 ? Math.max(0, Math.floor((100 - cardCrit) / (25 * cx))) : 0;
  const must: string[] = [];
  for (const c of H) for (const i of ALT_QUEST[c.n] ?? []) if (!must.includes(i) && ALT_ITEMS[i]) must.push(i);
  if (H.some((c) => ALT_BLADE_CARDS.includes(c.n))) add('spellblade', 4, 'Upgrade Sheen');
  const freed = H.reduce((t, c) => t + (ALT_FREED[c.n] || 0), 0), slots = 6 + freed;
  if (open.includes('enchanter') && ch.roles[0] === 'support' && !H.length) D.mpen = 0;
  const ench = (open.includes('enchanter') && off('enchanter') < 1) || H.some((c) => c.r.includes('enchanter') && (ch.roles.includes('support') || ['heal_ally', 'shield_ally', 'buff_ally'].some((x) => has.has(x) || c.d.includes(x) || c.g.includes(x))));   // 12-21: an enchanter card makes no enchanter of a damage dealer with nothing for allies
  const hasAny = (...x: string[]) => x.some((y) => has.has(y) || H.some((c) => c.d.includes(y)));
  type Pick = { n: string; s: number; used: boolean; card: boolean; /** T589: the stats a held card (or the enemy team) asks of this item. */ asks?: string[]; quest?: boolean; merge?: boolean; /** T579: put in for a card's trigger whatever it scores: no measure of his own items. */ repair?: boolean };
  // a locked ultimate gives ultimate haste and ultimate-damage items nothing to work on
  const ultLocked = H.some((c) => c.e.includes('ult')); if (ultLocked) D.ult_haste = 0;
  // rule 8: the enemy changes defence only, never how much: the defence the build wants moves to their damage type
  if (teams && teams.magic !== undefined) {
    const ar = D.armor || 0, mr = D.mr || 0;
    if (teams.magic >= 3 && ar > 0) { add('mr', ar * 0.5, 'enemy magic damage'); D.armor = ar * 0.5; }
    else if (teams.magic <= 1 && mr > 0) { add('armor', mr * 0.5, 'enemy physical damage'); D.mr = mr * 0.5; }
  }
  // T561: a heal paid in mana spent is no heal for a champion who spends none; the same test scores the item, accepts it for a card and picks it for one
  const gives = (n: string, x: string): boolean => ALT_ITEMS[n].includes(x) && !((x === 'heal_self' || x === 'heal_ally') && MANA_HEAL.has(n) && !has.has('mana_spend'));
  const onAbility = !!asker?.s.flat().includes('ability') && has.has('ability');
  const scoreOf = (n: string, asked: boolean): Pick => {
    const t = asked ? ALT_ITEMS[n].map(turned) : tagsOf661(n);   // T661: a turning card turns every item toward his side
    let sc = 0, used = false, card = !H.length; const asks: string[] = [];
    // an attack proc that grows with health only is no attack damage for a damage dealer's attack cards (owner 12-20 games, Nocturne took Heartsteel first)
    for (const k of new Set(t)) { const m = t.filter((x) => x === k).length; if (D[k] > 0 && (gives(n, k) || ((asked || conv661) && t.includes(k) && !ALT_ITEMS[n].includes(k))) && !((asked || conv661) && (k === 'ad' || k === 'ap') && ALT_ITEMS[n].includes(k) && H.some((h) => h.e.includes(k))) && !(k === 'attack' && dd && !t.some((x) => ['ad', 'as', 'ap', 'crit', 'onhit', 'lethality'].includes(x)))) { sc += D[k] * (1 + 0.6 * (m - 1)); if (src[k]?.size) { used = true; if ([...src[k]].some((w) => !w.startsWith('the champion'))) { card = true; asks.push(k); } } } }
    if (t.includes(ap ? 'ad' : 'ap') && !t.includes(ap ? 'ap' : 'ad') && !((asked || conv661) && t.some((x, i) => x !== ALT_ITEMS[n][i]))) sc = sc * 0.5 - 2;   // T579: a turned stat is judged by its own demand
    if (ap && t.includes('crit') && !t.includes('ap') && sc > 0 && !critOwn661) sc *= 0.5;   // crit grows only physical hits (T661: unless his abilities crit and the crit items' other stat turns into his)
    if (t.includes('stacking') && sc > 0) sc *= 1.25;
    if (ALT_T983.winter && ALT_TEAR.includes(n) && !t.includes('ad') && !t.includes('ap') && !(D.hp > 0) && !['tank', 'fighter'].includes(ch.roles[0]) && sc > 0) sc *= 0.5;   // T983: Winter's Approach stacks health; a damage dealer nobody asked health of takes his side's mana item
    if ((ALT_ITEM_DEEP[n]?.nd ?? []).includes('long_fight') && has.has('ranged') && !['tank', 'fighter'].includes(ch.roles[0]) && !ch.sc.includes('hp') && sc > 0) sc *= 0.6;   // a long-fight item on a champion who fights from afar
    const dp = ALT_ITEM_DEEP[n];
    if ((t.includes('mana') || dp?.mana) && !has.has('mana') && !(H.some((c) => c.e.includes('mana')) && !ALT_TEAR.includes(n))) sc -= 6;   // unless a card converts item mana (review 8, No Mana, No Problem); a tear still needs mana spent
    if (t.includes('hsp') && !dp?.sup && !ench && !has.has('heal_self') && !has.has('shield_self') && !H.some((c) => c.d.includes('heal_self') || c.d.includes('shield_self')) && sc > 0) sc *= 0.4;
    if (dp?.sup && !ench && !asked) sc = -9;
    if (dp?.sup && !asked && !ch.roles.includes('support') && !ALT_ITEMS[n].some((x) => ['hsp', 'heal_ally', 'shield_ally', 'ap'].includes(x)) && ALT_ITEMS[n].some((x) => ['hp', 'armor', 'mr'].includes(x))) sc = -9;   // T587   // T579: an item a card makes him buy is measured by what it gives him
    if (t.includes('onhit') && !(D.onhit > 0) && ch.atk < 3 && sc > 0 && !(asked && onAbility)) sc *= 0.5;
    if (t.includes('onhit') && ch.kc?.fixedAS && sc > 0 && !(asked && onAbility)) sc *= 0.5;   // a fixed attack speed fires on-hit effects few times (owner 12-20 games, Jhin)
    if (dp && sc > 0) {
      const nd = dp.nd;
      if (nd.includes('attack') && ch.atk <= 1 && !(asked && onAbility) && !H.some((c) => c.r.some((x) => ['attack', 'onhit', 'crit', 'hybrid'].includes(x)))) sc = sc * 0.4 - 2;
      if (nd.includes('ability') && ch.abl <= 1) sc *= 0.6;
      if (nd.includes('ranged') && has.has('melee')) sc = -9;
      if (nd.includes('melee_range') && has.has('ranged') && !(asked && onAbility)) sc = sc * 0.5 - 1;   // T579: the card fires it from ability hits, at any range
      if (nd.includes('heal_or_shield_ally') && !hasAny('heal_ally', 'shield_ally')) sc = -9;
      if (nd.includes('ult_damage') && (ultLocked || !has.has('ult_damage'))) sc = -9;
      if (nd.includes('cc_or_slow') && sc > 0) sc += hasAny('cc', 'slow') ? 1.5 : -1.5;
      if (ALT_IMMOB.includes(n) && !hasAny('cc')) sc = -9;   // its passive fires on an immobilize, and he has none
      if (ultLocked && t.includes('ult_haste')) sc = -9;   // its passive works on the ultimate, and a card locked it (review 7)
      if (dp.hp && (D.hp || 0) > 0 && sc > 0) sc += 1;
    }
    if (ALT_PEN_FLAT.includes(n) && !ap && ch.sc.includes('crit') && !ch.sc.includes('lethality') && sc > 0 && !(H.length && card)) sc *= 0.5;   // a crit carry's damage grows with crit, not lethality
    if (teams && (teams.healers ?? 0) >= 2 && sc > 0 && ALT_GRIEV.includes(n) && ALT_ITEMS[n].some((x) => ['apen', 'mpen', 'armor', 'mr'].includes(x))) sc += 1.5;   // enemy healers: the healing-cut version of a defence or penetration piece (review 8; approved rule 8)
    if (teams && teams.tanks >= 3 && sc > 0) { if (ALT_PEN_PCT.includes(n)) sc += 1.5; else if (ALT_PEN_FLAT.includes(n)) sc -= 1.5; }   // enemy tanks: percent penetration over flat
    if (teams && teams.tanks >= 2 && ap && sc > 0 && COUNTERS.tanks.ap!.includes(n)) sc += 1.5;   // T791: and the burn on their health, for a mage
    return { n, s: sc, used, card, asks };
  };
  const score = (n: string): Pick => scoreOf(n, false);   // one argument: it is handed to map()
  const mergeItems = new Set(H.filter((c) => ALT_FREED[c.n]).flatMap((c) => ALT_QUEST[c.n] ?? []));
  const picked: Pick[] = must.map((n) => ({ ...score(n), quest: true, merge: mergeItems.has(n) }));
  const tags = (p: Pick) => ALT_ITEMS[p.n], tearSet = new Set(ALT_TEAR);
  let critPts = picked.reduce((t, p) => t + (ALT_CRITPCT[p.n] ?? 0) * cx, 0), manaN = 0, blade = picked.some((p) => tags(p).includes('spellblade')), pen = 0, tear = picked.some((p) => tearSet.has(p.n));
  const groups = new Set(picked.map((p) => ALT_ITEM_DEEP[p.n]?.g).filter((g) => !!g));
  // sort is stable, and the table's order is the tie-break, as in items.mjs
  const ranked = Object.keys(ALT_ITEMS).map(score).sort(BY_SCORE);
  const boots = Object.keys(ALT_ITEMS).filter((n) => ALT_ITEMS[n].includes('boots')).map(score).sort(BY_SCORE)[0];
  if (boots) picked.push(boots);
  // a card that upgrades a Spellblade needs one: the best Spellblade item is bought with the quest items
  if (!blade && H.some((c) => ALT_BLADE_CARDS.includes(c.n))) { const b = Object.keys(ALT_ITEMS).filter((n) => ALT_ITEMS[n].includes('spellblade')).map(score).sort(BY_SCORE)[0]; if (b) { picked.splice(boots ? picked.length - 1 : picked.length, 0, { ...b, used: true, card: true, quest: true }); blade = true; critPts += (ALT_CRITPCT[b.n] ?? 0) * cx; } }
  // an upgrade that works on either item of a family buys the better one
  for (const c of H) { const opts = ALT_QUEST_ONE[c.n]; if (!opts || picked.some((p) => opts.includes(p.n))) continue; const b = opts.filter((n) => ALT_ITEMS[n]).map(score).sort(BY_SCORE)[0]; if (!b) continue; picked.splice(boots ? picked.length - 1 : picked.length, 0, { ...b, used: true, card: true, quest: true }); const gr = ALT_ITEM_DEEP[b.n]?.g; if (gr) groups.add(gr); }
  for (const c of ranked) {
    if (picked.length >= slots) break;
    const t = ALT_ITEMS[c.n];
    if (picked.some((p) => p.n === c.n) || c.s <= 0) continue;
    if (t.includes('boots')) continue;
    // every check first, then count it: a rejected item must not use up a limit
    const cp = (ALT_CRITPCT[c.n] ?? 0) * cx;
    if (cp && !(D.crit > 0) && t.includes('crit')) continue;
    if (cp && cardCrit + critPts + cp > 100) continue;
    const sb = t.includes('spellblade'); if (sb && blade) continue;
    const tr = tearSet.has(c.n); if (tr && t.includes(ap ? 'ad' : 'ap') && !t.includes(ap ? 'ap' : 'ad')) continue; if (tr && (tear || !((D.mana || 0) >= 2 || (ap && has.has('mana'))))) continue;
    const mp = t.includes('mpen') && !ALT_SHRED.includes(c.n); if (mp && pen >= 2) continue;   // a resist cut on the target is not the wearer's penetration
    const mn = t.includes('mana') && !tr; if (mn && manaN >= 1 && !((D.mana || 0) >= 2)) continue;
    const gr = ALT_ITEM_DEEP[c.n]?.g; if (gr && groups.has(gr)) continue;
    if (!c.used) continue;
    critPts += cp; if (sb) blade = true; if (tr) tear = true; if (mp) pen++; if (mn) manaN++; if (gr) groups.add(gr);
    picked.push(c);
  }
  // an item that multiplies the damage stat is worth more the more of that stat the build has: it replaces the weakest damage item it beats
  {
    const k = ap ? 'ap' : 'ad', amp = ALT_AMP.find((n) => (ALT_ITEMS[n] ?? []).includes(k)), sideN = picked.filter((p) => tags(p).includes(k)).length;
    if (amp && !ench && !(tankTurn > 0) && (D[k] || 0) > 0 && sideN >= 3 && !picked.some((p) => p.n === amp)) {
      const a = score(amp); a.s += 0.3 * sideN * D[k];
      const i = picked.reduce((w, p, j) => !p.quest && !tags(p).includes('boots') && tags(p).includes(k) && !tags(p).includes('stacking') && (w < 0 || p.s < picked[w].s - 1e-9) ? j : w, -1);
      if (i >= 0 && a.s > picked[i].s) picked[i] = { ...a, used: true };
    }
  }
  // owner 12-19 «الانفنتي ايدج» «Ldr»: a crit build carries the crit multiplier and a crit item with percent armor penetration,
  // each in place of the weakest item that gives no crit, else of the weakest crit item that keeps crit at 100 or under
  // T617: what a later step may not take (a card's trigger item, the last two damage items of a damage dealer, a tank's last two defence items, a mana kit's only mana item). hold617(i, n): place i may go to item n
  const side617 = ap ? 'ap' : 'ad', dmgFloor617 = !['tank', 'support'].includes(ch.roles[0]) && !(tankTurn > 0) && !ench, df617 = (n: string) => ['armor', 'mr', 'hp'].some((x) => ALT_ITEMS[n].includes(x)) && !ALT_ITEMS[n].includes('boots'), tankFloor617 = ch.roles[0] === 'tank' && !dmgN;
  const trig617 = (i: number, n?: string) => H.some((c) => c.h.some((alt) => alt.some((x) => x !== 'pen' && ITEM_CAN.has(x)) && alt.some((x) => gives(picked[i].n, x)) && !(n && alt.some((x) => gives(n, x))) && !alt.some((x) => has.has(x) || H.some((h) => h.d.includes(x)) || picked.some((q, j) => j !== i && gives(q.n, x)))));   // review 1: the only item that meets a held card's trigger (flagged or not)
  const keep618 = (i: number, n?: string) => { const p = picked[i], cnt = (f: (x: string) => boolean) => picked.filter((q) => f(q.n)).length, last = (f: (x: string) => boolean, m: number) => f(p.n) && !(n && f(n)) && cnt(f) <= m; return !trig617(i, n) && !(dmgFloor617 && last((x) => tagsOf661(x).includes(side617), 2)) && !(tankFloor617 && last(df617, 2)) && !(ch.sc.includes('mana') && last((x) => ALT_ITEMS[x].includes('mana'), 1)); }, hold617 = (i: number, n?: string) => !picked[i].repair && keep618(i, n);
  // T615: the crit cap (100% with the cards counted) holds in the late steps too: the place the item takes is left out of the count
  const cap615 = (n: string, i: number) => !(ALT_CRITPCT[n] ?? 0) || cardCrit + picked.reduce((q, p, j) => q + (j === i ? 0 : (ALT_CRITPCT[p.n] ?? 0) * cx), 0) + (ALT_CRITPCT[n] ?? 0) * cx <= 100, tot617 = () => cardCrit + picked.reduce((q, p) => q + (ALT_CRITPCT[p.n] ?? 0) * cx, 0);
    const crB = () => (D.crit || 0) > 0 && (critOwn661 || (!ap && picked.filter((p) => tags(p).includes('crit')).length * cx >= 2));   // T661: crit his own (abilities crit, the crit items' other stat turned into his)   // T616: a kit that doubles crit is a crit build with one crit item
    const free = (p: Pick) => !p.quest && !tags(p).includes('boots') && !(H.length > 0 && p.card);   // an item a held card asks for stays
    const put = (n: string | undefined) => {
      if (!n || picked.some((p) => p.n === n)) return;
      const fits = (i: number) => cardCrit + picked.reduce((s, p, j) => s + (j === i ? 0 : (ALT_CRITPCT[p.n] ?? 0) * cx), 0) + (ALT_CRITPCT[n] ?? 0) * cx <= 100;
      const gr = ALT_ITEM_DEEP[n]?.g;
      // T589: an item a held card asks for may give its place when the incoming item gives every stat asked of it (free items still go first), or, with a crit card held,
      // when it is a crit item no card asks for on-hit and the rest of the build still gives each of those stats twice over. The incoming item must not clash in the shop with one that stays.
      const unmet = (p: Pick) => (p.asks ?? []).filter((g) => !tagsOf661(n).includes(g));   // T661: the incoming item's turned stat counts as given
      const met = (p: Pick) => !p.quest && !tags(p).includes('boots') && !unmet(p).length;
      const order = picked.map((_, j) => j).filter((j) => (free(picked[j]) || met(picked[j])) && !ALT_CRIT_AMP.includes(picked[j].n))
        .sort((a, b) => (Number(free(picked[b])) - Number(free(picked[a]))) || (Number(tags(picked[a]).includes('crit')) - Number(tags(picked[b]).includes('crit'))) || (Math.abs(picked[a].s - picked[b].s) < 1e-9 ? b - a : picked[a].s - picked[b].s));
      const kept = (i: number) => H.some((c) => c.cr > 0) && !unmet(picked[i]).includes('onhit') && !picked[i].quest && !tags(picked[i]).includes('boots') && (ALT_CRITPCT[picked[i].n] ?? 0) > 0 && !ALT_CRIT_AMP.includes(picked[i].n)
        && !(ALT_PEN_PCT.includes(picked[i].n) && tags(picked[i]).includes('crit')) && unmet(picked[i]).every((g) => picked.filter((q, j) => j !== i && tagsOf661(q.n).includes(g)).length >= 2);
      const order2 = picked.map((_, j) => j).filter((j) => !order.includes(j) && kept(j)).sort((a, b) => Math.abs(picked[a].s - picked[b].s) < 1e-9 ? b - a : picked[a].s - picked[b].s);
      for (const i of [...order, ...order2]) {
        if ((order2.includes(i) || !free(picked[i])) && picked.some((p, j) => j !== i && ITEM_GROUPS.some((g) => g.includes(n) && g.includes(p.n)))) continue;
        if (gr && picked.some((p, j) => j !== i && ALT_ITEM_DEEP[p.n]?.g === gr)) continue;
        if (!fits(i)) continue;
        picked[i] = { ...score(n), used: true };
        return;
      }
      // the crit item takes its non-crit twin's place, and the weakest crit item gives way to a damage item so crit stays at 100 (owner 12-20, Lucian)
      if (gr) {
        const i = picked.findIndex((p) => ALT_ITEM_DEEP[p.n]?.g === gr && free(p));
        if (i >= 0) {
          const k = picked.map((_, j) => j).filter((j) => j !== i && free(picked[j]) && !ALT_CRIT_AMP.includes(picked[j].n) && (ALT_CRITPCT[picked[j].n] ?? 0) > 0).sort((x, y) => Math.abs(picked[x].s - picked[y].s) < 1e-9 ? y - x : picked[x].s - picked[y].s)
            .find((j) => cardCrit + picked.reduce((s, p, q) => s + (q === i || q === j ? 0 : (ALT_CRITPCT[p.n] ?? 0) * cx), 0) + (ALT_CRITPCT[n] ?? 0) * cx <= 100);
          if (k !== undefined) {
            const sd = ap ? 'ap' : 'ad';
            const rep = Object.keys(ALT_ITEMS).filter((m) => ALT_ITEMS[m].includes(sd) && !ALT_ITEMS[m].includes(ap ? 'ad' : 'ap') && !ALT_ITEMS[m].includes('crit') && !ALT_ITEMS[m].includes('boots') && !tearSet.has(m) && m !== n && !picked.some((p) => p.n === m) && !ALT_ITEM_DEEP[m]?.g).map(score).filter((x) => x.s > 0).sort(BY_SCORE)[0];
            if (rep) { picked[i] = { ...score(n), used: true }; picked[k] = rep; }
          }
        }
      }
    };
    if (crB()) put(ALT_CRIT_AMP[0]);
    if (crB() && !ap && !picked.some((p) => tags(p).includes('crit') && ALT_PEN_PCT.includes(p.n))) put(ALT_PEN_PCT.filter((n) => (ALT_ITEMS[n] ?? []).includes('crit') && (ALT_ITEMS[n] ?? []).includes('ad')).map(score).sort(BY_SCORE)[0]?.n);
    // a crit build fills crit to 100: one crit item takes the place that lands it on 95 to 100, giving up the least (owner 12-20, Olaf + Soul Siphon at 85%)
    const fill617 = (again?: boolean) => { if (again || crB()) {
      const tot = cardCrit + picked.reduce((s, p) => s + (ALT_CRITPCT[p.n] ?? 0) * cx, 0);
      if (tot < 100) {
        let best: { i: number; a: Pick; cost: number; tier: number } | undefined;
        for (const n of Object.keys(ALT_ITEMS).filter((m) => (ALT_CRITPCT[m] ?? 0) > 0 && tagsOf661(m).includes(side617) && !tagsOf661(m).includes(ap ? 'ad' : 'ap') && !ALT_ITEMS[m].includes('boots') && !tearSet.has(m) && !picked.some((p) => p.n === m))) {   // T661: an item of his side, the turned stat counted
          const a = score(n); if (!(a.s > 0)) continue;
          const gr = ALT_ITEM_DEEP[n]?.g;
          for (let i = 0; i < picked.length; i++) {
            const p = picked[i];
            if (p.quest || tags(p).includes('boots') || ALT_CRIT_AMP.includes(p.n) || (ALT_PEN_PCT.includes(p.n) && tags(p).includes('crit'))) continue;
            if (!hold617(i, n)) continue;
            if (picked.some((q, j) => j !== i && ITEM_GROUPS.some((g) => g.includes(n) && g.includes(q.n)))) continue;   // review 1: no crit item that cannot be owned with what stays
            if (gr && picked.some((q, j) => j !== i && ALT_ITEM_DEEP[q.n]?.g === gr)) continue;
            if (ALT_ITEMS[n].includes('spellblade') && picked.some((q, j) => j !== i && tags(q).includes('spellblade'))) continue;
            const t2 = tot + ((ALT_CRITPCT[n] ?? 0) - (ALT_CRITPCT[p.n] ?? 0)) * cx;
            if (t2 > 100 || (t2 < 95 && !(critOwn661 && t2 > tot))) continue;   // T661: in his own crit build a swap that raises crit may land under 95, the next swap completes it
            const cost = p.s - a.s + (100 - t2) * 0.1;
            const tier = free(p) ? 0 : 1;   // T592: a place no card asks for gives way first
            if (!best || tier < best.tier || (tier === best.tier && cost < best.cost - 1e-9)) best = { i, a, cost, tier };
          }
        }
        if (best) picked[best.i] = { ...best.a, used: true };
      }
    } };
  fill617();
  if (critOwn661) for (let k = 0; k < 2 && tot617() < 95; k++) fill617(true);   // T661: up to two more swaps
  const filled617 = tot617(), wasCr617 = crB();
  // T617: the mana step and the card-trigger step take the weakest place that is held by none of the rules above and is not, in a crit build, the multiplier or the crit penetration item
  const guard617 = (j: number) => crB() && (ALT_CRIT_AMP.includes(picked[j].n) || (ALT_PEN_PCT.includes(picked[j].n) && tags(picked[j]).includes('crit')));
  const weak617 = () => { const f = (ok: (j: number) => boolean) => picked.reduce((w, p, j) => !p.quest && !tags(p).includes('boots') && ok(j) && (w < 0 || p.s < picked[w].s - 1e-9) ? j : w, -1), i = f((j) => hold617(j) && !guard617(j)); return i >= 0 ? i : f(() => true); };
  // T618 D: the two floor steps below take the weakest place the holds allow (not the multiplier or the crit penetration item of a crit build, not an only-trigger item, not a mana kit's only mana item)
  const place618 = (f: (j: number) => boolean) => { const g = (ok: (j: number) => boolean) => picked.reduce((w, p, j) => !p.quest && !tags(p).includes('boots') && f(j) && ok(j) && (w < 0 || p.s < picked[w].s - 1e-9) ? j : w, -1), i = g((j) => hold617(j) && !guard617(j)); return i >= 0 ? i : g(() => true); };
  // a champion who does not open as a tank or support keeps at least two damage items
  {
    const k = ap ? 'ap' : 'ad';
    if (!['tank', 'support'].includes(ch.roles[0]) && !(tankTurn > 0) && !ench) while (picked.filter((p) => tags(p).includes(k)).length < 2) {
      const i0 = place618((j) => !tags(picked[j]).includes(k));   // T618 D
      const c = Object.keys(ALT_ITEMS).filter((n) => cap615(n, i0) && ALT_ITEMS[n].includes(k) && !ALT_ITEMS[n].includes(ap ? 'ad' : 'ap') && !ALT_ITEMS[n].includes('boots') && !tearSet.has(n) && !picked.some((p) => p.n === n) && !(ALT_ITEM_DEEP[n]?.g && groups.has(ALT_ITEM_DEEP[n]!.g!))).map(score).filter((x) => x.s > 0).sort(BY_SCORE)[0];
      const i = i0;
      if (!c || i < 0) break;
      picked[i] = { ...c, used: true };
    }
  }
  // sweep 12-21: a tank with no damage card keeps two defence items
  if (ch.roles[0] === 'tank' && !dmgN) {
    const df = (n: string) => ['armor', 'mr', 'hp'].some((x) => ALT_ITEMS[n].includes(x)) && !ALT_ITEMS[n].includes('boots');
    while (picked.filter((p) => df(p.n)).length < 2) {
      const i0 = place618((j) => !df(picked[j].n));   // T618 D
      const c = Object.keys(ALT_ITEMS).filter((n) => cap615(n, i0) && df(n) && !tearSet.has(n) && !picked.some((p) => p.n === n) && !(ALT_ITEM_DEEP[n]?.g && groups.has(ALT_ITEM_DEEP[n]!.g!))).map(score).filter((x) => x.s > 0).sort(BY_SCORE)[0];
      const i = i0;
      if (!c || i < 0) break;
      picked[i] = { ...c, used: true };
    }
  }
  // a kit whose damage grows with mana keeps one mana item, whatever the cards weigh (owner 12-20 games, Ryze lost Archangel's Staff)
  if (ch.sc.includes('mana') && !picked.some((p) => tags(p).includes('mana'))) {   // only his damage side, never a second item of a one-of group (sweep 12-21)
    const i = weak617();
    const gr = (n: string) => { const g = ALT_ITEM_DEEP[n]?.g; return g ?? null; };
    const it = Object.keys(ALT_ITEMS).filter((n) => cap615(n, i) && ALT_ITEMS[n].includes('mana') && !ALT_ITEMS[n].includes('boots') && !ALT_ITEMS[n].includes(ap ? 'ad' : 'ap') && !picked.some((p) => p.n === n) && !(gr(n) && picked.some((p, j) => j !== i && gr(p.n) === gr(n)))).map(score).sort(BY_SCORE)[0];
    if (it && i >= 0) picked[i] = { ...it, used: true };
  }
  // a card whose trigger only an item can give gets that item: the best one takes the weakest free slot (review 7, Ice Cold with no slow in the build)
  // also a trigger with choices (heal or shield an ally): one item that gives any of them (review 8, Enchanting Butterflies)
  for (const c of H) for (const alt of c.h) {
    const xs = alt.filter((x) => x !== 'pen' && ITEM_CAN.has(x));
    if (!xs.length || alt.some((x) => has.has(x) || H.some((h) => h.d.includes(x)) || picked.some((p) => gives(p.n, x)))) continue;
    const i0 = weak617();
    const it = Object.keys(ALT_ITEMS).filter((n) => cap615(n, i0) && xs.some((x) => gives(n, x)) && !(ALT_ITEMS[n].includes(ap ? 'ad' : 'ap') && !ALT_ITEMS[n].includes(ap ? 'ap' : 'ad')) && !ALT_ITEMS[n].includes('boots') && !tearSet.has(n) && !picked.some((p) => p.n === n) && !(ALT_ITEM_DEEP[n]?.g && groups.has(ALT_ITEM_DEEP[n]!.g!))).map(score).sort(BY_SCORE)[0];
    const i = weak617();
    if (!it || i < 0) continue;
    picked[i] = { ...it, used: true, card: true, repair: true };
  }
  if (wasCr617 && tot617() < filled617) fill617(true);   // T617: the mana or trigger step took a crit item's place (review 1: even the last one): the fill step runs once more
  // review 10: two items of one shop group cannot be owned together (T617: a card's trigger item stays); the weaker one no card asked for is swapped for the best item that clashes with none
  { const clash = (a: string, b: string) => ITEM_GROUPS.some((g) => g.includes(a) && g.includes(b));
    for (let it = 0; it < 12; it++) {
      let hit = -1;
      for (let i = 0; i < picked.length && hit < 0; i++) for (let j = i + 1; j < picked.length; j++) { const a = picked[i], b = picked[j]; if (!clash(a.n, b.n) || (a.quest && b.quest)) continue; { const pr = (x: number) => !!picked[x].repair || trig617(x);   /* T618 A */ hit = a.quest ? j : b.quest ? i : pr(i) !== pr(j) ? (pr(i) ? j : i) : a.s < b.s - 1e-9 ? i : j; } break; }
      if (hit < 0) break;
      const all618 = Object.keys(ALT_ITEMS).filter((n) => !ALT_ITEMS[n].includes('boots') && !ALT_TEAR.includes(n) && !ALT_ITEMS[n].includes(ap ? 'ad' : 'ap') && !(ALT_CRITPCT[n] ?? 0) && !picked.some((p, k) => k !== hit && (p.n === n || clash(p.n, n) || (!!ALT_ITEM_DEEP[n]?.g && ALT_ITEM_DEEP[p.n]?.g === ALT_ITEM_DEEP[n]?.g)))).map(score).sort(BY_SCORE);
      const rep = all618.find((a) => keep618(hit, a.n)) ?? all618[0];   // T618 B: one of the last two damage items, a tank's defence item, a mana kit's mana item or an only-trigger item is replaced by one of its kind
      if (!rep) break;
      picked[hit] = { ...rep, used: true };
    } }
  const rank = (p: Pick) => (p.merge ? -1 : p.quest ? 0 : tags(p).includes('stacking') && p.card ? 1 : has.has('mana') && ap && tags(p).includes('mana') ? 2 : 3);
  const order = [...picked].sort((a, b) => rank(a) - rank(b) || BY_SCORE(a, b));
  { const later = (n: string) => [...ALT_AMP, ...ALT_CRIT_AMP].includes(n) || (ALT_PEN_PCT.includes(n) && !ALT_SHRED.includes(n)); if (order.length > 1 && later(order[0].n) && !order[0].quest) { const j = order.findIndex((p) => !later(p.n) && !p.quest && !(ALT_ITEMS[p.n] ?? '').includes('boots')); if (j > 0) { const [x] = order.splice(j, 1); order.unshift(x); } } }   // a multiplier or a penetration item needs a damage item before it
  const bi = order.findIndex((p) => tags(p).includes('boots'));
  const after = Math.max(1, order.filter((p) => p.merge).length + (order.some((p) => !p.merge && tags(p).includes('stacking') && p.card) ? 1 : 0));
  if (bi >= 0 && bi !== after) { const [b] = order.splice(bi, 1); order.splice(Math.min(after, order.length), 0, b); }
  // T791: what a counter item gives; the two the core table leaves out are known here only
  const tags791 = (n: string): string[] => ALT_ITEMS[n] ?? COUNTER_TAGS[n] ?? [];
  // an item a held card needs stays, unless the rest of the build or the incoming item gives the same
  const trig791 = (p: Pick, n: string) => (H.length > 0 && !!p.repair) || (p.asks ?? []).some((g) => !tags791(n).includes(g) && !order.some((q) => q !== p && tags791(q.n).includes(g))) || (picked.includes(p) && trig617(picked.indexOf(p), ALT_ITEMS[n] ? n : undefined));
  // a tank build: three or more items that give defence and no damage stat
  const defence = order.filter((p) => !tags(p).includes('boots') && !tags(p).includes('ap') && !tags(p).includes('ad') && ['hp', 'armor', 'mr'].some((k) => tags(p).includes(k))).length;
  const counters: AltCounter[] = [];
  if (teams && !ench) {
    const kind = defence >= 3 ? 'tank' as const : ap ? 'ap' as const : crB() ? 'crit' as const : ch.atk >= 3 && ((D.as || 0) > 0 || (D.onhit || 0) > 0) ? 'hits' as const : 'ad' as const;
    const needs = foeNeeds(teams), answers = needs.flatMap((k) => COUNTERS[k][kind] ?? []), critOf791 = (n: string) => (ALT_CRITPCT[n] ?? 0) * cx;
    const shut = (a: string, b: string) => ITEM_GROUPS.some((g) => g.includes(a) && g.includes(b)) || (!!ALT_ITEM_DEEP[a]?.g && ALT_ITEM_DEEP[a]?.g === ALT_ITEM_DEEP[b]?.g);
    // no crit past 100, and a crit build keeps what it has
    const critFits = (was: number, now: number) => (now <= 100 || now <= was) && !(kind === 'crit' && now < Math.min(100, was));
    // the healing cut works through the damage its holder deals: magic damage for Morellonomicon, attacks on him for Thornmail
    const listOf = (k: FoeNeed): string[] => (k === 'heal' && kind === 'ap' && !ch.magic ? COUNTERS.heal.ad : k === 'heal' && kind === 'tank' && (teams.physical ?? 0) < 2 ? [] : COUNTERS[k][kind]) ?? [];
    for (const need of needs) {
      if (counters.filter((c) => !c.had).length >= ALT_COUNTER.most) break;
      const list = listOf(need);
      const here = order.find((p) => list.includes(p.n) || (need === 'heal' && ALT_GRIEV.includes(p.n)));
      if (!list.length || (here && !counters.some((c) => c.item === here.n))) { if (here) counters.push({ item: here.n, need, had: true }); continue; }   // the build has it already
      const legend = order.filter((p) => !tags791(p.n).includes('boots')), late = new Set(legend.slice(ALT_COUNTER.core)), total = cardCrit + order.reduce((s, p) => s + critOf791(p.n), 0);
      const fits = (p: Pick, n: string, own: boolean) => !p.quest && !p.merge && !counters.some((c) => c.item === p.n && !(own && (COUNTERS[c.need][kind] ?? []).includes(n))) && (own || (late.has(p) && !answers.includes(p.n) && !ALT_AMP.includes(p.n) && !ALT_CRIT_AMP.includes(p.n) && !((needs.includes('tanks') || kind === 'crit') && ALT_PEN_PCT.includes(p.n))))
        && !trig791(p, n) && critFits(total, total - critOf791(p.n) + critOf791(n)) && !order.some((q) => q !== p && shut(q.n, n));
      let done = false;
      for (const n of list) {
        const own = order.find((p) => shut(p.n, n));   // an item of its own shop group gives its place, wherever it stands
        const p = own ? (fits(own, n, true) ? own : undefined) : [...legend].reverse().find((q) => fits(q, n, false));
        if (!p) continue;
        for (const c of counters) if (c.item === p.n) { c.item = n; c.had = true; }
        order[order.indexOf(p)] = { n, s: p.s, used: true, card: false }; counters.push({ item: n, need, ...(own ? { group: true } : {}) }); done = true; break;
      }
      if (done) continue;
    }
  }
  return { side: ap ? 'AP' : 'AD', items: order.map((p) => p.n), ...(teams ? { counters } : {}), tank: defence >= 3, noDefence: !order.some((p) => ['hp', 'armor', 'mr'].some((k) => tags791(p.n).includes(k))), freed,
    ...(ask ? { worth: ask.filter((n) => ALT_ITEMS[n]).map((n) => ({ item: n, s: scoreOf(n, true).s })), last: Math.min(...order.filter((p) => !p.quest && !p.repair && p.s > 0 && !tags791(p.n).includes('boots')).map((p) => p.s)) } : {}) };
}

/** The two teams as the app counts them from the kits: of the five enemies, how many are frontline tanks, rely on crowd control, deal magic damage or heal; the same for his four teammates. */
export interface AltTeams { tanks: number; cc: number; magic?: number; healers?: number; heal?: number; shield?: number; dive?: number; physical?: number; allies?: { tanks: number; cc: number; magic?: number; healers?: number } }
export const ALT_TEAM_STEP = 6;
/** Owner 2026-12-19 «من جميع الاتجاهات ،الشخصية،التعزيزات،الايتمات،الفريق العدو ،الفريق الصديق»: what the two teams change for a card, read from its tags.
 *  Each row is one reason and its points; none comes from games. */
export function altTeam(id: number, teams: AltTeams | undefined): { n: number; t: string }[] {
  const c = cardOf(id);
  if (!c || !teams) return [];
  const out: { n: number; t: string }[] = [], S = ALT_TEAM_STEP, needs = [...c.h, ...c.s].flat(), a = teams.allies;
  const armorOnly = c.g.includes('armor') && !c.g.includes('mr'), mrOnly = c.g.includes('mr') && !c.g.includes('armor');
  // the enemy: tanks last long, so a burn or penetration pays; crowd control breaks a channel and makes tenacity worth more; defence follows their damage type
  if (teams.tanks >= 2 && (c.d.includes('dot') || c.g.includes('pen'))) out.push({ n: S, t: 'العدو فيه تانكات: الحرق والاختراق ينفعان' });
  if (teams.cc >= 2 && c.g.includes('tenacity')) out.push({ n: 1.5 * S, t: 'العدو كثير التحكم: الثبات ينفع' });
  if (teams.cc >= 2 && c.h.flat().includes('channel')) out.push({ n: -S, t: 'العدو كثير التحكم: يقطع قدرتك المستمرة' });
  if (teams.magic !== undefined && teams.magic >= 3) { if (c.g.includes('mr')) out.push({ n: S, t: 'ضرر العدو سحري: مقاومة السحر تنفع' }); else if (armorOnly) out.push({ n: -S, t: 'ضرر العدو سحري: الارمر لا ينفع' }); }
  if (teams.magic !== undefined && teams.magic <= 1) { if (c.g.includes('armor')) out.push({ n: S, t: 'ضرر العدو مادي: الارمر ينفع' }); else if (mrOnly) out.push({ n: -S, t: 'ضرر العدو مادي: مقاومة السحر لا تنفع' }); }
  // his team: with no frontline a tank card is worth more; a frontline ally gives heals and shields someone to keep alive; allied crowd control secures takedowns
  if (a && a.tanks === 0 && c.r.includes('tank')) out.push({ n: S, t: 'فريقك بلا تانك' });
  if (a && a.tanks >= 1 && (c.d.includes('heal_ally') || c.d.includes('shield_ally'))) out.push({ n: S, t: 'في فريقك تانك تحميه' });
  if (a && a.cc >= 2 && needs.includes('takedown')) out.push({ n: S, t: 'تحكم فريقك يسهّل الإطاحات' });
  return out;
}
