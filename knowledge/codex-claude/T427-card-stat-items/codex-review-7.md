**Ship.** All round-6 findings are fixed, and I found no new shipping blocker.

### P1

- **Item retention and no-stat-card output — no findings.** The `adaptItems` call preserves the locks after cleanup and adds no stat swaps without a stat card. [src/app/augmentTree.ts:705](knowledge/codex-claude/T427-card-stat-items/app.patch:70)

### P2

- **Usable open stat — fixed, no findings.** The round-6 capped-crit case now keeps Voltaic Cyclosword with zero swaps. [src/app/statItems.ts:94](knowledge/codex-claude/T427-card-stat-items/app.patch:176)
- **Joint conversion cap — fixed, no findings.** Both conversions share one cap. The round-6 case now swaps Guinsoo’s Rageblade for Statikk Shiv. [src/app/statItems.ts:67](knowledge/codex-claude/T427-card-stat-items/app.patch:149)

### P3

- **Two-boots rule — fixed, no findings.** The stat pass preserves both boots in the round-6 case. [src/app/statItems.ts:105](knowledge/codex-claude/T427-card-stat-items/app.patch:187)
- **Replay reporting — fixed, no findings.** Part A reports 11,220 core changes plus 41 boots-only changes. Part B reports 10,861 plus 27. The harness compares ordered item lists for non-holders and reports 0 changes out of 20,000 per part. Both parts pass the −1 percentage-point gate with reported differences of +0.726 and +0.572 points. All three patched emit hashes match both reports. [test-3.mjs:44](knowledge/codex-claude/T427-card-stat-items/test-3.mjs:44) · [Part A](knowledge/codex-claude/T427-card-stat-items/report-a-3f.json) · [Part B](knowledge/codex-claude/T427-card-stat-items/report-b-3f.json)

`git apply --check` passed against `d146f4d`. I reran the three round-6 cases in memory through both `statItems` and `adaptItems`. The full replay was reviewed from the supplied reports. No files changed.