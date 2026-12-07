import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
vi.mock('electron', () => ({ desktopCapturer: {}, screen: {} }));
const { stripPlan, readScale, bandRect, CARD_BAND, ocrWorker, captureWithVeil, blackFrame, readWithRetry, pickGame, clipRect } = await import('../../src/main/cardReader.js');
const { matchCards } = await import('../../src/app/cardRead.js');

// Owner 2026-12-06 «نعم، طبّقه»: a scan that read no text at all (Taric game: "0 lines" in ~300 ms) takes its picture once more.
describe('empty scan: second read from the screen copy (2026-12-06)', () => {
  const line = { words: [{ t: 'Impassable', x: 0, y: 0, w: 10, h: 10 }] };
  const L1 = { gameHeight: 1, top: 0, centerX: 0 }, L2 = { gameHeight: 2, top: 0, centerX: 0 };
  const run = (a: (typeof line)[] | Error, b: (typeof line)[] | Error) => {
    let keeps = 0, seconds = 0; const waits: number[] = [];
    return readWithRetry(async () => { if (a instanceof Error) throw a; return { lines: a, layout: L1, keep: () => { keeps++; return true; } }; },
      async () => { seconds++; if (b instanceof Error) throw b; return { lines: b, layout: L2 }; }, async (ms) => { waits.push(ms); })
      .then((r) => ({ ...r, keeps, seconds, waits }));
  };
  it('a first picture with text is used alone', async () => {
    expect(await run([line], [])).toMatchObject({ lines: [line], layout: L1, attempts: 1, kept: false, keeps: 0, seconds: 0, waits: [] });
  });
  it('an empty first picture is kept, and the screen copy read after a short wait gives the cards with its own layout', async () => {
    expect(await run([], [line])).toMatchObject({ lines: [line], layout: L2, attempts: 2, kept: true, keeps: 1, seconds: 1, waits: [150] });
  });
  it('a screen copy that fails leaves the empty first read (no cards, as before), never an error', async () => {
    expect(await run([], new Error('gdi failed'))).toMatchObject({ lines: [], layout: L1, attempts: 2, kept: true, seconds: 1 });
  });
  it('a first picture that could not be taken (black, none) is read from the screen copy instead', async () => {
    expect(await run(new Error('صورة اللعبة سوداء'), [line])).toMatchObject({ lines: [line], layout: L2, attempts: 2, kept: false, keeps: 0 });
  });
  it('if the screen copy reads nothing or fails too, the first picture\'s own message reaches the player', async () => {
    await expect(run(new Error('صورة اللعبة سوداء'), [])).rejects.toThrow('صورة اللعبة سوداء');
    await expect(run(new Error('صورة اللعبة سوداء'), new Error('gdi failed'))).rejects.toThrow('صورة اللعبة سوداء');
  });
});

// The helper's own screen copy (gdi:x,y,w,h then strip top and height), the second way above.
describe('helper screen-copy request (2026-12-06)', () => {
  it('readScreen sends the band rect in whole pixels and each strip as top and height', async () => {
    const child = new EventEmitter() as unknown as ChildProcessWithoutNullStreams & { stdin: PassThrough; stdout: PassThrough; stderr: PassThrough };
    Object.assign(child, { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true });
    const sent: string[] = []; child.stdin.on('data', (d: Buffer) => sent.push(d.toString()));
    const w = ocrWorker(() => child);
    child.stdout.write('{"ready":true}\n');
    let taken = 0;
    const read = w.readScreen(1, { x: 77, y: 144, width: 2406, height: 1080 }, [{ y: 0, h: 504 }, { y: 454, h: 504 }], () => taken++);
    await new Promise((r) => setTimeout(r, 10));
    expect(sent.join('')).toBe('1\t1\tgdi:77,144,2406,1080\t0\t504\t454\t504\n');
    child.stdout.write('{"shot":9}\n{"shot":1}\n');
    await new Promise((r) => setTimeout(r, 10));
    expect(taken).toBe(1); // only its own request's picture
    child.stdout.write('{"id":1,"ms":5,"lines":[]}\n');
    await expect(read).resolves.toEqual({ lines: [], engineMs: 5 });
    w.close();
  });
});

// Owner 2026-12-07 «اريد حل جذري»: the window kept from the match's start was 1 x 1 and every read of that match saw nothing; each read
// now asks where the game's screen is (its largest window) at that moment.
describe('the game\'s screen found at every read (2026-12-07)', () => {
  const fake = () => {
    const child = new EventEmitter() as unknown as ChildProcessWithoutNullStreams & { stdin: PassThrough; stdout: PassThrough; stderr: PassThrough };
    Object.assign(child, { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true });
    const sent: string[] = []; child.stdin.on('data', (d: Buffer) => sent.push(d.toString()));
    child.stdout.write('{"ready":true}\n');
    return { child, sent };
  };
  it('a failed lookup is an error, not "no window"; clipRect keeps only the part on the screen', async () => {
    const { child } = fake();
    const w = ocrWorker(() => child);
    const found = w.findGame();
    await new Promise((r) => setTimeout(r, 10));
    child.stdout.write('{"id":1,"ms":3,"win":null,"lines":[]}\n');
    await expect(found).rejects.toThrow();
    w.close();
    expect(clipRect({ x: -100, y: 0, width: 300, height: 200 }, { x: 0, y: 0, width: 2560, height: 1440 })).toEqual({ x: 0, y: 0, width: 200, height: 200 });
    expect(clipRect({ x: 3000, y: 0, width: 300, height: 200 }, { x: 0, y: 0, width: 2560, height: 1440 }).width).toBe(0);
  });
  it('findGame asks "win" and reads the window; none, or one too small to be the game, is null', async () => {
    for (const [win, want] of [['0 0 2560 1440', { x: 0, y: 0, width: 2560, height: 1440 }], ['', null], ['0 0 1 1', null]] as const) {
      const { child, sent } = fake();
      const w = ocrWorker(() => child);
      const found = w.findGame();
      await new Promise((r) => setTimeout(r, 10));
      expect(sent.join('')).toBe('1\twin\n');
      child.stdout.write(JSON.stringify({ id: 1, ms: 3, win, lines: [] }) + '\n');
      await expect(found).resolves.toEqual(want);
      w.close();
    }
  });
  it('the window found now wins; the known one only with a real size; else none (the screen at the mouse)', () => {
    const now = { x: 0, y: 0, width: 2560, height: 1440 }, known = { x: 5, y: 5, width: 1920, height: 1080 };
    expect(pickGame(now, known)).toEqual({ rect: now, from: 'now' });
    expect(pickGame(null, known)).toEqual({ rect: known, from: 'known' });
    expect(pickGame(null, { x: 0, y: 0, width: 1, height: 1 })).toBeNull();
    expect(pickGame(null, null)).toBeNull();
    // the smallest size is in Windows' pixels: 800 x 450 at 150% is 533 x 300 DIPs and still counts
    const scaled = { x: 0, y: 0, width: 533, height: 300 };
    expect(pickGame(null, scaled, { width: 800, height: 450 })).toEqual({ rect: scaled, from: 'known' });
  });
});

// T404: Windows' reader finds almost nothing on a whole game screen but every name on a strip a third of it high (real frame 2026-12-04).
describe('card reader strips (T404)', () => {
  it('strips cover the whole band, overlap, and each is about a third of the game high', () => {
    for (const H of [900, 1080, 1440, 2160]) {
      const band = Math.round(H * (CARD_BAND.bottom - CARD_BAND.top));
      const plan = stripPlan(band, H);
      expect(plan[0].y).toBe(0);
      expect(plan.at(-1)!.y + plan.at(-1)!.h).toBe(band);
      plan.forEach((s, i) => {
        expect(s.h).toBeLessThanOrEqual(Math.round(H * 0.35));
        if (i) expect(plan[i - 1].y + plan[i - 1].h - s.y).toBeGreaterThanOrEqual(Math.round(H * 0.1)); // a two-line name fits the overlap
      });
      expect(plan.length).toBeLessThanOrEqual(3);
    }
  });
  it('small screens are enlarged up to 2x, large ones never shrunk', () => {
    expect(readScale(720)).toBe(2);
    expect(readScale(1080)).toBeCloseTo(1.333, 2);
    expect(readScale(1440)).toBe(1);
    expect(readScale(2160)).toBe(1);
  });
  it('uses monitor-relative DIP and separate thumbnail scales at 125% and 150%', () => {
    const monitor = { x: -1536, y: 80, width: 1536, height: 864 };
    const window = { x: -1400, y: 180, width: 1200, height: 700 };
    expect(bandRect(window, monitor, { width: 1920, height: 1080 })).toEqual({ x: 215, y: 213, width: 1410, height: 656 });
    expect(bandRect(window, monitor, { width: 2304, height: 1295 })).toEqual({ x: 258, y: 255, width: 1692, height: 787 });
  });
  it('clips both edges of an off-screen window and handles a tiny band', () => {
    const monitor = { x: 0, y: 0, width: 800, height: 600 };
    expect(bandRect({ x: -100, y: -50, width: 1000, height: 800 }, monitor, monitor)).toEqual({ x: 0, y: 30, width: 800, height: 570 });
    expect(stripPlan(1, 1)).toEqual([{ y: 0, h: 1 }]);
    expect(stripPlan(0, 20)).toEqual([]);
  });
  it('a name read twice in overlapping strips counts once', () => {
    const w = (t: string, x: number, y: number) => ({ t, x, y, w: t.length * 12, h: 20 });
    const once = { words: [w('Arcane', 100, 400), w('Axiom', 190, 400)] }, again = { words: [w('Arcane', 101, 401), w('Axiom', 191, 401)] };
    expect(matchCards([once, again], [{ id: 3, enName: 'Arcane Axiom' }])).toHaveLength(1);
  });
});
function fakeChild() {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn(),
  });
  const say = (message: object) => child.stdout.write(JSON.stringify(message) + '\n');
  return { child, say, process: child as unknown as ChildProcessWithoutNullStreams };
}

describe('reader recovery', () => {
  it('restores the veil on a timeout, a capture rejection and a throw while veiling', async () => {
    const veil = vi.fn();
    await expect(captureWithVeil(veil, () => new Promise(() => {}), 5)).rejects.toThrow('تعذّر');
    await expect(captureWithVeil(veil, () => Promise.reject(new Error('capture')))).rejects.toThrow('capture');
    veil.mockImplementationOnce(() => { throw new Error('opacity'); });
    await expect(captureWithVeil(veil, async () => [])).rejects.toThrow('opacity');
    expect(veil.mock.calls).toEqual([[true], [false], [true], [false], [true], [false]]);
  });

  it('detects a black or empty BGRA image and accepts a visible pixel', () => {
    expect(blackFrame(Buffer.alloc(0))).toBe(true);
    expect(blackFrame(Buffer.from([0, 0, 0, 255, 10, 12, 8, 255]))).toBe(true);
    expect(blackFrame(Buffer.from([0, 40, 0, 255]))).toBe(false);
  });

  it('restarts a hung helper and ignores old stdout, exit events and wrong request IDs', async () => {
    const first = fakeChild(), second = fakeChild();
    const launch = vi.fn().mockReturnValueOnce(first.process).mockReturnValueOnce(second.process);
    const worker = ocrWorker(launch, 100, 20);
    const pending = worker.read(1, []);
    first.say({ ready: true });
    await expect(pending).rejects.toThrow('مهلة');
    expect(first.child.kill).toHaveBeenCalledOnce();

    const retry = worker.read(1, []);
    second.say({ ready: true });
    await new Promise<void>((resolve) => second.child.stdin.once('data', () => resolve()));
    first.say({ id: 2, error: 'old reply' });
    first.child.emit('exit');
    second.say({ id: 1, error: 'wrong request' });
    second.say({ id: 2, lines: [] });
    await expect(retry).resolves.toEqual({ lines: [], engineMs: 0 });
    worker.close();
    expect(second.child.kill).toHaveBeenCalledOnce();
    await expect(worker.read(1, [])).rejects.toThrow('توقّف');
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('settles a crash, startup timeout and missing English language on successive helpers', async () => {
    const first = fakeChild(), second = fakeChild(), third = fakeChild();
    const worker = ocrWorker(vi.fn().mockReturnValueOnce(first.process).mockReturnValueOnce(second.process).mockReturnValueOnce(third.process), 10);
    const pending = worker.read(1, []);
    first.say({ ready: true });
    await new Promise<void>((resolve) => first.child.stdin.once('data', () => resolve()));
    first.child.emit('exit');
    await expect(pending).rejects.toThrow('توقّف');
    await expect(worker.warm()).rejects.toThrow('تأخر');
    const warming = worker.warm();
    third.say({ ready: false, language: 'en-US' });
    await expect(warming).rejects.toThrow('الإنجليزية');
    for (const { child } of [first, second, third]) expect(child.kill).toHaveBeenCalledOnce();
  });
});
