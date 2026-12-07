**Don’t ship.**

- **P2** `src/main/cardReader.ts:335–336, 374–376` — When `win` finds no eligible window because the game was minimized or closed, the cached rectangle still qualifies. An empty OCR result can then save whatever desktop content replaced the game to `last-empty-scan.png`. Distinguish a successful lookup with no window from a lookup failure, and require a fresh window match before saving the image.
- **P3** `src/main/cardReader.ts:114–121, 354–355` — A valid window mostly off-screen can still produce a one-pixel crop after clipping. The capture rejects only zero dimensions.

Both round-2 fixes are present. The synchronous delegate lifetime, DPI context restoration, `ClientToScreen` origin mapping, PowerShell quoting, and `continue` through `finally` look sound. A failed `win` request lets OCR reconnect. `git diff --check` passed. I did not rerun the suite or live check.