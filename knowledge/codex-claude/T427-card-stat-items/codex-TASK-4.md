# Codex review 4: T427 after round 3 (read-only)

Your round-3 review is `knowledge/codex-claude/T427-card-stat-items/codex-review-3.md`. Read the README sections "Codex review 3 ... and
the fixes", "Results 3b", "Decision after Results 3b" and the results after it. Then `app.patch` (diff against HEAD d146f4d),
`stat-items.mjs` (cardDemand, cardCrit, cardCritFrom, ITEM_BASE feed `src/ai/cardStatData.ts` through `make-data.mjs`), `test-3.mjs`,
`repro.mjs` and the non-holder files `report-a-3c-nonholders.json`, `report-b-3c-nonholders.json`.

The decision: your three round-3 repros reproduce on the shipped build d146f4d (repro.mjs), so they are defects of the shipped
`adaptItems`; fixing them moved about 4% of all players' lines and erased the measured gain (Results 3b). They go to a separate task with
its own declared test. T427 keeps the round-2 `adaptItems` (plus the soft-pick order fix) and the round-3 changes inside the stat pass.

Check:
1. Is the decision sound: does T427 as patched make any of those shipped defects worse, or add a new path to an incompatible build or a
   lost counter / card item? Give a concrete line and input if so.
2. Round-3 items that act inside the stat pass: quest-limited clash, boots clash, CARD_CRIT_FROM in the cap and the AP pull under 100%,
   state share for conversions, the positive-contribution crit fallback, stable tie-breaks. Fixed or open? Any card now wrong? Ten
   largest w again.
3. The non-holder changes in the 3c files: classify their causes. Anything not explained by the alias-aware presence and the soft order?
4. test-3.mjs: boots-only by names, emit hashes, eligibility (CARD_STAT or CARD_CRIT_FROM). Anything unfaithful to the overlay beyond the
   documented requirement order?

Format: P1 / P2 / P3 with file:line and a one-line fix; "no findings" for a clean point. Change no file. Ship / don't ship at the top.
