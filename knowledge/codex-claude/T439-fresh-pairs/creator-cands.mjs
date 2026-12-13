// T439 source 3: positive pair claims (type pair, sign +, known champion, 2+ resolved cards) from the given claims files ->
// every 2-card subset is one candidate, canonical ids; dropped when both cards sit in one published build of the champion, or when the
// pair was already a T431 source-3 candidate. Same rules as T431 source 3 (RESULTS.md there). Verdicts are not read.
// Usage: node creator-cands.mjs <published buildsDir> <out.json> <claims.jsonl>...
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const [buildsDir, out, ...claimFiles] = process.argv.slice(2);
const A = process.env.APPDATA + '/LOL_helper';
const aug = JSON.parse(readFileSync(A + '/augments.json', 'utf8')).data.augments;
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const canon = new Map(), nameOf = new Map(), byNorm = new Map(), idsByName = new Map();
for (const a of aug) { const ids = a.ids ?? [a.id], n = a.enName || a.name; for (const id of ids) canon.set(id, ids[0]); nameOf.set(ids[0], n);
  byNorm.set(norm(n), ids[0]); idsByName.set(n, [...new Set([...(idsByName.get(n) ?? []), ids[0]])]); }
const cs0 = JSON.parse(readFileSync(A + '/cdragon/default/champion-summary.json', 'utf8')); const champs = Array.isArray(cs0) ? cs0 : cs0.data;
const champId = new Map(champs.filter((c) => c.id > 0 && c.id < 10000).flatMap((c) => [[norm(c.name), c.id], [norm(c.alias), c.id]]));
const BUILDS = new Map(); for (const f of readdirSync(buildsDir).filter((f) => /^\d+\.json$/.test(f))) { const o = JSON.parse(readFileSync(`${buildsDir}/${f}`, 'utf8'));
  BUILDS.set(o.id, o.builds.map((b) => new Set(b.cards.flatMap((n) => idsByName.get(n) ?? [])))); }
const old = new Set(JSON.parse(readFileSync(new URL('../T431-strong-builds/candidates-creator.json', import.meta.url), 'utf8')).map((x) => `${x.c}|${[...x.cards].sort((a, b) => a - b).join(',')}`));
const seen = new Map(); const st = { claims: 0, pairPlus: 0, champ: 0, resolved: 0, subsets: 0, inBuild: 0, oldT431: 0, noTree: 0 }; const unresolved = new Set();
for (const f of claimFiles) for (const line of readFileSync(f, 'utf8').split('\n')) { if (!line.trim()) continue; st.claims++; const j = JSON.parse(line);
  if (j.type !== 'pair' || j.sign !== '+') continue; st.pairPlus++; const c = champId.get(norm(j.champ)); if (!c) continue; st.champ++;
  const ids = [...new Set((j.cards ?? []).map((n) => { const id = byNorm.get(norm(n)); if (!id) unresolved.add(n); return id; }).filter(Boolean))].sort((a, b) => a - b);
  if (ids.length < 2) continue; st.resolved++; if (!BUILDS.has(c)) { st.noTree++; (st.noTreeChamps ??= []).push(j.champ + ':' + c); continue; }
  for (let i = 0; i < ids.length; i++) for (let k = i + 1; k < ids.length; k++) { st.subsets++; const x = ids[i], y = ids[k], key = `${c}|${x},${y}`;
    if (BUILDS.get(c).some((b) => b.has(x) && b.has(y))) { st.inBuild++; continue; } if (old.has(key)) { st.oldT431++; continue; }
    if (!seen.has(key)) seen.set(key, { c, cards: [x, y], names: [nameOf.get(x), nameOf.get(y)], source: 'creator', creator: j.creator, src: j.src }); } }
writeFileSync(out, JSON.stringify([...seen.values()], null, 1));
console.log(JSON.stringify({ ...st, candidates: seen.size, unresolved: [...unresolved] }));
