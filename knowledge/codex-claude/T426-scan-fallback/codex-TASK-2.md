# Codex re-review of T426 (read-only)

Read your codex-review.md in this folder, then change-2.diff (the current src/main/cardReader.ts, src/main/main.ts,
tests/main/cardReader.test.ts). For each point of your review say fixed / not fixed / not needed, one line, with file:line.
New since then: the helper loads the screen-copy code right after "ready" (not on the first scan), says {"shot":id} once it has the
picture so F7 shows again; the second way also runs when the first picture could not be taken; the picture is kept only for a known game
window; band and layout come from one screen rectangle. Live check on the owner's PC (this game, 2560x1440): screen copy read game text,
picture taken 24-83 ms after the request, 432-611 ms per read; the full read still reads on the first way.
Look for new bugs only in the changed lines. Verdict line: OK to move into the repo / fix first (list). Under 40 lines. Change no file.
