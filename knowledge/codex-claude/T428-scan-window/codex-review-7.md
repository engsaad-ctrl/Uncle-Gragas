Don’t ship.

- **P2** [src/main/cardReader.ts:320](/src/main/cardReader.ts:320) skips GDI whenever the first pass returns any OCR text. If the initial lookup misses and the mouse is on another monitor, text from that monitor can suppress the fresh `win` lookup. Card matching runs afterward, so the scan can report zero cards even when the retry would have found the game.

When GDI runs, the three lookup outcomes are handled as intended. `git diff --check` passed. I didn’t rerun the suite or live capture.