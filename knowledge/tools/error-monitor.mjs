// Error monitor (owner 2026-12-05 «ابني اداه ترصد الاخطاء للبرنامج كامل»): reads the error reports the apps sent to the sharing server
// and writes one Arabic page: every kind of error, how many times, on how many machines, which app versions, first and last seen.
// The key is read from the UG_ADMIN_KEY variable or from %APPDATA%\LOL_helper\admin-key.txt and is never printed.
// Usage: node knowledge/tools/error-monitor.mjs [out.html] [days, default 7]
import { readFileSync, writeFileSync } from 'node:fs';
const URL_BASE = process.env.UG_REPORTS_URL ?? 'https://uncle-gragas-games.nodr-99.workers.dev'; // the variable: a local test server only
const out = process.argv[2] ?? 'error-monitor.html';
const days = Number(process.argv[3] ?? 7);
const key = process.env.UG_ADMIN_KEY ?? (() => { try { return readFileSync(`${process.env.APPDATA}/LOL_helper/admin-key.txt`, 'utf8').trim(); } catch { return ''; } })();
if (!key) { console.error('no key: set UG_ADMIN_KEY or write admin-key.txt'); process.exit(2); }
const since = new Date(Date.now() - days * 86_400_000).toISOString();
const reports = [];
for (let after = 0; ;) {
  const res = await fetch(`${URL_BASE}/reports?after=${after}`, { headers: { authorization: `Bearer ${key}` } });
  if (!res.ok) { console.error(`server answered ${res.status}`); process.exit(1); }
  const body = await res.json();
  reports.push(...body.reports);
  if (!body.reports.length || body.last === after) break;
  after = body.last;
}
const kind = (msg) => msg.replace(/\s+at\s.*$/, '').replace(/\d+/g, '#').slice(0, 300);
const groups = new Map();
for (const r of reports) for (const e of r.events) {
  if (e.last < since) continue;
  const k = `${e.where}|${kind(e.msg)}`;
  const g = groups.get(k) ?? groups.set(k, { where: e.where, msg: e.msg, count: 0, installs: new Set(), versions: new Set(), first: e.first, last: e.last }).get(k);
  g.count += e.count; g.installs.add(r.install); g.versions.add(r.app);
  if (e.first < g.first) g.first = e.first; if (e.last > g.last) g.last = e.last;
}
const list = [...groups.values()].sort((a, b) => b.installs.size - a.installs.size || b.count - a.count);
const machines = new Set(reports.map((r) => r.install)).size;
const PLACE = { main: 'البرنامج', page: 'الصفحة', ipc: 'طلب من الصفحة', client: 'عميل اللعبة', cards: 'قراءة البطاقات', game: 'المباراة', identity: 'معرفة البطل', collect: 'جمع المباريات', share: 'المشاركة', web: 'صفحة الجوال' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const t = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', hour12: false }).slice(0, 17);
const rows = list.map((g) => `<tr><td>${esc(PLACE[g.where] ?? g.where)}</td><td class="m" dir="ltr">${esc(g.msg.slice(0, 220))}</td><td>${g.count}</td><td>${g.installs.size}</td><td dir="ltr">${esc([...g.versions].sort().join(', '))}</td><td dir="ltr">${t(g.first)}</td><td dir="ltr">${t(g.last)}</td></tr>`).join('\n');
writeFileSync(out, `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مراقبة الأخطاء</title><style>
body{background:#14161c;color:#e6e8ee;font-family:"Segoe UI",Tahoma,sans-serif;margin:0;padding:24px}h1{font-size:20px;margin:0 0 6px}.sub{color:#9aa1b2;font-size:13px;margin:0 0 16px}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{border-bottom:1px solid #2a2e39;padding:6px 8px;text-align:right;vertical-align:top}th{color:#9aa1b2;font-weight:600}.m{font-family:Consolas,monospace;font-size:12px;color:#c9ccd6;text-align:left;max-width:520px}
</style></head><body><h1>مراقبة الأخطاء</h1><p class="sub">آخر ${days} أيام · ${reports.length} تقريراً من ${machines} جهازاً · ${list.length} نوع خطأ · الأوقات بتوقيت الرياض</p>
<table><tr><th>المكان</th><th>الخطأ</th><th>المرات</th><th>الأجهزة</th><th>النسخ</th><th>أول مرة</th><th>آخر مرة</th></tr>
${rows || '<tr><td colspan="7">لا أخطاء.</td></tr>'}</table></body></html>`);
console.log(`reports ${reports.length}, machines ${machines}, kinds ${list.length} -> ${out}`);
