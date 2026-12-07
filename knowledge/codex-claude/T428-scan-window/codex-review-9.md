Ship.

- **P3** `src/main/gameWindow.ts:36` ignores `EnumWindows` failure. A failed enumeration can look like a confirmed absence and suppress the known-rect fallback.
- **P3** `src/main/cardReader.ts:408,430` converts the first rect back from DIPs if the second lookup fails, even when the original pixel rect is available. The diagnostic also reports the first lookup when the GDI pass used a different rect.

I found no blocker in the delegate lifetime, DPI restoration, PowerShell quoting or `continue`, worker recovery, or multi-display clipping. This was a read-only review. I did not rerun the suite or live scan.