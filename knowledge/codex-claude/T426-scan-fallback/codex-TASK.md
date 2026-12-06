# Codex review of T426 (read-only): card scan reads no text in the owner's games

Evidence (2026-12-06): the installed app's scans logged "read found no cards: 0 lines, 0 words, ~310 ms" in two games. At the same
moments a separate Electron process running the same cardReader pipeline read the cards (37 lines). In that process Chromium's DXGI
duplication fails ("Failed to initialize DxgiAdapterDuplicator on adapter 1") and falls back to a ~1 s GDI capture. Two monitors
(2560x1440 primary, a 1440x2560 portrait at -1440,-580), game borderless at 2560x1440. A GDI screen copy from PowerShell read game text.

Change (change.diff in this folder; files src/main/cardReader.ts, src/main/main.ts, tests/main/cardReader.test.ts): if the Electron
picture reads no text, keep that picture at userData/last-empty-scan.png, then read the same band again with the OCR helper taking
the picture itself (System.Drawing CopyFromScreen under per-monitor DPI awareness, coordinates from screen.dipToScreenRect).

Check, blunt, one line each, with file:line:
1. Bugs: the PowerShell helper (inside String.raw: try/catch/finally, Add-Type once, Bitmap.Clone bounds, disposal, DPI context),
   the tab protocol, the deadline, the band/layout math in screen pixels vs the first path (matchCards uses layout), veil timing.
2. Multi-monitor and scaling: negative coordinates, a display scale other than 100%, the game on the second screen.
3. Failure paths: second way throws -> empty first read is returned; can anything hang, leak a process or leave F7 hidden?
4. Privacy: the kept PNG (game band only, local). Anything to change?
Verdict line: OK to move into the repo / fix first (list). Under 60 lines. Change no file.
