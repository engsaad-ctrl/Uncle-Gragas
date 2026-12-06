- Startup — Screen-copy code loads before `ready` on the normal path, within the 8-second startup deadline. The reported cold load is about 3 seconds.
- Strip validation — The helper rejects odd field counts and strips that extend outside the bitmap.
- Request header — Incomplete headers can still be accepted. The in-process sender always supplies the ID and scale, so this is non-blocking.
- F7 restoration — A throwing acknowledgement callback is caught, and `finally` retries showing F7.
- Logging — “Screen copy tried” describes the fallback attempt without claiming a second picture was captured.
- Owner-PC check — Reported screen-copy reads took 391–621 ms, with the picture in hand in 23–87 ms.
- Monitor clipping — Non-blocking for the stated single-monitor setup. `GetClientRect` supplies the client bounds. A straddling window remains outside that assumption.
- Worker shutdown — Non-blocking. The existing `stop()` requests termination without confirming process exit.
- Kept PNG — Non-blocking. The owner requested one local game-band PNG, overwritten on the next qualifying empty read.
- Scaled second monitor — Non-blocking. Negative-origin mixed-DPI capture remains unverified, and the fallback runs only when the first path yields no text or fails.

**Verdict — OK to move into the repo.** Read-only review of the diff and reported live results. No files changed.