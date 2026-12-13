// union3: every collected game file, streamed (low memory), counted once by shareId, slimmed like union2.
// Writes <out>/all3.json (JSON array) and <out>/all3-src.json ({file: count}); each game gets s = source file index.
import { openSync, readSync, closeSync, writeSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [repo, out, ...files] = process.argv.slice(2);
const { shareId } = await import(pathToFileURL(repo + '/dist/lcu/gameShape.js'));
const slim = (g, s) => ({ id: g.id, version: g.version, s, players: g.players.map((p) => ({ champion: p.champion, win: p.win, augments: p.augments, items: p.items })) });
function* games(path) {
  const fd = openSync(path, 'r'); const buf = Buffer.alloc(8 << 20); let depth = 0, inStr = false, esc = false, cur = [], started = false;
  for (;;) { const n = readSync(fd, buf, 0, buf.length, null); if (!n) break; let from = -1;
    for (let i = 0; i < n; i++) { const c = buf[i];
      if (inStr) { if (esc) esc = false; else if (c === 92) esc = true; else if (c === 34) inStr = false; continue; }
      if (c === 34) { inStr = true; continue; }
      if (c === 123 || c === 91) { if (!started) { started = true; continue; } if (depth === 0 && c === 123) from = i; depth++; }
      else if (c === 125 || c === 93) { if (depth === 0) continue; depth--; if (depth === 0) { cur.push(buf.subarray(from === -1 ? 0 : from, i + 1)); yield JSON.parse(Buffer.concat(cur).toString('utf8')); cur = []; from = -1; } } }
    if (depth > 0) { cur.push(Buffer.from(buf.subarray(from === -1 ? 0 : from, n))); from = -1; } }
  closeSync(fd);
}
const seen = new Set(); const fo = openSync(out + '/all3.json', 'w'); writeSync(fo, '['); let total = 0; const per = {}, ver = {};
files.forEach((f, s) => { let add = 0, dup = 0;
  for (const g of games(f)) { if (!g?.players?.length) continue; const k = shareId(g); if (seen.has(k)) { dup++; continue; } seen.add(k);
    writeSync(fo, (total ? ',' : '') + JSON.stringify(slim(g, s))); total++; add++; const v = String(g.version).split('.').slice(0, 2).join('.'); ver[v] = (ver[v] ?? 0) + 1; }
  per[f.split(/[\\/]/).pop()] = { s, add, dup }; console.log(f.split(/[\\/]/).pop(), 'new', add, 'dup', dup); });
writeSync(fo, ']'); closeSync(fo);
writeSync(openSync(out + '/all3-src.json', 'w'), JSON.stringify({ total, per, ver }, null, 1));
console.log(JSON.stringify({ total, ver }));
