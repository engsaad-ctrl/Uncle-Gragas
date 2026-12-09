# Review task 4 (re-review of review 3 answers, before release)

Read-only. Read codex-review3.md (your Verdict: Fix) and the RESULTS.md section "Codex review 3 (codex-review3.md, Verdict: Fix) and
answers", plus الدروس-المستفادة.md lessons 14-16. No code changed after review 3: the answers keep the measured behaviour and fix the
wording (new lines can be shown: 0.00 / 0.75 / 1.41 / 2.13% of players after 0/1/2/4 cards, alternate 3.4-3.7%; old lines' strength
moves; owner saw part-b numbers; parser and add-missing notes; target hints left as is).

The release is the run-6 candidate (RESULTS.md "Stage 2 result, part b"): src/ai/augmentTreesData.ts, targetPairsData.ts,
lineStrengthData.ts regenerated (lineStrength refit --fit=all, then strength-newlines.mjs). The swap-reversed.mjs section at the end of
RESULTS.md is NOT part of this release (its test is still running).

Question: are the answers and the corrected wording accurate, and is anything left that must be fixed before release?
Findings as P1/P2/P3 with file:line, then "Verdict: Pass" or "Verdict: Fix".
