// T431 stage 1 (owner 12-09 «ليش ماتطبقها على الشجرة»): the kept pairs of the three sources (part-a kept lists) whose one card is
// already in a published build: the other card is added to every published build of that champion that holds the partner card and
// lacks it. Builds stay otherwise byte-equal in content (items, boots, core, name, why untouched); a build gets "added": [names].
// New lines (neither card in any build) are not touched here (stage 2).
// A card whose addition makes the build break a T423 rule (rules.mjs: an Upgrade card without its item, etc.) is not added.
// Usage: node add-missing.mjs <published buildsDir> <T431 dir> <out buildsDir> <appRoot with dist>
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { loadRules } from '../T423-paper-fixes/rules.mjs';
const [inDir, tDir, outDir, appRoot] = process.argv.slice(2); const R = await loadRules(appRoot); let ruleSkips = 0;
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const canon = new Map(), byName = new Map(), nameOf = new Map();
for (const a of aug) { const ids = a.ids ?? [a.id], n = a.enName || a.name; for (const id of ids) canon.set(id, ids[0]); if (!nameOf.has(ids[0])) nameOf.set(ids[0], n);
  byName.set(n, [...new Set([...(byName.get(n) ?? []), ids[0]])]); }
const SKIP = new Set(JSON.parse(readFileSync(`${tDir}/codex-skips.json`, 'utf8')).map((x) => `${x.champion}|${x.build}|${x.card}`));
const pairs = new Map();
// T439 copy of T431 add-missing.mjs; only the pair list changed: the pairs above 0 on both FRESH parts (pairs-strong-both-parts.json).
for (const x of JSON.parse(readFileSync(`${tDir}/pairs-strong-both-parts.json`, 'utf8'))) { const [c0, ids0] = x.key.split('|');
  const ids = ids0.split(',').map(Number).map((i) => canon.get(i) ?? i).sort((a, b) => a - b); const k = `${c0}|${ids}`;
  const e = pairs.get(k) ?? pairs.set(k, { c: Number(c0), ids, src: [] }).get(k); e.src.push(x.src); }
mkdirSync(outDir, { recursive: true });
const files = readdirSync(inDir).filter((f) => /^\d+\.json$/.test(f)); const byChamp = new Map();
for (const f of files) { const txt = readFileSync(`${inDir}/${f}`, 'utf8'); byChamp.set(JSON.parse(txt).id, { f, txt, o: JSON.parse(txt), changed: false }); }
let added = 0, newLines = 0, maxCards = 0; const log = [];
for (const p of pairs.values()) { const ch = byChamp.get(p.c); if (!ch) continue;
  const sets = ch.o.builds.map((b) => new Set(b.cards.flatMap((n) => byName.get(n) ?? [])));
  if (!sets.some((s) => p.ids.some((i) => s.has(i)))) { newLines++; continue; }
  ch.o.builds.forEach((b, bi) => { const s = sets[bi]; const has = p.ids.filter((i) => s.has(i)); if (has.length !== 1) return;
    const miss = p.ids.find((i) => !s.has(i)), name = nameOf.get(miss); if (!name) return;
    // T439 Codex review 2: additions that break game logic (ultimate locked, Runaan's blocks Draw Your Sword, quest card without its items)
    if (SKIP.has(`${ch.o.champion}|${b.name}|${name}`)) { ruleSkips++; log.push(`${ch.o.champion} | ${b.name} | SKIP ${name}: Codex logic check`); return; }
    const before = R.breaks(b).length; b.cards.push(name); if (R.breaks(b).length > before) { b.cards.pop(); ruleSkips++; log.push(`${ch.o.champion} | ${b.name} | SKIP ${name}: breaks a rule`); return; } s.add(miss); (b.added ??= []).push(name); ch.changed = true; added++; log.push(`${ch.o.champion} | ${b.name} | + ${name} (with ${nameOf.get(has[0])}; ${p.src.join('+')})`); }); }
for (const ch of byChamp.values()) { for (const b of ch.o.builds) maxCards = Math.max(maxCards, b.cards.length);
  // unchanged champions are copied byte-equal; changed ones in the same one-build-per-line layout
  const out = ch.changed ? `{ "id": ${ch.o.id}, "champion": ${JSON.stringify(ch.o.champion)}, "builds": [\n${ch.o.builds.map((b) => '  ' + JSON.stringify(b)).join(',\n')} ] }\n` : ch.txt;
  writeFileSync(`${outDir}/${ch.f}`, out); }
writeFileSync(`${outDir}/../added-cards-t439.txt`, log.join('\n') + '\n');
console.log(JSON.stringify({ pairs: pairs.size, added, ruleSkips, newLinesLeft: newLines, champions: [...byChamp.values()].filter((c) => c.changed).length, maxCards, changedIds: [...byChamp.values()].filter((c) => c.changed).map((c) => c.o.id).join(',') }));
