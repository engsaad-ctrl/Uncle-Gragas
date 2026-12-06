# Codex re-review 3 of T426 (read-only)

Read codex-review-2.md, then change-3.diff. Since round 2: the screen-copy code loads BEFORE "ready" (startup deadline 8 s); the
helper throws on an odd strip list or a strip outside the picture; a throwing F7 callback is caught and showing is retried in finally;
the log says "screen copy tried" instead of a picture count. Live on the owner's PC: screen copy 391-621 ms, picture in hand 23-87 ms.
Left as is, with reasons (say if any is a blocker): monitor clipping (the game window lies on one screen; GetClientRect gives it);
stop() not confirming the kill (unchanged older code); the kept PNG (the owner asked for it; local; game band only; overwritten);
scaled second-monitor check (not available on this PC today; the change only runs when the first way read nothing).
One line per item, then a verdict: OK to move into the repo / fix first (list). Under 25 lines. Change no file.
