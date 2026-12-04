import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
vi.mock('electron', () => ({ desktopCapturer: {}, screen: {} }));
const { stripPlan, readScale, bandRect, CARD_BAND, ocrWorker, captureWithVeil, blackFrame } = await import('../../src/main/cardReader.js');
const { matchCards } = await import('../../src/app/cardRead.js');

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
