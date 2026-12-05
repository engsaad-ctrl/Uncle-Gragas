import { describe, expect, it } from 'vitest';
import { withTimeout } from '../../src/main/fetchTimeout.js';

// A fetch that never answers unless its signal aborts.
const stalled: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
  });

describe('withTimeout', () => {
  it('fails a stalled request after the limit instead of hanging', async () => {
    await expect(withTimeout(stalled, 30)('https://x')).rejects.toBeDefined();
  });

  it('still honours the caller signal', async () => {
    const ctl = new AbortController();
    const p = withTimeout(stalled, 60_000)('https://x', { signal: ctl.signal });
    ctl.abort(new Error('caller'));
    await expect(p).rejects.toThrow('caller');
  });

  it('passes the answer through', async () => {
    const ok: typeof fetch = async () => new Response('{"a":1}');
    const res = await withTimeout(ok, 1000)('https://x');
    expect(await res.json()).toEqual({ a: 1 });
  });
});
