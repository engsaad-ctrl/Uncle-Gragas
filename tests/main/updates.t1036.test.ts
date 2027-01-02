import { afterEach, describe, expect, it, vi } from 'vitest';
import { handle, type Env } from '../../server/worker.js';

vi.mock('electron', () => ({ app: { isPackaged: false } }));
vi.mock('electron-updater', () => ({ default: { autoUpdater: {} } }));
const { explain, updateFeed } = await import('../../src/main/updater.js');

const KEY = 'a'.repeat(32), FRIEND = 'b'.repeat(32), EXE = 'Uncle-Gragas-Setup-0.1.300.exe';
const env = { DB: {} as Env['DB'], UPDATE_KEYS: `owner:${KEY}\nfriend:${FRIEND}`, GITHUB_TOKEN: 'gh-secret' } satisfies Env;
const ask = (name: string, key?: string, more: Record<string, string> = {}, e: Env = env, method = 'GET') =>
  handle(new Request(`https://s.test/updates/${name}`, { method, headers: { ...(key === undefined ? {} : { authorization: `Bearer ${key}` }), ...more } }), e);
const github = () => {
  const calls: { url: string; headers: Headers }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers); calls.push({ url, headers });
    if (/\/releases\/(latest|tags\/v0\.1\.300)$/.test(url)) return new Response(JSON.stringify({ assets: [{ id: 1, name: 'latest.yml' }, { id: 2, name: EXE }] }));
    if (/\/releases\/assets\/\d$/.test(url)) return new Response(null, { status: 302, headers: { location: 'https://storage.test/signed' } });
    if (url === 'https://storage.test/signed') return headers.get('range') ? new Response('bc', { status: 206, headers: { 'content-range': 'bytes 1-2/4' } }) : new Response('abcd', { headers: { 'content-length': '4' } });
    return new Response('{}', { status: 404 });
  });
  return calls;
};
afterEach(() => vi.unstubAllGlobals());

describe('T1036: updates only for those who hold a key', () => {
  it('no key, a wrong key, part of a key, the whole list or no keys set: refused, and GitHub is never asked', async () => {
    const calls = github();
    for (const k of [undefined, '', 'x'.repeat(32), KEY.slice(0, 31), `owner:${KEY}`, `${KEY} ${FRIEND}`]) expect((await ask('latest.yml', k)).status).toBe(403);
    expect((await ask('latest.yml', KEY, {}, { DB: env.DB, GITHUB_TOKEN: 'x' })).status).toBe(403);
    expect((await ask('latest.yml', '', {}, { ...env, UPDATE_KEYS: 'owner: short:abc' })).status).toBe(403);
    expect(calls).toHaveLength(0);
  });
  it('each key gets the file; the GitHub token goes to GitHub only and never into the answer', async () => {
    const calls = github();
    for (const k of [KEY, FRIEND]) { const r = await ask(EXE, k); expect([r.status, await r.text(), r.headers.get('content-length')]).toEqual([200, 'abcd', '4']); expect(JSON.stringify([...r.headers])).not.toContain('gh-secret'); }
    for (const c of calls) expect(c.headers.get('authorization')).toBe(c.url.startsWith('https://api.github.com/') ? 'Bearer gh-secret' : null);
    expect(calls[0]!.url).toMatch(/tags\/v0\.1\.300$/);
  });
  it('a part of the file (only what changed is downloaded)', async () => {
    github(); const r = await ask(EXE, KEY, { range: 'bytes=1-2' });
    expect([r.status, r.headers.get('content-range'), await r.text()]).toEqual([206, 'bytes 1-2/4', 'bc']);
  });
  it('nothing but the update files, and only reading', async () => {
    const calls = github();
    for (const n of ['', 'x.exe', '..%2Fsecret', 'Uncle-Gragas-Setup-0.1.300.exe.zip', 'latest.yml/x']) expect((await ask(n, KEY)).status).toBe(404);
    expect((await ask('latest.yml', KEY, {}, env, 'POST')).status).toBe(405);
    expect(calls).toHaveLength(0);
  });
  it('not set up yet, or no such release: a plain error', async () => {
    github(); expect((await ask('latest.yml', KEY, {}, { DB: env.DB, UPDATE_KEYS: env.UPDATE_KEYS })).status).toBe(503);
    expect((await ask('Uncle-Gragas-Setup-0.1.299.exe', KEY)).status).toBe(404);
  });
  it('the app asks the server with its key, and says what is wrong', () => {
    expect(updateFeed('https://s.test', KEY)).toEqual({ provider: 'generic', url: 'https://s.test/updates', useMultipleRangeRequest: false, requestHeaders: { authorization: `Bearer ${KEY}` } });
    expect(explain(new Error('HttpError: 403'), true)).toContain('غير صحيح'); expect(explain(new Error('HttpError: 404'), false)).toContain('مفتاح');
    expect(explain(new Error('HttpError: 404'), true)).toBe('تعذّر التحقق من التحديثات.');
  });
});
