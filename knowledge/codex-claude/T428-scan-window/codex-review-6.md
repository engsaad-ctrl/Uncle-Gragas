Don't ship.

- **P2** `src/main/cardReader.ts:399–403` gates the GDI retry on the first lookup. If that lookup fails before the overlay has a cached rect, the retry exits without asking again. If there is a cached rect, the retry uses it without checking whether the window moved. On the owner’s PC, where Electron capture has returned zero lines while GDI worked, either path can lose a scan that a fresh lookup would recover.

I found no additional scan blockers in the C# interop, PowerShell quoting, or `continue` through `finally`. `git diff --check` passed. I did not rerun the suite or the live capture.