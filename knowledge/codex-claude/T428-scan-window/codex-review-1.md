Ship

- **P2 · `src/main/main.ts:119`** — `followGame()` checks the phase after awaiting Windows, but lacks the epoch guard used by mini and F7. A pending lookup can install stale bounds after a disconnect and re-entry. Capture the epoch when starting the poll and check it before setting the rect.
- **P3 · `src/main/gameWindow.ts:38`** — The shared filter closes the 1×1 path, including F7. If a real client area falls below either threshold, OCR falls back to the display at the cursor and the overlay loses game-based placement. `cards:read` consumes the cached rect without retrying on a miss (`src/main/main.ts:311`). Mini retries for the next scan, with `game` correctly in scope.
- **P3 · `src/main/cardReader.ts:104`** — The diagnosis fits both capture paths, which use the same game bounds. A 1×1 crop alone cannot prove the original rect was 1×1 because scaling and clipping also affect crop size.

Typecheck and parser boundary assertions passed. Live Windows overlay placement was unverified.