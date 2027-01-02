// The Cloudflare Worker behind game sharing: takes Mayhem games and hands them out. It stores only what validShared allows
// (no names, no accounts) and never the sender's address. Anyone can post, so a game must pass validShared and a repeat is
// ignored; a forged but well-formed game cannot be told apart here.
// Error reports (owner 2026-12-05 «ابني اداه ترصد الاخطاء للبرنامج كامل»): /reports takes the grouped error log of an app whose player
// said yes to error reports (src/main/errorReport.ts) and keeps it 30 days; only the owner's tool reads them back, with the ADMIN_KEY secret.
// Codex review (T419): sizes in bytes, a report kept once by its id, at most REPORTS_PER_HOUR from one install, old reports never served.

import { validShared } from '../src/lcu/gameShape.js';
import { validSharedOffer } from '../src/lcu/offerShape.js';

const MAX_BODY = 2_000_000;
const MAX_BATCH = 100;
const PAGE = 500;
const MAX_REPORT = 200_000;
const REPORT_PAGE = 200;
const KEEP_DAYS = 30;
const OFFER_PAGE = 500;
const REPORTS_PER_HOUR = 12;

interface Statement {
  bind(...values: unknown[]): Statement;
  all(): Promise<{ results: Record<string, unknown>[] }>;
  run(): Promise<unknown>;
}
export interface Env {
  DB: { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<{ meta?: { changes?: number } }[]> };
  /** Secret (wrangler secret put ADMIN_KEY): reading reports needs it; with none set, nobody can read them. */
  ADMIN_KEY?: string;
  /** Secret: who may download updates, one `name:key` per word. Taking a word out ends that person's updates; with none set, nobody gets any. */
  UPDATE_KEYS?: string;
  /** Secret: a GitHub token that can only read this repository's contents. It stays here; no app ever sees it. */
  GITHUB_TOKEN?: string;
}

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });

const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The shape errorReport.ts sends, and nothing else: anyone can post, so every field is checked and sized. */
export function validReport(r: unknown, now = Date.now()): boolean {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  const o = r as Record<string, unknown>;
  if (Object.keys(o).length !== 6 || Object.keys(o).some((k) => !['v', 'id', 'install', 'app', 'os', 'events'].includes(k))) return false;
  if (o.v !== 2 || !(typeof o.id === 'string' && /^[0-9a-f]{32}$/.test(o.id)) || !(typeof o.install === 'string' && UUID.test(o.install))) return false;
  if (!str(o.app, 40) || !str(o.os, 60)) return false;
  if (!Array.isArray(o.events) || o.events.length < 1 || o.events.length > 200) return false;
  const future = new Date(now + 600_000).toISOString(), old = new Date(now - KEEP_DAYS * 86_400_000).toISOString();
  const real = (t: string) => ISO.test(t) && !Number.isNaN(Date.parse(t)) && new Date(t).toISOString().slice(0, 19) === t.slice(0, 19);
  return o.events.every((e) => {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return false;
    const x = e as Record<string, unknown>;
    if (Object.keys(x).length !== 5 || !str(x.where, 20) || !/^[\w-]+$/.test(x.where as string) || !str(x.msg, 300)) return false;
    if (!Number.isSafeInteger(x.count) || (x.count as number) < 1 || (x.count as number) > 1_000_000) return false;
    if (typeof x.first !== 'string' || typeof x.last !== 'string' || !real(x.first) || !real(x.last)) return false;
    return x.first <= x.last && x.last <= future && x.first >= old;
  });
}

/** Compare every character, whatever matched: the answer time does not tell how much of the key was right. */
const sameKey = (a: string, b: string) => {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
};

async function reports(req: Request, env: Env, url: URL): Promise<Response> {
  const now = Date.now();
  const cutoff = new Date(now - KEEP_DAYS * 86_400_000).toISOString();
  if (req.method === 'POST') {
    // Codex re-review: no length given, no reading (a body is never read to find out it was too large)
    const length = Number(req.headers.get('content-length') ?? NaN);
    if (!Number.isSafeInteger(length)) return json({ error: 'length required' }, 411);
    if (length > MAX_REPORT) return json({ error: 'too large' }, 413);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_REPORT) return json({ error: 'too large' }, 413);
    let report: unknown;
    try {
      report = JSON.parse(text);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    if (!validReport(report, now)) return json({ error: 'bad report' }, 400);
    const r = report as { id: string; install: string };
    const hour = new Date(now - 3_600_000).toISOString();
    const { results } = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE install = ? AND at > ?').bind(r.install, hour).all();
    if (Number(results[0]?.n ?? 0) >= REPORTS_PER_HOUR) return json({ error: 'too many' }, 429);
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO reports (id, at, install, body) VALUES (?, ?, ?, ?)').bind(r.id, new Date(now).toISOString(), r.install, JSON.stringify(report)),
      env.DB.prepare('DELETE FROM reports WHERE at < ?').bind(cutoff),
    ]);
    return json({ ok: true });
  }
  if (req.method === 'GET') {
    const auth = req.headers.get('authorization') ?? '';
    if (!env.ADMIN_KEY || !sameKey(auth, `Bearer ${env.ADMIN_KEY}`)) return json({ error: 'not allowed' }, 403);
    const after = Number(url.searchParams.get('after') ?? 0);
    if (!Number.isSafeInteger(after) || after < 0) return json({ error: 'bad after' }, 400);
    const { results } = await env.DB.prepare('SELECT seq, at, body FROM reports WHERE seq > ? AND at >= ? ORDER BY seq LIMIT ?').bind(after, cutoff, REPORT_PAGE).all();
    return json({ reports: results.map((x) => ({ at: x.at, ...(JSON.parse(String(x.body)) as object) })), last: (results.at(-1)?.seq as number | undefined) ?? after });
  }
  return json({ error: 'method not allowed' }, 405);
}

/** T502 (owner 2026-12-16): /offers takes the offer rounds of the apps with sharing on (what a player was offered and what they took;
 *  src/lcu/offerShape.ts: no names, no accounts, no Riot game id). A repeat is kept once by its id. Only the owner's tool reads them
 *  back, with the ADMIN_KEY secret: unlike the games, no app needs them. */
async function offers(req: Request, env: Env, url: URL): Promise<Response> {
  if (req.method === 'POST') {
    // no length given, no reading (a body is never read to find out it was too large)
    const length = Number(req.headers.get('content-length') ?? NaN);
    if (!Number.isSafeInteger(length)) return json({ error: 'length required' }, 411);
    if (length > MAX_BODY) return json({ error: 'too large' }, 413);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_BODY) return json({ error: 'too large' }, 413);
    let list: unknown;
    try {
      list = JSON.parse(text);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    if (!Array.isArray(list) || list.length > MAX_BATCH) return json({ error: 'bad batch' }, 400);
    const good = list.filter((o) => validSharedOffer(o));
    if (good.length) {
      const insert = env.DB.prepare('INSERT OR IGNORE INTO offers (id, body) VALUES (?, ?)');
      await env.DB.batch(good.map((o) => insert.bind(o.id, JSON.stringify(o))));
    }
    return json({ accepted: good.length, rejected: list.length - good.length });
  }
  if (req.method === 'GET') {
    const auth = req.headers.get('authorization') ?? '';
    if (!env.ADMIN_KEY || !sameKey(auth, `Bearer ${env.ADMIN_KEY}`)) return json({ error: 'not allowed' }, 403);
    const after = Number(url.searchParams.get('after') ?? 0);
    if (!Number.isSafeInteger(after) || after < 0) return json({ error: 'bad after' }, 400);
    const { results } = await env.DB.prepare('SELECT seq, body FROM offers WHERE seq > ? ORDER BY seq LIMIT ?').bind(after, OFFER_PAGE).all();
    return json({ offers: results.map((r) => JSON.parse(String(r.body)) as unknown), last: (results.at(-1)?.seq as number | undefined) ?? after });
  }
  return json({ error: 'method not allowed' }, 405);
}

const REPO = 'https://api.github.com/repos/engsaad-ctrl/Uncle-Gragas';
const UPDATE_FILE = /^(?:latest\.yml|Uncle-Gragas-Setup-(\d{1,4}\.\d{1,4}\.\d{1,6})\.exe(?:\.blockmap)?)$/;
/** T1036 (owner 2027-01-02: nobody else downloads the app, he and his friends keep their updates): the releases of the private repository, handed only
 *  to an app that holds one of the keys. The file is passed through as it comes, with the part asked for (Range), so an update downloads only what changed. */
async function update(req: Request, env: Env, name: string): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'method not allowed' }, 405);
  const auth = req.headers.get('authorization') ?? '';
  let ok = false;
  for (const word of (env.UPDATE_KEYS ?? '').split(/\s+/)) { const key = word.slice(word.indexOf(':') + 1); if (key.length >= 20 && sameKey(auth, `Bearer ${key}`)) ok = true; }
  if (!ok) return json({ error: 'not allowed' }, 403);
  const file = UPDATE_FILE.exec(name);
  if (!file) return json({ error: 'not found' }, 404);
  if (!env.GITHUB_TOKEN) return json({ error: 'not set up' }, 503);
  const headers = { authorization: `Bearer ${env.GITHUB_TOKEN}`, 'user-agent': 'uncle-gragas-updates', 'x-github-api-version': '2022-11-28' };
  const found = await fetch(`${REPO}/releases/${file[1] ? `tags/v${file[1]}` : 'latest'}`, { headers: { ...headers, accept: 'application/vnd.github+json' } });
  if (!found.ok) return json({ error: 'release not found' }, found.status === 404 ? 404 : 502);
  const asset = ((await found.json()) as { assets?: { id: number; name: string }[] }).assets?.find((a) => a.name === name);
  if (!asset) return json({ error: 'not found' }, 404);
  const range = req.headers.get('range');
  // GitHub answers with a signed link to its storage, which refuses a second sign-in: follow it without the token.
  const link = await fetch(`${REPO}/releases/assets/${asset.id}`, { headers: { ...headers, accept: 'application/octet-stream' }, redirect: 'manual' });
  const to = link.headers.get('location');
  const body = to ? await fetch(to, { headers: range ? { range } : {} }) : link;
  if (!body.ok) return json({ error: 'download failed' }, 502);
  const out = new Headers({ 'cache-control': 'no-store', 'content-type': 'application/octet-stream' });
  for (const h of ['content-length', 'content-range', 'accept-ranges']) { const v = body.headers.get(h); if (v) out.set(h, v); }
  return new Response(body.body, { status: body.status, headers: out });
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname.startsWith('/updates/')) return update(req, env, url.pathname.slice('/updates/'.length));
  if (url.pathname === '/reports') return reports(req, env, url);
  if (url.pathname === '/offers') return offers(req, env, url);
  if (url.pathname !== '/games') return json({ error: 'not found' }, 404);

  if (req.method === 'GET') {
    const after = Number(url.searchParams.get('after') ?? 0);
    if (!Number.isSafeInteger(after) || after < 0) return json({ error: 'bad after' }, 400);
    const { results } = await env.DB.prepare('SELECT seq, body FROM games WHERE seq > ? ORDER BY seq LIMIT ?').bind(after, PAGE).all();
    return json({ games: results.map((r) => JSON.parse(String(r.body)) as unknown), last: (results.at(-1)?.seq as number | undefined) ?? after });
  }

  if (req.method === 'POST') {
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'too large' }, 413);
    let games: unknown;
    try {
      games = JSON.parse(text);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    if (!Array.isArray(games) || games.length > MAX_BATCH) return json({ error: 'bad batch' }, 400);
    const good = games.filter((g) => validShared(g));
    if (good.length) {
      const insert = env.DB.prepare('INSERT OR IGNORE INTO games (id, body) VALUES (?, ?)');
      await env.DB.batch(good.map((g) => insert.bind(g.id, JSON.stringify(g))));
    }
    return json({ accepted: good.length, rejected: games.length - good.length });
  }

  return json({ error: 'method not allowed' }, 405);
}

/** Daily (wrangler.toml crons): reports older than KEEP_DAYS go even when no report comes in. */
export async function scheduled(_event: unknown, env: Env): Promise<void> {
  await env.DB.prepare('DELETE FROM reports WHERE at < ?').bind(new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString()).run();
}

export default { fetch: handle, scheduled };
