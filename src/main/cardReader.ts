// T404 (owner 2026-12-04): read the cards on offer from a screenshot of the game's screen with Windows' own text
// reader (Windows.Media.Ocr, built into Windows 10/11). Only the screen's picture is taken, the way a screenshot is;
// the game's files and memory are never touched. The reader stays open so each read takes a fraction of a second.

import { desktopCapturer, screen } from 'electron';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import type { Rect } from './gameWindow.js';
import { withDeadline, type OcrLine, type CardLayout } from '../app/cardRead.js';

/** Windows PowerShell 5.1 script: one tab-separated line per read on stdin with an id, scale and PNGs with each strip's
 *  top in band pixels, one JSON line per read on stdout with every strip's words placed in the band (scaled pixels).
 *  A scale above 1 enlarges the picture before reading: small names on a small screen read better larger.
 *  Strips because Windows' reader finds almost nothing on a whole game screen (real frame 2026-12-04: three letters) but every name on a
 *  strip a third of it high. */
export const HELPER = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' })[0]
function Wait-Op($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US'))
if ($null -eq $engine) {
  [Console]::Out.WriteLine('{"ready":false,"language":"en-US"}'); [Console]::Out.Flush(); exit
}
# The screen-copy code (2.2 s to load on the owner's PC) loads before "ready", while the match starts, so no scan waits for it.
try {
  Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class ObjectScanDpi{[DllImport("user32.dll")]public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);}'
  Add-Type -AssemblyName System.Drawing
} catch { }
[Console]::Out.WriteLine('{"ready":true}'); [Console]::Out.Flush()
while ($null -ne ($req = [Console]::In.ReadLine())) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $id = 0; $screen = $null; $start = 2
  try {
    $fields = $req.Split([char]9)
    $id = [long]$fields[0]; $scale = [double]$fields[1]
    # "gdi:x,y,w,h" (screen pixels): this helper takes the band's picture itself with Windows' plain screen copy, says {"shot":id}
    # once it has it (so F7 shows again), then reads strips given as top and height. Owner 2026-12-06: Electron's picture read no
    # text in his games while this copy did.
    if ($fields.Length -gt 2 -and $fields[2].StartsWith('gdi:')) {
      if (-not ('ObjectScanDpi' -as [type])) {
        Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class ObjectScanDpi{[DllImport("user32.dll")]public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);}'
        Add-Type -AssemblyName System.Drawing
      }
      $r = @($fields[2].Substring(4).Split(',') | ForEach-Object { [int]$_ })
      if ($r.Length -ne 4 -or $r[2] -le 0 -or $r[3] -le 0) { throw 'bad rect' }
      $previous = [ObjectScanDpi]::SetThreadDpiAwarenessContext([IntPtr](-4))
      if ($previous -eq [IntPtr]::Zero) { throw 'no per-monitor DPI context' }
      $g = $null
      try {
        $screen = [Drawing.Bitmap]::new($r[2], $r[3])
        $g = [Drawing.Graphics]::FromImage($screen); $g.CopyFromScreen($r[0], $r[1], 0, 0, $screen.Size)
      } finally {
        if ($null -ne $g) { $g.Dispose() }
        [void][ObjectScanDpi]::SetThreadDpiAwarenessContext($previous)
      }
      [Console]::Out.WriteLine('{"shot":' + $id + '}'); [Console]::Out.Flush()
      $start = 3
    }
    if ((($fields.Length - $start) % 2) -ne 0) { throw 'bad strips' }
    $lines = for ($i = $start; $i + 1 -lt $fields.Length; $i += 2) {
      $top = [double]$fields[$i] * $scale
      $memory = $null; $stream = $null; $bitmap = $null; $crop = $null
      try {
        if ($null -ne $screen) {
          $y0 = [int]$fields[$i]; $h0 = [int]$fields[$i + 1]
          if ($y0 -lt 0 -or $h0 -le 0 -or $y0 + $h0 -gt $screen.Height) { throw 'bad strip' }
          $crop = $screen.Clone([Drawing.Rectangle]::new(0, $y0, $screen.Width, $h0), $screen.PixelFormat)
          $memory = [IO.MemoryStream]::new(); $crop.Save($memory, [Drawing.Imaging.ImageFormat]::Png); $memory.Position = 0
        } else { $memory = [IO.MemoryStream]::new([Convert]::FromBase64String($fields[$i + 1])) }
        $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($memory)
        $decoder = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        if ($scale -gt 1.01) {
          $tf = [Windows.Graphics.Imaging.BitmapTransform]::new(); $tf.ScaledWidth = [uint32]($decoder.PixelWidth * $scale); $tf.ScaledHeight = [uint32]($decoder.PixelHeight * $scale); $tf.InterpolationMode = [Windows.Graphics.Imaging.BitmapInterpolationMode]::Fant
          $bitmap = Wait-Op ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied, $tf, [Windows.Graphics.Imaging.ExifOrientationMode]::IgnoreExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])
        } else { $bitmap = Wait-Op ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]) }
        $result = Wait-Op ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        foreach ($l in $result.Lines) {
          $words = foreach ($w in $l.Words) { $b = $w.BoundingRect; [ordered]@{ t = $w.Text; x = [int]$b.X; y = [int]($b.Y + $top); w = [int]$b.Width; h = [int]$b.Height } }
          [ordered]@{ words = @($words) }
        }
      } finally {
        if ($null -ne $bitmap) { $bitmap.Dispose() }
        if ($null -ne $stream) { $stream.Dispose() }
        if ($null -ne $memory) { $memory.Dispose() }
        if ($null -ne $crop) { $crop.Dispose() }
      }
    }
    $out = [ordered]@{ id = $id; ms = $sw.ElapsedMilliseconds; lines = @($lines) }
  } catch { $out = [ordered]@{ id = $id; ms = $sw.ElapsedMilliseconds; error = $_.Exception.Message; lines = @() } }
  finally { if ($null -ne $screen) { $screen.Dispose() } }
  [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress -Depth 5)); [Console]::Out.Flush()
}
`;

/** The part of the game's picture that holds the offered cards: the middle band, wide enough for eight side by side. */
export const CARD_BAND = { left: 0.03, top: 0.1, right: 0.97, bottom: 0.85 };

/** The band in the screenshot's own pixels, for the game's window (or the whole screen) at that screenshot's scale. */
export function bandRect(area: Rect, display: Rect, pixels: { width: number; height: number }): Rect {
  const sx = pixels.width / display.width, sy = pixels.height / display.height;
  const left = Math.round((area.x - display.x + area.width * CARD_BAND.left) * sx);
  const x = Math.max(0, left);
  const y = Math.max(0, Math.round((area.y - display.y + area.height * CARD_BAND.top) * sy));
  const right = Math.min(pixels.width, left + Math.round(area.width * (CARD_BAND.right - CARD_BAND.left) * sx));
  const bottom = Math.min(pixels.height, Math.round((area.y - display.y + area.height * CARD_BAND.bottom) * sy));
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/** The strips the band is read in (band pixels): each about a third of the game's height, overlapping by a tenth, so a name always sits
 *  whole in one (a two-line name is 60 px at 1080). */
export function stripPlan(bandHeight: number, gameHeight: number): { y: number; h: number }[] {
  if (bandHeight <= 0 || gameHeight <= 0) return [];
  const h = Math.min(bandHeight, Math.max(1, Math.round(gameHeight * 0.35)));
  const step = Math.min(h, Math.max(1, Math.round(gameHeight * 0.25)));
  const out: { y: number; h: number }[] = [];
  for (let y = 0; ; y += step) {
    if (y + h >= bandHeight) { out.push({ y: bandHeight - h, h }); break; }
    out.push({ y, h });
  }
  return out;
}

/** How much to enlarge the picture for a game this many pixels high: names are read as if on a 1440-high screen, never smaller. */
export const readScale = (gameHeight: number) => Math.min(2, Math.max(1, 1440 / gameHeight));

export interface CardRead { lines: OcrLine[]; layout: CardLayout; attempts: number; kept: boolean; ms: { capture: number; ocr: number; total: number } }

const CLOSED = 'توقّف قارئ النص في ويندوز. أعد المحاولة.';
const UNREADABLE = 'صورة اللعبة سوداء أو غير متاحة. جرّب وضع النافذة بلا حدود.';
const CAPTURE = 'تعذّر تصوير شاشة اللعبة. أعد المحاولة.';
const MISSING_LANGUAGE = 'ثبّت ميزة التعرّف على النص للغة الإنجليزية (الولايات المتحدة) في إعدادات ويندوز.';
type Strip = { y: number; png: string };
type Response = { ms?: number; id?: number; ready?: boolean; language?: string; lines?: OcrLine[]; error?: string; shot?: number };

// startupMs: the reader and the screen-copy code load before "ready" (about 3 s on the owner's PC, 2026-12-06).
export function ocrWorker(launch: () => ChildProcessWithoutNullStreams, startupMs = 8000, readMs = 2500) {
  let current: ReturnType<typeof connect> | undefined;
  let nextId = 0;
  let closed = false;

  function connect() {
    const child = launch();
    let buffer = '';
    let pending: { accept: (value: Response) => boolean; resolve: (value: Response) => void; reject: (err: Error) => void } | undefined;
    let failure: Error | undefined;
    /** The helper's {"shot":id}: its own screen copy is taken (the picture is in hand, F7 may show again). */
    let shot: ((id: number) => void) | undefined;
    const stop = (err = new Error(CLOSED)) => {
      if (failure) return;
      failure = err;
      if (current?.child === child) current = undefined;
      pending?.reject(err);
      pending = undefined;
      child.kill();
    };
    const receive = (accept: (value: Response) => boolean, ms: number, message: string) =>
      withDeadline(new Promise<Response>((resolve, reject) => {
        if (failure) { reject(failure); return; }
        pending = { accept, resolve, reject };
      }), ms, message).catch((err: Error) => {
        stop(err);
        throw err;
      });

    child.stderr.resume();
    child.on('exit', () => stop());
    child.on('error', () => stop());
    child.stdin.on('error', () => stop());
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      if (failure) return;
      buffer += chunk;
      let newline: number;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).replace(/[\u0000-\u001f]/g, '').trim();
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith('{')) continue;
        let value: Response;
        try { value = JSON.parse(line) as Response; }
        catch { stop(); return; }
        if (value.shot !== undefined) { try { shot?.(value.shot); } catch { /* showing F7 again is retried when the read ends */ } continue; }
        if (pending?.accept(value)) {
          const request = pending;
          pending = undefined;
          request.resolve(value);
        }
      }
      if (buffer.length > 1024 * 1024) stop();
    });
    const ready = receive((r) => r.ready !== undefined, startupMs, 'تأخر تشغيل قارئ النص في ويندوز. أعد المحاولة.')
      .then((r) => {
        if (r.ready) return;
        const err = new Error(r.language === 'en-US' ? MISSING_LANGUAGE : CLOSED);
        stop(err);
        throw err;
      });
    void ready.catch(() => undefined);
    return { child, ready, receive, stop, onShot: (fn: ((id: number) => void) | undefined) => { shot = fn; } };
  }

  return {
    warm() {
      if (closed) throw new Error(CLOSED);
      return (current ??= connect()).ready;
    },
    read(scale: number, strips: Strip[]): Promise<{ lines: OcrLine[]; engineMs: number }> {
      return send([scale, ...strips.flatMap(({ y, png }) => [y, png])]);
    },
    /** The helper takes the picture itself (Windows' screen copy) of `rect` in screen pixels, then reads its strips (band pixels). */
    /** `rect` must be whole pixels and `plan` made for its height; `taken` runs once the helper has the picture. */
    readScreen(scale: number, rect: Rect, plan: { y: number; h: number }[], taken?: () => void): Promise<{ lines: OcrLine[]; engineMs: number }> {
      // More time: the screen-copy code may still be loading (2.2 s on the owner's PC, 2026-12-06).
      return send([scale, `gdi:${[rect.x, rect.y, rect.width, rect.height].join(',')}`, ...plan.flatMap(({ y, h }) => [y, h])], readMs + 3500, taken);
    },
    close() {
      closed = true;
      current?.stop();
    },
  };

  async function send(parts: (string | number)[], ms = readMs, taken?: () => void): Promise<{ lines: OcrLine[]; engineMs: number }> {
    {
      // Fields are tab-separated: no part may hold a tab or a line break.
      if (closed) throw new Error(CLOSED);
      const worker = current ??= connect();
      await worker.ready;
      const id = ++nextId;
      worker.onShot(taken ? (got) => { if (got === id) taken(); } : undefined);
      const response = worker.receive((r) => r.id === id, ms, 'انتهت مهلة قراءة البطاقات. أعد المحاولة.');
      const message = [id, ...parts].join('\t');
      worker.child.stdin.write(message + '\n', (err) => {
        if (err) worker.stop();
      });
      const out = await response.finally(() => worker.onShot(undefined));
      if (out.error || !Array.isArray(out.lines)) {
        worker.stop();
        throw new Error('تعذّر على ويندوز قراءة صورة البطاقات. أعد المحاولة.');
      }
      return { lines: out.lines, engineMs: out.ms ?? 0 };
    }
  }
}

export function blackFrame(bitmap: Buffer): boolean {
  // Sample BGRA pixels across the band. Alpha is irrelevant to a black capture.
  const step = Math.max(1, Math.floor(bitmap.length / (4 * 1024))) * 4;
  for (let i = 0; i + 2 < bitmap.length; i += step) {
    if (bitmap[i] > 12 || bitmap[i + 1] > 12 || bitmap[i + 2] > 12) return false;
  }
  return true;
}

export async function captureWithVeil<T>(veil: (on: boolean) => void, capture: () => Promise<T>, ms = 1500): Promise<T> {
  try {
    veil(true);
    return await withDeadline(capture(), ms, CAPTURE);
  } finally {
    veil(false);
  }
}

type Pass = { lines: OcrLine[]; layout: CardLayout };
/** Owner 2026-12-06 «نعم، طبّقه» (scans in his games read no text at all, ~300 ms, while a separate reader read the same screen): when
 *  the first picture reads no text (or could not be taken), the band is read again a moment later from Windows' plain screen copy. An
 *  empty first picture is kept on this machine (`keep` says whether it was). If the second way fails or reads nothing too, the first
 *  outcome stands: its empty read ("no cards", as before) or its own error. */
export async function readWithRetry(first: () => Promise<Pass & { keep(): boolean }>, second: () => Promise<Pass>,
  wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))): Promise<Pass & { attempts: number; kept: boolean }> {
  let a: (Pass & { keep(): boolean }) | undefined, failed: unknown;
  try { a = await first(); } catch (err) { failed = err; }
  if (a?.lines.length) return { lines: a.lines, layout: a.layout, attempts: 1, kept: false };
  const kept = a ? a.keep() : false;
  await wait(150);
  try { const b = await second(); if (b.lines.length || a) return { ...b, attempts: 2, kept }; } catch { /* the first outcome stands */ }
  if (a) return { lines: a.lines, layout: a.layout, attempts: 2, kept };
  throw failed;
}

export function cardReader(emptyPicture?: string) {
  const worker = ocrWorker(() => spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(HELPER, 'utf16le').toString('base64'),
  ], { windowsHide: true }));
  let reading = false;

  return {
    warm() {
      if (process.platform === 'win32') void Promise.resolve().then(() => worker.warm()).catch(() => undefined);
    },
    async read(game: Rect | null, veil: (on: boolean) => void): Promise<CardRead> {
      if (process.platform !== 'win32') throw new Error('قراءة البطاقات تعمل على ويندوز فقط');
      if (reading) throw new Error('جاري قراءة البطاقات، انتظر لحظة.');
      reading = true;
      const t0 = Date.now();
      try {
        const opened = worker.warm();
        const at = game ? { x: game.x + game.width / 2, y: game.y + game.height / 2 } : screen.getCursorScreenPoint();
        const display = game ? screen.getDisplayMatching(game) : screen.getDisplayNearestPoint(at);
        const size = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
        const area = game ?? display.bounds;
        let capture = 0, ocrMs = 0;
        const first = async () => {
          const c0 = Date.now();
          const sources = await captureWithVeil(veil, async () => {
            await new Promise((resolve) => setTimeout(resolve, 40));
            return desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
          });
          const source = sources.find((s) => s.display_id === String(display.id));
          if (!source) throw new Error(CAPTURE);
          const shot = source.thumbnail;
          if (shot.isEmpty()) throw new Error(UNREADABLE);
          const pixels = shot.getSize();
          const band = bandRect(area, display.bounds, pixels);
          if (!band.width || !band.height) throw new Error(CAPTURE);
          const image = shot.crop(band);
          const sample = image.resize({ width: Math.min(64, band.width), height: Math.min(36, band.height) });
          if (blackFrame(sample.toBitmap())) throw new Error(UNREADABLE);
          const gameHeight = area.height * pixels.height / display.bounds.height;
          const strips = stripPlan(band.height, gameHeight).map(({ y, h }) => ({
            y, png: image.crop({ x: 0, y, width: band.width, height: h }).toPNG().toString('base64'),
          }));
          capture += Date.now() - c0;
          const scale = Number(readScale(gameHeight).toFixed(2));
          await opened;
          const o0 = Date.now();
          const { lines } = await worker.read(scale, strips);
          ocrMs += Date.now() - o0;
          const layout = {
            gameHeight: gameHeight * scale,
            top: (band.y - (area.y - display.bounds.y) * pixels.height / display.bounds.height) * scale,
            centerX: ((area.x - display.bounds.x + area.width / 2) * pixels.width / display.bounds.width - band.x) * scale,
          };
          // Kept only for a known game window (never a whole screen that may show other windows); overwritten by the next empty read.
          const keep = () => {
            if (!emptyPicture || !game) return false;
            try { writeFileSync(emptyPicture, image.toPNG()); return true; } catch { return false; }
          };
          return { lines, layout, keep };
        };
        // The same band in screen pixels, read by the helper's own screen copy. Only for a known game window: band and layout both come
        // from the game's own screen rectangle (Codex review: one conversion, so a second screen's scale cannot skew them).
        const second = async () => {
          if (!game) throw new Error(CAPTURE);
          const g = screen.dipToScreenRect(null, game);
          const band = bandRect(g, g, { width: g.width, height: g.height });
          const rect = { x: g.x + band.x, y: g.y + band.y, width: band.width, height: band.height };
          if (!rect.width || !rect.height) throw new Error(CAPTURE);
          const scale = Number(readScale(g.height).toFixed(2));
          const o0 = Date.now();
          let shown = false;
          const show = () => { if (!shown) { veil(false); shown = true; } };
          try {
            veil(true);
            await new Promise((resolve) => setTimeout(resolve, 40));
            const { lines } = await worker.readScreen(scale, rect, stripPlan(rect.height, g.height), show);
            return { lines, layout: { gameHeight: g.height * scale, top: band.y * scale, centerX: (g.width / 2 - band.x) * scale } };
          } finally { show(); ocrMs += Date.now() - o0; }
        };
        const { lines, layout, attempts, kept } = await readWithRetry(first, second);
        return { lines, layout, attempts, kept, ms: { capture, ocr: ocrMs, total: Date.now() - t0 } };
      } catch (err) {
        // Native errors often contain an English stack or implementation detail.
        if (err instanceof Error && /[\u0600-\u06ff]/.test(err.message)) throw err;
        throw new Error(CAPTURE);
      } finally {
        reading = false;
      }
    },
    close: () => worker.close(),
  };
}
