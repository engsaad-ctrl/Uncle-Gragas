# Codex review 2: T427 card stat items, fixes and the app patch (read-only)

Your round-1 review is `knowledge/codex-claude/T427-card-stat-items/codex-review.md`. Read the README section "Codex review 1 ... and
the fixes" and "Results 2", then `stat-items.mjs` and `test.mjs` again.

The app change is `knowledge/codex-claude/T427-card-stat-items/app.patch` (a diff against the repo's HEAD d146f4d): new
`src/app/statItems.ts` (a line-for-line port of the prototype's statItems; a parity run over all 3,454 champion x card lines gave 0
differences), generated `src/ai/cardStatData.ts` (from `make-data.mjs`), the call at the end of `adaptItems` in
`src/app/augmentTree.ts` (locked = pinned, kept and every earlier swap's item; before `uniqueOnly`), `BOOT_KIND` moved to statItems.ts
and shared with `winBoots`, and `tests/app/statItems.test.ts`. 1598 tests pass, tsc clean.

Check:
1. Each round-1 P1/P2/P3 you raised: fixed, partly fixed, or still open? Say which "not fixed" items in the README are acceptable to ship.
2. The signed pull (`demandOf`): mult product per stat, `replace`, conversion output after its multipliers, crit ops by `extra`, the
   condition-word half, twins with the most ops. Any card now wrong? Give the 10 largest w again.
3. The new swap search (best over open stats x free slots, only-source protection, usable crit, first non-boot item, locked).
4. The app port and the adaptItems call: anything the prototype test did not cover (enemy counters given, alt line, unique groups after
   `uniqueOnly`, Arabic `why` text shown as `${why} ${in} بدل ${out}.`)? Any import cycle?
5. test.mjs: does the re-run match the declaration (changed non-boot sets, boots apart, locked as the app)?

Format: P1 / P2 / P3 with file:line and a one-line fix; "no findings" for a clean point. Change no file. Ship / don't ship at the top.
