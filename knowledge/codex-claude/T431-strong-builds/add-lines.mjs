// T431 stage 2 (owner 12-09 «واضف هده البلدات الجديدة»): new lines = kept pairs (sources 1-4) with neither card in any published build
// of the champion. At most one new line per champion: the pair with the highest part-a residual among those with a made build
// (builds*.json, make-builds.mjs: holders' items, boots, support cards; builds with rule breaks were not written).
// MODE=list writes new-lines.json (for naming); MODE=apply adds each named line as the champion's last build (name and why from
// names.json: { "<champion id>": ["name", "why"] }); a line without a name is not added. Run add-missing.mjs after this on the output.
// CORE_ONLY=1 (tried on part a after run 2: new lines' 4 support cards pulled players with generic cards to them): a new line holds
// only its two core cards.
// Usage: MODE=list|apply node add-lines.mjs <published buildsDir> <T431 dir> <out buildsDir>
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
const [inDir, tDir, outDir] = process.argv.slice(2); const MODE = process.env.MODE;
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const canon = new Map(), byName = new Map();
for (const a of aug) { const ids = a.ids ?? [a.id], n = a.enName || a.name; for (const id of ids) canon.set(id, ids[0]); byName.set(n, [...new Set([...(byName.get(n) ?? []), ids[0]])]); }
const key = (c, cards) => `${c}|${cards.map((i) => canon.get(i) ?? i).sort((a, b) => a - b)}`;
const partA = new Map(); for (const f of ['report-a.json', 'report-strong-a.json', 'report-creator-a.json', 'report-tanksup-a.json']) {
  for (const p of JSON.parse(readFileSync(`${tDir}/${f}`, 'utf8')).per) { const [c, ids] = p.key.split('|'); const k = key(+c, ids.split(',').map(Number)); partA.set(k, Math.max(partA.get(k) ?? -1e9, p.win)); } }
const made = []; for (const [f, src] of [['builds.json', 'win'], ['builds-strong.json', 'strong'], ['builds-creator.json', 'creator'], ['builds-heal.json', 'heal']])
  for (const b of JSON.parse(readFileSync(`${tDir}/${f}`, 'utf8'))) { const [c, ids] = b.key.split('|'); made.push({ ...b, src, k: key(+c, ids.split(',').map(Number)) }); }
const pub = new Map(); for (const f of readdirSync(inDir).filter((f) => /^\d+\.json$/.test(f))) { const o = JSON.parse(readFileSync(`${inDir}/${f}`, 'utf8'));
  pub.set(o.id, { f, o, sets: o.builds.map((b) => new Set(b.cards.flatMap((n) => byName.get(n) ?? []))) }); }
const best = new Map();
for (const b of made) { const P = pub.get(b.id); if (!P || b.breaks?.length) continue; const ids = b.k.split('|')[1].split(',').map(Number);
  if (P.sets.some((s) => ids.some((i) => s.has(i)))) continue; const w = partA.get(b.k) ?? -1e9; if (w <= 0) continue;
  const cur = best.get(b.id); if (!cur || w > cur.w) best.set(b.id, { ...b, w }); }
// the owner's accepted pairs (owner-judgements.md, «مقبول») win over the part-a ranking for their champion
const acc = readFileSync(`${tDir}/owner-judgements.md`, 'utf8').split('\n').filter((l) => /مقبول/.test(l)).map((l) => l.split('|').map((s) => s.trim()))
  .map((c) => ({ champ: c[2], cards: c[3].split(' + ').map((s) => s.trim()) }));
for (const a of acc) { const b = made.find((m) => m.champion === a.champ && a.cards.every((n) => m.core.includes(n)) && !m.breaks?.length); if (!b) continue;
  const P = pub.get(b.id), ids = b.k.split('|')[1].split(',').map(Number); if (!P || P.sets.some((s) => ids.some((i) => s.has(i)))) continue;
  best.set(b.id, { ...b, w: partA.get(b.k) ?? 0, owner: true }); }
const list = [...best.values()].sort((a, b) => b.w - a.w);
if (MODE === 'list') { writeFileSync(`${tDir}/new-lines.json`, JSON.stringify(list.map((b) => ({ id: b.id, champion: b.champion, core: b.core, link: b.link, kind: b.kind,
  cards: b.cards, boots: b.boots, items: b.items, partA: +b.w.toFixed(2), holders: b.holders, src: b.src })), null, 1)); console.log(`new lines: ${list.length}`); }
else if (MODE === 'apply') { const names = JSON.parse(readFileSync(`${tDir}/names.json`, 'utf8')); mkdirSync(outDir, { recursive: true }); let n = 0;
  for (const [id, P] of pub) { const b = best.get(id), nm = names[String(id)];
    if (!b || !nm) { writeFileSync(`${outDir}/${P.f}`, readFileSync(`${inDir}/${P.f}`, 'utf8')); continue; }
    P.o.builds.push({ name: nm[0], kind: b.kind, core: b.core, cards: process.env.CORE_ONLY === '1' ? b.core : b.cards, boots: b.boots, items: b.items, why: nm[1],
      evidence: `T431 ${b.src}: part a ${b.w.toFixed(1)}; holders ${b.holders}`, t431: 'new line' }); n++;
    writeFileSync(`${outDir}/${P.f}`, `{ "id": ${P.o.id}, "champion": ${JSON.stringify(P.o.champion)}, "builds": [\n${P.o.builds.map((x) => '  ' + JSON.stringify(x)).join(',\n')} ] }\n`); }
  console.log(`new lines added: ${n}`); }
else throw new Error('MODE=list|apply');
