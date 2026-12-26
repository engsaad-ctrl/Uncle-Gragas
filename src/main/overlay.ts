// The small window shown over the game with a hotkey: the augments of the champion picked in champ select.
// It is an ordinary always-on-top window (like Discord's or a browser's): nothing reads or touches the game.
// Works over the game in Borderless/Windowed mode; exclusive fullscreen draws over every other window.
// T403 (owner 2026-12-04 «اجعلها يمكن تصغيرها لتكون شريط صغير لا يغطي الشاشة»، «الشاشة المكبرة ازلها اكتف بالشاشة الصغيرة والشريط»):
// two sizes only, the side window and a small data-free button; the large centred window is gone.

import { BrowserWindow, screen } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Rect } from './gameWindow.js';

/** The small button's size; it shows no data, only «اقرأ» (T404 mini read) and the way back to the window. */
export const MINI = { width: 150, height: 44 };
/** The side window (the old "normal" size). */
export const WINDOW = { width: 400, height: 620 };
/** How often a shown F7 is put back on top (owner 2026-12-22). */
export const KEEP_MS = 4000;

type Point = { x: number; y: number };
type Area = { x: number; y: number; width: number; height: number };

/** Where each size goes on the screen's work area: both at the LEFT side (owner 2026-12-26 «خلي صفحة f7 تفتح على اليسار على طول الكبيرة والصغيرة»).
 *  The window 20 px from the left edge, 70 px down; the button at the left edge too, at the height he last dragged it to when that height is still
 *  on this screen, else near the top (clear of the game's score at the top right). Before: the window opened at the right side and the button wherever it was dragged. */
export function overlayBounds(mini: boolean, workArea: Area, miniAt?: Point): Area {
  if (mini) {
    const inside = !!miniAt && miniAt.y >= workArea.y && miniAt.y + MINI.height <= workArea.y + workArea.height;
    return { x: workArea.x + 14, y: inside ? miniAt!.y : workArea.y + 10, ...MINI };
  }
  return { x: workArea.x + 20, y: workArea.y + 70, ...WINDOW };
}

export function overlayWindow(root: string, dataDir?: string) {
  let win: BrowserWindow | undefined;
  let mini = false;
  /** The game's window while it is open: F7 opens on its screen. */
  let game: Rect | null = null;
  // The button's spot is remembered on this machine (it can be dragged anywhere).
  const spotFile = dataDir ? join(dataDir, 'overlay-mini.json') : undefined;
  let miniAt: Point | undefined;
  try {
    if (spotFile) { const p = JSON.parse(readFileSync(spotFile, 'utf8')) as Point; if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) miniAt = { x: p.x, y: p.y }; }
  } catch {
    // no spot yet: the corner
  }
  // Windows can drop the level across hide/show while still reporting it, and then the game stays in front:
  // turning it off first makes the call really happen.
  const onTop = (w: BrowserWindow) => {
    w.setAlwaysOnTop(false);
    w.setAlwaysOnTop(true, 'screen-saver');
  };
  // On the game's screen while its window is known; before that, on the MAIN screen (owner 2026-12-26 «خلها تشتغل على الشاشة الرئيسية اللي فيها
  // اللعبة مو الثانوية»: it opened on the screen the mouse was on, his second one). The mouse's screen is no longer used.
  const place = (w: BrowserWindow) => {
    const area = game ? screen.getDisplayNearestPoint({ x: game.x + game.width / 2, y: game.y + game.height / 2 }).workArea : screen.getPrimaryDisplay().workArea;
    w.setBounds(overlayBounds(mini, area, miniAt));
  };
  const create = () => {
    const w = new BrowserWindow({
      width: WINDOW.width,
      height: WINDOW.height,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      show: false,
      title: 'Uncle Gragas',
      webPreferences: { preload: join(root, 'static/preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    });
    w.setAlwaysOnTop(true, 'screen-saver'); // above a borderless game window
    // Clicking back into the game can push the window behind it while it still counts as visible; F7 would
    // then "hide" an already hidden window and need a second press. Keep it on top whenever it loses focus.
    w.on('blur', () => {
      if (!w.isVisible()) return;
      onTop(w);
      w.moveTop();
    });
    // The button was dragged: remember the spot.
    w.on('moved', () => {
      if (!mini) return;
      const b = w.getBounds();
      miniAt = { x: b.x, y: b.y };
      try {
        if (spotFile) writeFileSync(spotFile, JSON.stringify(miniAt));
      } catch {
        // not remembered this time; harmless
      }
    });
    // With backgroundThrottling off the page's own Page Visibility stays 'visible' while hidden: the window's real state goes to it (T038).
    const visibility = () => w.webContents.send('overlay:visible', w.isVisible());
    w.on('show', visibility);
    w.on('hide', visibility);
    w.webContents.on('did-finish-load', () => { visibility(); w.webContents.send('overlay:mini', mini); });
    void w.loadFile(join(root, 'static/overlay.html'));
    w.on('closed', () => (win = undefined));
    // Owner 2026-12-22 «شاشة f7 تختفي تماما والبرنامج مايحس بشي»: a see-through window whose page died draws nothing while it still counts
    // as open. The page is loaded again at once; the window keeps its place and size.
    w.webContents.on('render-process-gone', () => { if (!w.isDestroyed()) void w.loadFile(join(root, 'static/overlay.html')); });
    return w;
  };
  /** True while the card reader's picture is taken (F7 see-through on purpose). */
  let veiled = false;
  // The same request: Windows can put F7 under the game without telling (no blur when it never had the focus, as when the loading screen
  // opened it). While F7 is shown, every 4 s it is made visible and put back on top; never during a card read.
  const keeper = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible() || veiled) return;
    win.setOpacity(1);
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  }, KEEP_MS);
  keeper.unref?.();
  /** Switch between the button and the window; the window reads the current champion again when it opens. */
  const setMini = (w: BrowserWindow, on: boolean) => {
    mini = on;
    w.webContents.send('overlay:mini', mini);
    if (!mini) w.webContents.send('overlay:show');
    if (!w.isVisible()) return;
    place(w);
    onTop(w);
    if (mini) w.blur(); // the button never keeps the keyboard from the game
    else { w.moveTop(); w.focus(); }
  };

  return {
    /** Loaded hidden at start so the hotkey shows it at once. */
    prepare() {
      win ??= create();
    },
    /** F7: hidden -> the window; the window -> the small button; the button -> the window. ✕ hides it all. */
    toggle(tab?: string) {
      win ??= create();
      if (win.isVisible()) return setMini(win, !mini);
      mini = false;
      win.webContents.send('overlay:mini', false);
      win.webContents.send('overlay:show', tab); // refresh for the current champion
      place(win);
      win.show();
      onTop(win);
      win.moveTop();
      win.focus();
    },
    hide() {
      win?.hide();
    },
    /** Shows the window on a tab without hiding it when already open (the loading screen opens it on the teams). */
    show(tab: string) {
      win ??= create();
      win.webContents.send('overlay:show', tab);
      if (win.isVisible()) return;
      mini = false;
      win.webContents.send('overlay:mini', false);
      place(win);
      win.showInactive(); // the game keeps the focus: F7 or Esc hides it
      onTop(win);
    },
    /** The champion, mode and match changed: the page reads its data again only for that (T037). */
    notify(state: unknown) {
      win?.webContents.send('overlay:state', state);
    },
    setGame(rect: Rect | null) {
      game = rect;
      if (rect && win?.isVisible()) place(win);
    },
    /** The page's own buttons: ⤡ in the window, ⤢ on the small button. */
    setMini(on: boolean) {
      if (win) setMini(win, on);
    },
    /** T404 mini read: a card marked from the app's cards page; an open F7 shows it held at once (Codex review 9). */
    picks(snap: unknown) {
      win?.webContents.send('overlay:picks', snap);
    },
    /** T404 mini read (owner 2026-12-04 «اذا قريت البطاقات الشاشة f7 ماتتحدث عشان اختار منها»): the round read on the small button;
     *  an open F7 puts its cards in its offer, so he can pick there too. */
    round(r: unknown) {
      win?.webContents.send('cards:round', r);
    },
    /** T404: the game's window while it is known, so the card reader takes its picture of that screen. */
    gameRect() {
      return game;
    },
    /** Owner 2026-12-22 «البحث عن لعبة»: the manual guard for an F7 that closed and does not come back. A window that is gone or crashed is
     *  made again, a see-through one is made visible, and it opens as the window on the game's screen, at the top level, with the focus. */
    rescue(rect: Rect | null) {
      if (rect) game = rect;
      if (win && (win.isDestroyed() || win.webContents.isCrashed())) {
        try { win.destroy(); } catch { /* already gone */ }
        win = undefined;
      }
      win ??= create();
      mini = false;
      win.webContents.send('overlay:mini', false);
      win.webContents.send('overlay:show');
      win.setOpacity(1);
      place(win);
      win.show();
      onTop(win);
      win.moveTop();
      win.focus();
    },
    /** T404: F7 turned see-through for the instant the card reader takes its picture, so it never covers a card. */
    veil(on: boolean) {
      veiled = on;
      if (win && !win.isDestroyed()) win.setOpacity(on ? 0 : 1);
    },
  };
}
