import { beforeEach, describe, expect, it, vi } from 'vitest';
const made = vi.hoisted(() => [] as Record<string, unknown>[]);
const crashed = vi.hoisted(() => ({ on: false }));
vi.mock('electron', () => ({
  BrowserWindow: class {
    constructor() {
      const w = {
        setAlwaysOnTop: vi.fn(), setOpacity: vi.fn(), focus: vi.fn(), setBounds: vi.fn(), moveTop: vi.fn(), on: vi.fn(), loadFile: vi.fn(),
        isDestroyed: () => false, isVisible: vi.fn(() => false), showInactive: vi.fn(), show: vi.fn(), destroy: vi.fn(),
        webContents: { on: vi.fn(), send: vi.fn(), isCrashed: () => crashed.on },
      };
      made.push(w);
      return w;
    }
  },
  screen: {
    getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
    getDisplayNearestPoint: (p: { x: number }) => ({ workArea: p.x > 1920 ? { x: 1920, y: 0, width: 2560, height: 1400 } : { x: 0, y: 0, width: 1920, height: 1040 } }),
  },
}));
const { overlayWindow, WINDOW, KEEP_MS } = await import('../../src/main/overlay.js');

// Owner 2026-12-22 «البحث عن لعبة ... حارس يرجع الf7 يدوي وخل لها صلاحية تكتب فوق الشاشة».
describe('the F7 guard button', () => {
  beforeEach(() => { made.length = 0; crashed.on = false; });
  it('shows F7 as the window on the game\'s screen, at the top level, visible and focused', () => {
    const o = overlayWindow('.');
    o.rescue({ x: 1920, y: 0, width: 2560, height: 1440 });
    const w = made[0] as unknown as { setOpacity: ReturnType<typeof vi.fn>; setAlwaysOnTop: ReturnType<typeof vi.fn>; show: ReturnType<typeof vi.fn>; focus: ReturnType<typeof vi.fn>; setBounds: ReturnType<typeof vi.fn>; webContents: { send: ReturnType<typeof vi.fn> } };
    expect(w.setOpacity).toHaveBeenCalledWith(1);   // a card read that left it see-through is undone
    expect(w.setAlwaysOnTop).toHaveBeenLastCalledWith(true, 'screen-saver');
    expect(w.show).toHaveBeenCalled();
    expect(w.focus).toHaveBeenCalled();
    expect(w.setBounds.mock.calls.at(-1)![0]).toMatchObject({ x: 1920 + 20, ...WINDOW }); // the LEFT side of the game's screen (owner 2026-12-26)
    expect(w.webContents.send).toHaveBeenCalledWith('overlay:mini', false);
  });
  it('makes the window again when the old one crashed', () => {
    const o = overlayWindow('.');
    o.prepare();
    crashed.on = true;
    o.rescue(null);
    expect(made).toHaveLength(2);
    expect((made[0] as { destroy: ReturnType<typeof vi.fn> }).destroy).toHaveBeenCalled();
  });
  it('a shown F7 is put back on top every few seconds, but never while the card reader takes its picture', () => {
    vi.useFakeTimers();
    try {
      const o = overlayWindow('.');
      o.prepare();
      const w = made[0] as unknown as { isVisible: ReturnType<typeof vi.fn>; moveTop: ReturnType<typeof vi.fn>; setOpacity: ReturnType<typeof vi.fn> };
      vi.advanceTimersByTime(KEEP_MS);
      expect(w.moveTop).not.toHaveBeenCalled();   // hidden: left alone
      w.isVisible.mockReturnValue(true);
      vi.advanceTimersByTime(KEEP_MS);
      expect(w.moveTop).toHaveBeenCalledTimes(1);
      expect(w.setOpacity).toHaveBeenLastCalledWith(1);
      o.veil(true);
      vi.advanceTimersByTime(KEEP_MS);
      expect(w.moveTop).toHaveBeenCalledTimes(1);
      expect(w.setOpacity).toHaveBeenLastCalledWith(0);
    } finally { vi.useRealTimers(); }
  });
  it('a page that died is loaded again', () => {
    const o = overlayWindow('.');
    o.prepare();
    const w = made[0] as unknown as { loadFile: ReturnType<typeof vi.fn>; webContents: { on: ReturnType<typeof vi.fn> } };
    const gone = w.webContents.on.mock.calls.find(([e]) => e === 'render-process-gone')![1] as () => void;
    gone();
    expect(w.loadFile).toHaveBeenCalledTimes(2);
  });
});
