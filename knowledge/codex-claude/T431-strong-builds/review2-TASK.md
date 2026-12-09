# Review task 2 (T431 sources 2-3 + creator claims)

Read-only review. Write findings as P1/P2/P3 with file:line and a verdict line "Verdict: Pass" or "Verdict: Fix".

Files:
1. knowledge/codex-claude/T431-strong-builds/find-strong.mjs — source 2 (pairs from top-10% damage-per-gold players, even ids).
2. knowledge/codex-claude/T431-strong-builds/RESULTS.md — sections "Source 2" and "Source 3" (declared method, then result).
3. knowledge/creator-claims/claims-test.mjs — tests creator statements on all2 games (team-fair residual, two id halves).
4. knowledge/creator-claims/summarize.mjs — dedupe and per-creator counts.
5. knowledge/الدروس-المستفادة.md section 2 — do the written lessons match the numbers in claims-tested.jsonl / RESULTS.md?

Questions:
- Any leak of the test halves (odd ids, part a/b) into choosing source 2 or source 3 candidates?
- claims-test.mjs: are the verdict rules, the champion/card/item name matching (12-09 fix: champion ids < 10000), and the
  comparison groups right for each claim type? Any claim type whose test does not measure what the claim says?
- Are any lesson sentences stronger than the numbers allow?
