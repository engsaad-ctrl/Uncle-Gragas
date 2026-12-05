// Error reports (owner 2026-12-05 «المفروض ان سجل الاخطاء يروح لسيرفر», «ابني اداه ترصد الاخطاء للبرنامج كامل», «اعتمد»): with the
// player's own yes (setting «إرسال الأخطاء», asked once, apart from game sharing), the lines errors.log gained since the last report go to the sharing server, grouped by kind, with the app
// version, the Windows version and a random id made once for this install (it tells two machines apart; it names no one).
// Codex review (T419 P1): a message leaves in a stricter form than the log keeps (reportText): no stack but its top file and line, no
// text the client answered, no file paths, query strings, quoted text, long numbers, addresses or e-mails; no client notes at all.
// The first report after sharing is turned on carries the last 24 hours only, not the whole log.
import { createHash, randomUUID } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { cleanLine } from './errorLog.js';

export const MAX_EVENTS = 200;
/** The report's size in bytes at most; the server refuses larger (worker.ts MAX_REPORT). */
export const MAX_BYTES = 150_000;
export const FIRST_HOURS = 24;
export interface ReportEvent { where: string; msg: string; count: number; first: string; last: string }
export interface ErrorReport { v: 2; id: string; install: string; app: string; os: string; events: ReportEvent[] }

const LINE = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z) \[([\w-]{1,20})\] (.*)$/;

/** What of a log message may leave the machine. */
export function reportText(msg: string): string {
  const frame = /\sat\s.*?([\w.-]+\.(?:js|ts|cjs|mjs)):(\d+)/.exec(msg);
  const s = msg
    .replace(/\s+at\s[\s\S]*$/, '') // the stack, after its top frame is kept below
    .replace(/(LCU \w+ \S+: HTTP \d+)[\s\S]*$/, '$1') // the text the client answered with
    .replace(/([\\/]Users[\\/])[^\\/]+/gi, '$1[user]') // a user folder, spaces and all (Codex re-review)
    .replace(/\?[^\s:]*/g, '?…') // query strings
    .replace(/file:\/\/\/?\S*/gi, (p) => p.split(/[\\/]/).pop() ?? '')
    .replace(/[A-Za-z]:[\\/][^\s:'"]*/g, (p) => p.split(/[\\/]/).pop() ?? '') // a file path: its file name only
    // the client's request paths: only lower-case API words and numbers stay; another segment (a name, a Riot id) goes
    .replace(/\/(?:lol|riot)[\w-]*(?:\/[^\s/?:]*)*/g, (p) => p.split('/').map((seg, i) => (i < 2 || /^[a-z0-9-]*$/.test(seg) ? seg : '[x]')).join('/'))
    .replace(/"[^"]*"|'[^']*'|«[^»]*»/g, '"…"') // quoted text: names, chat
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/g, '[ip]')
    .replace(/\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{1,4}\b/gi, '[ip]') // IPv6
    .replace(/\/[^\s/]*[0-9a-f-]{20,}[^\s/]*/gi, '/[id]') // account ids in request paths
    .replace(/[^\x00-\x7f]+(?:\s+[^\x00-\x7f]+)*/g, '…') // any text not in English letters (names, chat); the place and line still tell ours apart
    .replace(/\d{5,}/g, '#'); // game, summoner and port numbers
  return `${cleanLine(s)}${frame ? ` @${frame[1]}:${frame[2]}` : ''}`.slice(0, 300);
}
/** The kind of an error: the message as reported, every number as #, so a hundred refused polls are one event. */
export const errorKind = (msg: string) => reportText(msg).replace(/\d+/g, '#');

/** The log's lines after the mark (time `after`, of which `same` lines at exactly that time were already sent) and up to `until` when
 *  given (a range already offered once: a resend covers the same lines), grouped by place and kind, most frequent first; and the new mark. */
export function groupLines(lines: readonly string[], after: string, same = 0, until?: { at: string; same: number }): { events: ReportEvent[]; last: string; lastSame: number } {
  const byKey = new Map<string, ReportEvent>();
  let last = after, lastSame = same, seenAtAfter = 0, seenAtUntil = 0;
  for (const line of lines) {
    const m = LINE.exec(line.trim());
    if (!m || m[1] < after) continue;
    const [, at, where, rest] = m;
    if (until && (at > until.at || (at === until.at && ++seenAtUntil > until.same))) continue;
    if (at === after && ++seenAtAfter <= same) continue;
    if (at > last) { last = at; lastSame = 1; } else if (at === last) lastSame++;
    const msg = reportText(rest);
    const key = `${where}|${msg.replace(/\d+/g, '#')}`;
    const e = byKey.get(key);
    if (e) { e.count++; if (at > e.last) e.last = at; if (at < e.first) e.first = at; }
    else byKey.set(key, { where, msg, count: 1, first: at, last: at });
  }
  return { events: [...byKey.values()].sort((a, b) => b.count - a.count).slice(0, MAX_EVENTS), last, lastSame };
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type End = { last: string; lastSame: number };
type Marks = { install: string; after: string; same: number; pending?: End };
const count = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
async function readMarks(file: string): Promise<Marks | null> {
  try {
    const m = JSON.parse(await readFile(file, 'utf8')) as Partial<Marks>;
    if (typeof m.install !== 'string' || !ID.test(m.install) || typeof m.after !== 'string') return null;
    const p = m.pending && typeof m.pending.last === 'string' ? { last: m.pending.last, lastSame: count(m.pending.lastSame) } : undefined;
    return { install: m.install, after: m.after, same: count(m.same), ...(p ? { pending: p } : {}) };
  } catch {
    return null; // missing or broken: start again
  }
}
async function writeMarks(file: string, m: Marks) {
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(m));
  await rename(tmp, file); // a crash mid-write leaves the old marks whole
}

/** Sends what the log gained since the last report; returns the number of events sent. Only the last 24 hours ever leave (also after
 *  sharing is turned off and on again). The range is fixed before the first try and kept until the server takes it, so a resend after a
 *  lost answer is the same report with the same id, kept once. Kinds beyond the caps (MAX_EVENTS, MAX_BYTES; the rarest) are dropped. */
export async function sendErrorReport(o: { logFile: string; url: string; fetchImpl: typeof fetch; app: string; os: string; now?: number }): Promise<number> {
  const marksFile = `${o.logFile}.sent.json`;
  const floor = new Date((o.now ?? Date.now()) - FIRST_HOURS * 3_600_000).toISOString();
  let marks = await readMarks(marksFile);
  if (!marks) { marks = { install: randomUUID(), after: floor, same: 0 }; await writeMarks(marksFile, marks); }
  if (marks.after < floor) marks = { install: marks.install, after: floor, same: 0 }; // an old range (and its pending resend) is dropped
  const text = await readFile(o.logFile, 'utf8').catch(() => '');
  const until = marks.pending && { at: marks.pending.last, same: marks.pending.lastSame };
  const { events, last, lastSame } = groupLines(text.split('\n'), marks.after, marks.same, until);
  const end: End = marks.pending ?? { last, lastSame };
  const done: Marks = { install: marks.install, after: end.last, same: end.lastSame };
  if (!events.length) { if (marks.pending) await writeMarks(marksFile, done); return 0; }
  if (!marks.pending) await writeMarks(marksFile, { ...marks, pending: end });
  const id = createHash('sha256').update(`${marks.install}|${marks.after}|${marks.same}|${end.last}|${end.lastSame}`).digest('hex').slice(0, 32);
  const report: ErrorReport = { v: 2, id, install: marks.install, app: o.app.slice(0, 40), os: o.os.slice(0, 60), events };
  while (report.events.length > 1 && Buffer.byteLength(JSON.stringify(report)) > MAX_BYTES) report.events.pop(); // the rarest go first
  const res = await o.fetchImpl(`${o.url}/reports`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) });
  if (!res.ok) throw new Error(`report: HTTP ${res.status}`);
  await writeMarks(marksFile, done);
  return report.events.length;
}