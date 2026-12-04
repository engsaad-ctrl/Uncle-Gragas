// T404 (owner 2026-12-04): read the cards on offer from a screenshot of the game's screen with Windows' own text
// reader (Windows.Media.Ocr, built into Windows 10/11). Only the screen's picture is taken, the way a screenshot is;
// the game's files and memory are never touched. The reader stays open so each read takes a fraction of a second.

import { desktopCapturer, screen } from 'electron';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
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
[Console]::Out.WriteLine('{"ready":true}'); [Console]::Out.Flush()
while ($null -ne ($req = [Console]::In.ReadLine())) {
  $fields = $req.Split([char]9)
  $id = [long]$fields[0]; $scale = [double]$fields[1]
  $sw = [Diagnostics.Stopwatch]::StartNew()
  try {
    $lines = for ($i = 2; $i -lt $fields.Length; $i += 2) {
      $top = [double]$fields[$i] * $scale
      $memory = [IO.MemoryStream]::new([Convert]::FromBase64String($fields[$i + 1]))
      $stream = $null; $bitmap = $null
      try {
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
        $memory.Dispose()
      }
    }
    $out = [ordered]@{ id = $id; ms = $sw.ElapsedMilliseconds; lines = @($lines) }
  } catch { $out = [ordered]@{ id = $id; ms = $sw.ElapsedMilliseconds; error = $_.Exception.Message; lines = @() } }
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

export interface CardRead { lines: OcrLine[]; layout: CardLayout; ms: { capture: number; ocr: number; total: number } }

const CLOSED = 'توقّف قارئ النص في ويندوز. أعد المحاولة.';
const UNREADABLE = 'صورة اللعبة سوداء أو غير متاحة. جرّب وضع النافذة بلا حدود.';
const CAPTURE = 'تعذّر تصوير شاشة اللعبة. أعد المحاولة.';
const MISSING_LANGUAGE = 'ثبّت ميزة التعرّف على النص للغة الإنجليزية (الولايات المتحدة) في إعدادات ويندوز.';
type Strip = { y: number; png: string };
type Response = { ms?: number; id?: number; ready?: boolean; language?: string; lines?: OcrLine[]; error?: string };

export function ocrWorker(launch: () => ChildProcessWithoutNullStreams, startupMs = 4000, readMs = 2500) {
  let current: ReturnType<typeof connect> | undefined;
  let nextId = 0;
  let closed = false;

  function connect() {
    const child = launch();
    let buffer = '';
    let pending: { accept: (value: Response) => boolean; resolve: (value: Response) => void; reject: (err: Error) => void } | undefined;
    let failure: Error | undefined;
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
    return { child, ready, receive, stop };
  }

  return {
    warm() {
      if (closed) throw new Error(CLOSED);
      return (current ??= connect()).ready;
    },
    async read(scale: number, strips: Strip[]): Promise<{ lines: OcrLine[]; engineMs: number }> {
      if (closed) throw new Error(CLOSED);
      const worker = current ??= connect();
      await worker.ready;
      const id = ++nextId;
      const response = worker.receive((r) => r.id === id, readMs, 'انتهت مهلة قراءة البطاقات. أعد المحاولة.');
      const message = [id, scale, ...strips.flatMap(({ y, png }) => [y, png])].join('\t');
      worker.child.stdin.write(message + '\n', (err) => {
        if (err) worker.stop();
      });
      const out = await response;
      if (out.error || !Array.isArray(out.lines)) {
        worker.stop();
        throw new Error('تعذّر على ويندوز قراءة صورة البطاقات. أعد المحاولة.');
      }
      return { lines: out.lines, engineMs: out.ms ?? 0 };
    },
    close() {
      closed = true;
      current?.stop();
    },
  };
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

export function cardReader() {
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
        const sources = await captureWithVeil(veil, async () => {
          await new Promise((resolve) => setTimeout(resolve, 40));
          return desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
        });
        const source = sources.find((s) => s.display_id === String(display.id));
        if (!source) throw new Error(CAPTURE);
        const shot = source.thumbnail;
        if (shot.isEmpty()) throw new Error(UNREADABLE);
        const pixels = shot.getSize();
        const area = game ?? display.bounds;
        const band = bandRect(area, display.bounds, pixels);
        if (!band.width || !band.height) throw new Error(CAPTURE);
        const image = shot.crop(band);
        const sample = image.resize({ width: Math.min(64, band.width), height: Math.min(36, band.height) });
        if (blackFrame(sample.toBitmap())) throw new Error(UNREADABLE);
        const gameHeight = area.height * pixels.height / display.bounds.height;
        const strips = stripPlan(band.height, gameHeight).map(({ y, h }) => ({
          y, png: image.crop({ x: 0, y, width: band.width, height: h }).toPNG().toString('base64'),
        }));
        const capture = Date.now() - t0;
        await opened;
        const t1 = Date.now();
        const scale = Number(readScale(gameHeight).toFixed(2));
        const { lines } = await worker.read(scale, strips);
        const layout = {
          gameHeight: gameHeight * scale,
          top: (band.y - (area.y - display.bounds.y) * pixels.height / display.bounds.height) * scale,
          centerX: ((area.x - display.bounds.x + area.width / 2) * pixels.width / display.bounds.width - band.x) * scale,
        };
        return { lines, layout, ms: { capture, ocr: Date.now() - t1, total: Date.now() - t0 } };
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
