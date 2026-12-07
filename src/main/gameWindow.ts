// Where the game's window is, so F7 opens on the game's screen with two monitors, wherever the mouse is. Only the
// window's position is asked of Windows; the game itself is not touched.

import { execFile } from 'node:child_process';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** C# for PowerShell's Add-Type: the largest visible, not minimised window of the given processes, as its client area in screen
 *  pixels ("left top right bottom", per-monitor DPI), or "" when there is none. Owner 2026-12-06: the process's "main window" was
 *  once a 1 x 1 window while the game's screen was open, and every scan of that match read nothing; the game's screen is the
 *  largest window it has. No single quote may appear here (it goes inside a PowerShell single-quoted string). */
/** Smaller than any screen the game runs at: not the game's screen (a window still opening, a helper window). */
export const MIN_GAME = { width: 640, height: 360 };

/** C# for PowerShell's Add-Type: the largest visible, not minimised window of the given processes with at least the game's smallest
 *  size, as its client area in screen pixels ("left top right bottom", per-monitor DPI), "" when there is none, null when Windows'
 *  pixels could not be asked for. Owner 2026-12-06:
 *  the process's "main window" was once a 1 x 1 window while the game's screen was open, and every scan of that match read nothing;
 *  the game's screen is the largest window it has. No single quote may appear here (it goes inside a PowerShell single-quoted string). */
export const GAME_WINDOW_CS = 'using System;using System.Runtime.InteropServices;public class ObjectGameWin{'
  + 'public struct R{public int L,T,E,B;}public struct P{public int X,Y;}public delegate bool EnumProc(IntPtr h,IntPtr p);'
  + '[DllImport("user32.dll")]static extern bool EnumWindows(EnumProc f,IntPtr p);'
  + '[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);'
  + '[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);'
  + '[DllImport("user32.dll")]static extern bool IsIconic(IntPtr h);'
  + '[DllImport("user32.dll")]static extern bool GetClientRect(IntPtr h,out R r);'
  + '[DllImport("user32.dll")]static extern bool ClientToScreen(IntPtr h,ref P p);'
  + '[DllImport("user32.dll")]static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);'
  + 'public static string Find(int[] pids){'
  + 'IntPtr previous=SetThreadDpiAwarenessContext(new IntPtr(-4));if(previous==IntPtr.Zero)return null;long best=0;string found="";'
  + 'try{if(!EnumWindows(delegate(IntPtr h,IntPtr p){uint pid;GetWindowThreadProcessId(h,out pid);'
  + 'if(Array.IndexOf(pids,(int)pid)<0||!IsWindowVisible(h)||IsIconic(h))return true;'
  + 'R r;if(!GetClientRect(h,out r))return true;int w=r.E-r.L,t=r.B-r.T;'
  + `if(w<${MIN_GAME.width}||t<${MIN_GAME.height})return true;`
  + 'P o=new P();if(!ClientToScreen(h,ref o))return true;'
  + 'long a=(long)w*t;if(a>best){best=a;found=o.X+" "+o.Y+" "+(o.X+w)+" "+(o.Y+t);}return true;},IntPtr.Zero))return null;}'
  + 'finally{SetThreadDpiAwarenessContext(previous);}return found;}}';

/** PowerShell: the game's processes' ids, then the largest window (the helper in cardReader.ts uses the same lines). */
export const FIND_GAME_PS = `@(Get-Process 'League of Legends' -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })`;

const SCRIPT = `
$pids = ${FIND_GAME_PS}
if (-not $pids.Count) { exit }
Add-Type -TypeDefinition '${GAME_WINDOW_CS}'
[ObjectGameWin]::Find([int[]]$pids)
`;

/** "left top right bottom"; null for anything else, or a window with no real size (minimised, still opening). */
export function parseRect(text: string): Rect | null {
  const m = /^(-?\d+) (-?\d+) (-?\d+) (-?\d+)$/.exec(text.trim());
  if (!m) return null;
  const [l, t, r, b] = m.slice(1).map(Number);
  // Windows reports a minimised window far off screen.
  if (r - l < MIN_GAME.width || b - t < MIN_GAME.height || l <= -32000) return null;
  return { x: l, y: t, width: r - l, height: b - t };
}

/** The game's window, or null when it isn't open yet or Windows won't say. */
export const gameWindowRect = () =>
  new Promise<Rect | null>((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 8000 }, (err, stdout) => resolve(err ? null : parseRect(stdout)));
  });
