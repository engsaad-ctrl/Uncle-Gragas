// T431 stage 2, found on part a (run 3): 4,506 part-a players were shown a new line while holding none of its cards, item match -9.8
// points each. Cause: LINE_STRENGTH gives each line a base strength (l) from the players whose items match it; a new line's few matched
// players can make it the "strongest line" for everyone. Rule: a new line is reached only through its own cards. Its base is set to
// the lowest base of the champion's old lines, and card terms on it are kept only for cards the tree writes into it (tree.a[card][2]).
// Old lines and their terms are unchanged.
// NEW_BASE=floor (run 6, part a): dropping the non-member terms also dropped their negative terms, so a new line won by having none\n// (Tahm Kench old lines -4.85 / -0.71, new -0.70). With floor the new line's base is -50: never the strongest line; it is shown on the\n// tree page and counts in card advice (fitOffer) only.\n// Usage: node strength-newlines.mjs <base appRoot (old lines, dist)> <new appRoot (dist)> <lineStrengthData.ts in/out>
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [baseR, newR, sP] = process.argv.slice(2);
const OT = (await import(pathToFileURL(baseR + '/dist/ai/augmentTreesData.js'))).AUGMENT_TREES;
const NM = await import(pathToFileURL(newR + '/dist/ai/augmentTreesData.js')); const NT = NM.AUGMENT_TREES, TWIN = NM.DIRECTION_TWIN ?? {};
const src = readFileSync(sP, 'utf8'); const re = /(export const LINE_STRENGTH: Record<string, LineStrength> = JSON\.parse\()("(?:[^"\\]|\\.)*")(\);)/;
const m = src.match(re); if (!m) throw new Error('LINE_STRENGTH not found'); const S = JSON.parse(JSON.parse(m[2]));
let lines = 0, dropped = 0, kept = 0;
for (const [ch, t] of Object.entries(NT)) { const o = OT[ch], s = S[ch]; if (!o || !s) continue; const oldNames = new Set(o.lines.map((l) => l[0]));
  const isNew = t.lines.map((l) => !oldNames.has(l[0])); if (!isNew.some(Boolean)) continue;
  const oldBase = s.l.filter((_, i) => !isNew[i]); const low = oldBase.length ? Math.min(...oldBase) : 0;
  const member = (card, i) => { const ids = [card, ...Object.entries(TWIN).filter(([, v]) => String(v) === card).map(([k]) => k)];
    return ids.some((id) => (t.a[String(id)]?.[2] ?? []).includes(i)); };
  isNew.forEach((nw, i) => { if (!nw) return; lines++; s.l[i] = process.env.NEW_BASE === 'floor' ? -50 : low; });
  for (const [card, terms] of Object.entries(s.c)) { const k = terms.filter(([li]) => !isNew[li] || member(card, li)); dropped += terms.length - k.length;
    kept += terms.filter(([li]) => isNew[li]).length - (terms.length - k.length); if (k.length) s.c[card] = k; else delete s.c[card]; } }
writeFileSync(sP, src.replace(re, (_, a, _s, c) => a + JSON.stringify(JSON.stringify(S)) + c));
console.log(JSON.stringify({ newLines: lines, droppedTerms: dropped, keptMemberTerms: kept }));
