// T431 source 2 (owner 2026-12-08 «شف الاشخاص اللي استاتهم قويه حتى لو خسروا»; declared in RESULTS.md "Source 2"): card pairs that
// players with strong numbers hold, win or lose, on EVEN ids. Strong = top 10% of the champion's rows by damage to champions per gold
// earned (more damage from the same money), games of 10+ minutes, 3+ finished items. Lift = share of strong rows holding the pair /
// share of the champion's other rows holding it. Candidate: 15+ strong holders, lift >= 1.5, then the same logic / kind / new rules as
// pairs.mjs find. At most 2 per champion (highest lift), sharing at most 1 card. Win is NOT used to find them.
// STAT (owner 12-09 «ادرس التانكات والداعم»), declared before running; default damage as above. The data has no heal/shield-on-teammates
// field, so supports are read by total heal and by CC time:
//   STAT=tank: champions with the cdragon role tank; (totalDamageTaken + damageSelfMitigated) / goldEarned.
//   STAT=cc:   roles tank or support; timeCCingOthers / goldEarned.
//   STAT=heal: role support and not tank; totalHeal / goldEarned.
// Usage: STAT=damage|tank|cc|heal node --max-old-space-size=12000 find-strong.mjs <appRoot dist> <published buildsDir> <out candidates.json> <games-with-stats.json>...
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [root, buildsDir, outP, ...files] = process.argv.slice(2);
const { CARD_KIND } = await import(pathToFileURL(root + '/dist/ai/augmentTreesData.js'));
const MECH = JSON.parse(readFileSync(new URL('../../tree-improve-2026-12-05/card-mechanics.json', import.meta.url), 'utf8'));
const raw = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/items.json`, 'utf8')).data.filter((i) => i.id < 10000);
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const fin = new Set(raw.filter((i) => i.priceTotal >= 2000 && !BOOTS.test(i.name) && i.id !== 4403).map((i) => i.id));
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const canon = new Map(), nameOf = new Map(), idsByName = new Map(), allIds = new Map();
for (const a of aug) { const ids = a.ids ?? [a.id], n = a.enName || a.name; for (const id of ids) canon.set(id, ids[0]); nameOf.set(ids[0], n);
  idsByName.set(n, [...new Set([...(idsByName.get(n) ?? []), ids[0]])]); allIds.set(ids[0], ids); }
const kindOfCard = (c) => { for (const id of allIds.get(c) ?? [c]) if (CARD_KIND[String(id)]) return CARD_KIND[String(id)]; return null; };
const LINK = new Set(['ult', 'crit_chance', 'on_hit', 'resists', 'heal', 'ability_haste', 'shield', 'abilities', 'dash', 'gold_items', 'size',
  'attack_speed', 'ap', 'basic_attacks', 'omnivamp', 'ad', 'health']);
const linkOf = (x, y) => { const a = MECH[nameOf.get(x)], b = MECH[nameOf.get(y)]; if (!a || !b) return null;
  const A = new Set([...a.gives, ...a.uses].filter((t) => LINK.has(t))), B = [...b.gives, ...b.uses].filter((t) => LINK.has(t));
  const same = B.find((t) => A.has(t)); if (same) return `both ${same}`;
  const f1 = a.gives.find((t) => LINK.has(t) && b.uses.includes(t)); if (f1) return `${nameOf.get(x)} gives ${f1}`;
  const f2 = b.gives.find((t) => LINK.has(t) && a.uses.includes(t)); if (f2) return `${nameOf.get(y)} gives ${f2}`; return null; };
const STAT = process.env.STAT || 'damage'; let champs = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/champion-summary.json`, 'utf8')); champs = champs.data ?? champs;
const roles = new Map(champs.filter((c) => c.id > 0 && c.id < 10000).map((c) => [c.id, c.roles ?? []]));
const okC = (c) => { const r = roles.get(c) ?? []; return STAT === 'damage' || (STAT === 'tank' && r.includes('tank')) || (STAT === 'cc' && (r.includes('tank') || r.includes('support'))) || (STAT === 'heal' && r.includes('support') && !r.includes('tank')); };
const val = (s) => STAT === 'tank' ? ((s.totalDamageTaken ?? 0) + (s.damageSelfMitigated ?? 0)) / s.goldEarned : STAT === 'cc' ? (s.timeCCingOthers ?? 0) / s.goldEarned : STAT === 'heal' ? (s.totalHeal ?? 0) / s.goldEarned : s.totalDamageDealtToChampions / s.goldEarned;
const BUILDS = new Map(); for (const f of readdirSync(buildsDir).filter((f) => /^\d+\.json$/.test(f))) { const o = JSON.parse(readFileSync(`${buildsDir}/${f}`, 'utf8'));
  BUILDS.set(o.id, o.builds.map((b) => new Set(b.cards.flatMap((n) => idsByName.get(n) ?? [])))); }
const rows = [], seen = new Set();
for (const f of files) { const data = JSON.parse(readFileSync(f, 'utf8')); const games = Array.isArray(data) ? data : data.games;
  for (const g of games) { if (g.id % 2 === 1 || seen.has(g.id) || !(g.duration >= 600)) continue; seen.add(g.id);
    for (const p of g.players) { if (!BUILDS.has(p.champion) || !p.stats?.goldEarned || !okC(p.champion)) continue;
      if ((p.items ?? []).filter((i) => fin.has(i % 10000)).length < 3) continue;
      rows.push({ c: p.champion, e: val(p.stats), cards: [...new Set((p.augments ?? []).map((x) => canon.get(x) ?? x))] }); } } }
const byC = new Map(); for (const r of rows) (byC.get(r.c) ?? byC.set(r.c, []).get(r.c)).push(r);
const out = [], steps = { pairs: 0, n: 0, lift: 0, logic: 0, kind: 0, isNew: 0 };
for (const [c, rs] of byC) { if (rs.length < 200) continue; const cut = [...rs.map((r) => r.e)].sort((a, b) => b - a)[Math.floor(rs.length * 0.1)];
  const S = new Map(), O = new Map(); let ns = 0, no = 0;
  for (const r of rs) { const strong = r.e > cut; strong ? ns++ : no++; const m = strong ? S : O; const cs = [...r.cards].sort((a, b) => a - b);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const k = `${cs[i]},${cs[j]}`; m.set(k, (m.get(k) ?? 0) + 1); } }
  const list = [];
  for (const [k, s] of S) { steps.pairs++; if (s < 15) continue; steps.n++; const lift = (s / ns) / (((O.get(k) ?? 0) + 1) / (no + 1)); if (lift < 1.5) continue; steps.lift++;
    const [x, y] = k.split(',').map(Number), link = linkOf(x, y); if (!link) continue; steps.logic++;
    const kx = kindOfCard(x), ky = kindOfCard(y); if ((kx === 'ap' && ky === 'ad') || (kx === 'ad' && ky === 'ap')) continue; steps.kind++;
    if (BUILDS.get(c).some((b) => b.has(x) && b.has(y))) continue; steps.isNew++;
    list.push({ c, cards: [x, y], names: [nameOf.get(x), nameOf.get(y)], strongN: s, lift: +lift.toFixed(2), link, source: STAT === 'damage' ? 'strong numbers' : `strong ${STAT}` }); }
  list.sort((a, b) => b.lift - a.lift); const pick = [];
  for (const x of list) { if (pick.length >= 2) break; if (pick.every((p) => p.cards.filter((id) => x.cards.includes(id)).length <= 1)) pick.push(x); }
  out.push(...pick); }
writeFileSync(outP, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ games: seen.size, rows: rows.length, steps, candidates: out.length, champions: new Set(out.map((x) => x.c)).size }));
