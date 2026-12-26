import { describe, expect, it, vi } from 'vitest';
const win = vi.hoisted(() => ({
  setAlwaysOnTop: vi.fn(), setOpacity: vi.fn(), setIgnoreMouseEvents: vi.fn(), focus: vi.fn(),
  setBounds: vi.fn(), moveTop: vi.fn(), on: vi.fn(), loadFile: vi.fn(), isDestroyed: () => false,
  isVisible: vi.fn(), showInactive: vi.fn(), show: vi.fn(),
  webContents: { on: vi.fn(), send: vi.fn() },
}));
vi.mock('electron', () => ({
  BrowserWindow: class { constructor() { return win; } },
  screen: {
    getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
    getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
  },
}));
const { MINI, WINDOW, overlayBounds, overlayWindow } = await import('../../src/main/overlay.js');

// T403 (owner 2026-12-04): F7 has two sizes, the side window and a small data-free button; no large window.
describe('F7 sizes (T403)', () => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 };
  it('the window keeps the old side size and opens at the LEFT side (owner 2026-12-26)', () => {
    expect(overlayBounds(false, area)).toEqual({ x: 20, y: 70, ...WINDOW });
    expect(overlayBounds(false, { x: 1920, y: 0, width: 1280, height: 1000 })).toEqual({ x: 1940, y: 70, ...WINDOW }); // another screen: its left side
    expect(WINDOW.width).toBeLessThan(area.width / 3); // never the large centred window
  });
  it('the button goes to the left edge, at the height he dragged it to while that height is on this screen', () => {
    expect(overlayBounds(true, area)).toEqual({ x: 14, y: 10, ...MINI });
    expect(overlayBounds(true, area, { x: 900, y: 500 })).toEqual({ x: 14, y: 500, ...MINI }); // his height, the left edge
    expect(overlayBounds(true, area, { x: 1900, y: 1200 })).toEqual({ x: 14, y: 10, ...MINI }); // off this screen: back near the top
    expect(overlayBounds(true, { x: 1920, y: 0, width: 1280, height: 1000 }, { x: 900, y: 500 })).toEqual({ x: 1934, y: 500, ...MINI }); // another screen
  });
});

// F7 keeps its T403 opening (shown and focused); the card read's veil only changes opacity.
it('veils F7 for the card read without changing focus, visibility or mouse input', () => {
  const overlay = overlayWindow('.');
  overlay.toggle();
  win.show.mockClear(); win.focus.mockClear(); win.showInactive.mockClear();
  overlay.veil(true);
  overlay.veil(false);
  expect(win.setOpacity.mock.calls).toEqual([[0], [1]]);
  expect(win.show).not.toHaveBeenCalled();
  expect(win.showInactive).not.toHaveBeenCalled();
  expect(win.focus).not.toHaveBeenCalled();
  expect(win.setIgnoreMouseEvents).not.toHaveBeenCalled();
});
