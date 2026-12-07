# Codex review 5: T427 after round 4 (read-only)

Your round-4 review is `knowledge/codex-claude/T427-card-stat-items/codex-review-4.md`. Read the README section "Codex review 4 ... and
the fixes" and the results after it, then `app.patch` (diff against HEAD d146f4d), `stat-items.mjs`, `make-data.mjs`, `test-3.mjs`, and
the non-holder files `report-a-3d-nonholders.json`, `report-b-3d-nonholders.json`.

The three shipped defects of round 3 (repro.mjs) stay deferred to a separate task, as you agreed in round 4.

Check:
1. Each round-4 finding: fixed, partly fixed, or still open?
2. The cleanup's keep rule and the canonical pins: any input where the patch now loses an active counter or a card's item that d146f4d
   kept, or ends with two clashing items that d146f4d did not? Give the input.
3. Crit: ITEM_CRIT as the crit tag, tags for every shop item, the conversion valued within the headroom, the source in the wanted stats.
   Any card or line now wrong? Ten largest w again.
4. The non-holder changes in the 3d files: classify their causes; any regression?
5. test-3.mjs: the displayed-id mapping and the full emit hash.

Format: P1 / P2 / P3 with file:line and a one-line fix; "no findings" for a clean point. Change no file. Ship / don't ship at the top.
