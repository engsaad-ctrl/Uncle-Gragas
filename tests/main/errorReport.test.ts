import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { errorKind, groupLines, reportText, sendErrorReport, type ErrorReport } from '../../src/main/errorReport.js';
import { handle, validReport, type Env } from '../../server/worker.js';

const line = (at: string, where: string, msg: string) => `${at} [${where}] ${msg}`;
const NOW = Date.parse('2026-12-05T18:00:00.000Z');
const A = '2026-12-05T17:44:00.484Z', B = '2026-12-05T17:44:02.486Z', C = '2026-12-05T17:51:21.860Z';
const refused = (port: number) => `connect ECONNREFUSED 127.0.0.1:${port} Error: connect ECONNREFUSED 127.0.0.1:${port} at TCPConnectWrap.afterConnect (node:net:2021:16)`;

describe('what of a message leaves the machine (Codex T419 P1)', () => {
  it('no answer text, paths, quoted text, ids, addresses or e-mails; the top frame stays', () => {
    const lcu = 'LCU GET /lol-chat/v1/conversations/abcdef0123456789abcdef0123456789/messages?name=Saad: HTTP 500 {"message":"hi from Saad"}';
    expect(reportText(lcu)).toBe('LCU GET /lol-chat/v1/conversations/[id]/messages?…: HTTP 500');
    const t = reportText(`boom "Saad Ali" at C:\\Users\\Saad Ali\\x\\y.txt mail saad@x.com from 10.0.0.7 game 7123456789 Error: x at parseIds (file:///C:/Users/[user]/AppData/Local/Programs/lol-helper/resources/app.asar/dist/main/services.js:84:15)`);
    expect(t).not.toMatch(/Saad|saad@|10\.0\.0\.7|7123456789|Users/);
    expect(t).toMatch(/@services\.js:84$/);
  });
  it('a user folder with a space, names in request paths, text not in English letters (Codex re-review)', () => {
    const t = reportText('open C:\\Users\\Saad Ali\\Desktop\\x.json failed for LCU GET /lol-summoner/v1/summoners/by-riot-id/SaadX/EUW: HTTP 500 سعد كتب رسالة fe80::1ff:fe23:4567:890a');
    expect(t).not.toMatch(/Saad|Ali|سعد|fe80/);
    expect(t).toMatch(/\/lol-summoner\/v1\/summoners\/by-riot-id\/\[x\]\/\[x\]/);
  });
  it('one kind for the same error with other numbers', () => {
    expect(errorKind(refused(52645))).toBe(errorKind(refused(34732)));
  });
});

describe('error report grouping', () => {
  it('one event per kind; the mark counts lines at its own time', () => {
    const { events, last, lastSame } = groupLines([line(A, 'client', refused(52645)), line(B, 'client', refused(52645)), line(C, 'client', refused(34732)), line(C, 'cards', 'read found no cards: 3 lines, 9 words, 812 ms'), 'junk', ''], '');
    expect(events.map((e) => [e.where, e.count, e.first, e.last])).toEqual([['client', 3, A, C], ['cards', 1, C, C]]);
    expect([last, lastSame]).toEqual([C, 2]);
  });
  it('a line written later with the same time as the mark is not lost', () => {
    const lines = [line(A, 'client', 'x'), line(C, 'main', 'y')];
    expect(groupLines(lines, C, 1).events).toEqual([]);
    expect(groupLines([...lines, line(C, 'cards', 'z')], C, 1).events.map((e) => e.where)).toEqual(['cards']);
  });
});

describe('sending a report', () => {
  const setup = async (text: string) => { const dir = await mkdtemp(join(tmpdir(), 'ug-report-')); const logFile = join(dir, 'errors.log'); await writeFile(logFile, text); return logFile; };
  const fake = (status = 200) => { const sent: ErrorReport[] = []; const f = (async (_u: string, init?: RequestInit) => { sent.push(JSON.parse(String(init?.body))); return new Response('{}', { status }); }) as unknown as typeof fetch; return { sent, f }; };
  const OLD = '2026-12-01T10:00:00.000Z';

  it('the first report carries the last 24 hours only; new lines once; one install id', async () => {
    const logFile = await setup(`${line(OLD, 'main', 'old')}\n${line(A, 'client', refused(1))}\n`);
    const { sent, f } = fake();
    const o = { logFile, url: 'https://x', fetchImpl: f, app: '0.1.216', os: 'windows 10.0.26200', now: NOW };
    expect(await sendErrorReport(o)).toBe(1);
    expect(sent[0].events.map((e) => e.where)).toEqual(['client']);
    expect(await sendErrorReport(o)).toBe(0);
    await writeFile(logFile, `${line(A, 'client', refused(1))}\n${line(C, 'cards', 'read refused: phase Disconnected')}\n`);
    expect(await sendErrorReport(o)).toBe(1);
    expect(sent).toHaveLength(2);
    expect(sent[0].install).toBe(sent[1].install);
    expect(sent[0].id).not.toBe(sent[1].id);
    expect(sent.every((r) => validReport(r, NOW))).toBe(true);
  });
  it('a refused report keeps its lines and its id for the next one', async () => {
    const logFile = await setup(`${line(A, 'main', 'x')}\n`);
    const bad = fake(500);
    await expect(sendErrorReport({ logFile, url: 'https://x', fetchImpl: bad.f, app: 'a', os: 'w', now: NOW })).rejects.toThrow('HTTP 500');
    const good = fake();
    expect(await sendErrorReport({ logFile, url: 'https://x', fetchImpl: good.f, app: 'a', os: 'w', now: NOW })).toBe(1);
    expect(good.sent[0].id).toBe(bad.sent[0].id);
    expect(JSON.parse(await readFile(`${logFile}.sent.json`, 'utf8')).after).toBe(A);
  });
  it('a resend after new lines is the same report: same id, same lines', async () => {
    const logFile = await setup(`${line(A, 'main', 'x')}\n`);
    const bad = fake(500);
    await expect(sendErrorReport({ logFile, url: 'https://x', fetchImpl: bad.f, app: 'a', os: 'w', now: NOW })).rejects.toThrow();
    await writeFile(logFile, `${line(A, 'main', 'x')}\n${line(C, 'cards', 'y')}\n`);
    const good = fake();
    expect(await sendErrorReport({ logFile, url: 'https://x', fetchImpl: good.f, app: 'a', os: 'w', now: NOW })).toBe(1);
    expect(good.sent[0]).toEqual(bad.sent[0]);
    expect(await sendErrorReport({ logFile, url: 'https://x', fetchImpl: good.f, app: 'a', os: 'w', now: NOW })).toBe(1);
    expect(good.sent[1].events.map((e) => e.where)).toEqual(['cards']);
  });
  it('lines older than 24 hours never leave, even with an old mark (sharing off and on again)', async () => {
    const logFile = await setup(`${line(OLD, 'main', 'old')}\n${line(A, 'client', 'new')}\n`);
    await writeFile(`${logFile}.sent.json`, JSON.stringify({ install: '0b9a2c3e-1f2d-4c5b-8a7e-123456789abc', after: '2026-11-01T00:00:00.000Z', same: 0 }));
    const { sent, f } = fake();
    await sendErrorReport({ logFile, url: 'https://x', fetchImpl: f, app: 'a', os: 'w', now: NOW });
    expect(sent[0].events.map((e) => e.msg)).toEqual(['new']);
  });
  it('broken marks start again instead of stopping the reports', async () => {
    const logFile = await setup(`${line(A, 'main', 'x')}\n`);
    await writeFile(`${logFile}.sent.json`, '{broken');
    expect(await sendErrorReport({ logFile, url: 'https://x', fetchImpl: fake().f, app: 'a', os: 'w', now: NOW })).toBe(1);
  });
});

/** The worker's reports table, in memory: what the worker asks of it and no more. */
function memoryDb(): Env & { rows: { seq: number; id: string; at: string; install: string; body: string }[] } {
  const rows: { seq: number; id: string; at: string; install: string; body: string }[] = [];
  const statement = (sql: string, args: unknown[] = []) => ({
    bind: (...v: unknown[]) => statement(sql, v),
    all: async () => {
      if (sql.startsWith('SELECT COUNT')) return { results: [{ n: rows.filter((r) => r.install === args[0] && r.at > (args[1] as string)).length }] };
      return { results: rows.filter((r) => r.seq > (args[0] as number) && r.at >= (args[1] as string)).slice(0, args[2] as number) };
    },
    run: async () => {
      if (sql.startsWith('INSERT OR IGNORE INTO reports') && !rows.some((r) => r.id === args[0])) rows.push({ seq: rows.length + 1, id: args[0] as string, at: args[1] as string, install: args[2] as string, body: args[3] as string });
      if (sql.startsWith('DELETE FROM reports')) for (let i = rows.length - 1; i >= 0; i--) if (rows[i].at < (args[0] as string)) rows.splice(i, 1);
    },
  });
  type S = ReturnType<typeof statement>;
  return { rows, ADMIN_KEY: 'k'.repeat(32), DB: { prepare: (sql: string) => statement(sql), batch: async (list: S[]) => { for (const s of list) await s.run(); return []; } } } as never;
}
const recent = new Date(Date.now() - 60_000).toISOString();
let n = 0;
const good = (install = '0b9a2c3e-1f2d-4c5b-8a7e-123456789abc'): ErrorReport => ({ v: 2, id: (++n).toString(16).padStart(32, '0'), install, app: '0.1.216', os: 'windows 10', events: [{ where: 'client', msg: 'refused', count: 3, first: recent, last: recent }] });
const req = (method: string, body?: unknown, key?: string) => { const text = body === undefined ? undefined : JSON.stringify(body); return new Request('https://x/reports', { method, body: text, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(text === undefined ? {} : { 'content-length': String(Buffer.byteLength(text)) }) } }); };

describe('worker /reports', () => {
  it('keeps a good report once and refuses extra fields, names, odd sizes and times', async () => {
    const env = memoryDb();
    const r = good();
    expect((await handle(req('POST', r), env)).status).toBe(200);
    expect((await handle(req('POST', r), env)).status).toBe(200);
    expect(env.rows).toHaveLength(1);
    const e = r.events[0];
    for (const bad of [{ ...good(), player: 'Saad' }, { ...good(), install: 'Saad' }, { ...good(), events: [] }, { ...good(), events: [{ ...e, puuid: 'x' }] },
      { ...good(), events: [{ ...e, msg: 'x'.repeat(301) }] }, { ...good(), events: [{ ...e, count: 10_000_000 }] }, { ...good(), events: [{ ...e, first: '2030-01-01T00:00:00.000Z', last: '2030-01-01T00:00:00.000Z' }] }]) {
      expect((await handle(req('POST', bad), env)).status).toBe(400);
    }
    expect(env.rows).toHaveLength(1);
    expect((await handle(new Request('https://x/reports', { method: 'POST', body: JSON.stringify(good()) }), env)).status).toBe(411);
    expect((await handle(req('POST', { ...good(), events: [{ ...e, first: '2026-02-31T00:00:00.000Z' }] }), env)).status).toBe(400);
  });
  it('at most 12 reports an hour from one install', async () => {
    const env = memoryDb();
    for (let i = 0; i < 12; i++) expect((await handle(req('POST', good()), env)).status).toBe(200);
    expect((await handle(req('POST', good()), env)).status).toBe(429);
    expect((await handle(req('POST', good('1b9a2c3e-1f2d-4c5b-8a7e-123456789abc')), env)).status).toBe(200);
  });
  it('reads back only with the key', async () => {
    const env = memoryDb();
    await handle(req('POST', good()), env);
    expect((await handle(req('GET'), env)).status).toBe(403);
    expect((await handle(req('GET', undefined, 'wrong'), env)).status).toBe(403);
    const ok = await handle(req('GET', undefined, 'k'.repeat(32)), env);
    const body = (await ok.json()) as { reports: (ErrorReport & { at: string })[]; last: number };
    expect(body.reports[0].events[0].count).toBe(3);
    expect(body.last).toBe(1);
    expect((await handle(req('GET', undefined, 'k'.repeat(32)), { ...env, ADMIN_KEY: undefined })).status).toBe(403);
  });
});
