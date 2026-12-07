**Don’t ship.**

- **P2** [src/main/cardReader.ts:412](src/main/cardReader.ts:412) — The GDI retry now clips the card band to a single display. If a windowed game spans two monitors, cards on the other monitor can be dropped. The previous GDI pass copied the full band. Clip against the virtual desktop bounds to preserve that coverage.
- **P3** [src/main/cardReader.ts:258](src/main/cardReader.ts:258) — A `win: null` response triggers the second lookup on the same worker. Timeouts and worker exits reopen it, but a helper whose `Add-Type` failed stays alive, so the second lookup repeats that failure. OCR can still proceed through the fallback.

Static review only. I didn’t rerun the suite or the Windows live check.