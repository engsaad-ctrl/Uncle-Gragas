# Codex task T439: find strong card pairs our filters missed (owner 2026-12-12 «راجعها مع كوديكس ممكن يكون فيه ازواج قويه ومالاحظناها»)

Read-only. Do not modify files. Do not run heavy scripts (the game file is not in the repo).

## Context
- RESULTS.md (this folder): the declared method and results. pairs3.mjs = the finder (copy of ../T431-strong-builds/pairs.mjs, only
  the split changed). Finder rules on TRAIN games: per champion, card pairs with 60+ holders, shrunk team-fair win >= +4 points, the
  two cards share a linking theme (card-mechanics.json gives/uses, LINK list in pairs3.mjs), not an AP card with an AD card, not both
  cards in one published build, above the champion's existing builds, at most 2 per champion sharing at most 1 card.
- The 333 found pairs passed on FRESH games (+4.78 [3.31, 6.17] over current builds on part b).
- near-miss-train.json: 28,112 TRAIN pairs that won +4 or more (shrunk) but were dropped by one filter, with "why":
  holders 30-59 (15,201), no shared theme (8,539), over the 2-per-champion cap or shares a card (4,368), AP card + AD card (4).
  Fields: c = champion id, cards = card ids, names, n = holders, win = shrunk team-fair win (points), existing = the champion's
  existing builds' holders (points).
- Card texts: ../../tree-improve-2026-12-05/card-texts.json; card themes: ../../tree-improve-2026-12-05/card-mechanics.json;
  link lessons: ../../link-mechanisms.md; champion kits: ../../tree-trial/kit-sheets/<id>.md. Champion names by id:
  %APPDATA%/LOL_helper/cdragon/default/champion-summary.json (ids under 10000).

## Questions
1. Method: any flaw in pairs3.mjs or the test that makes the +4.78 untrustworthy, or that hides strong pairs? (P1/P2/P3 with file:line)
2. Which filters most likely drop real strong pairs? Propose at most 3 concrete rule changes (for example a theme missing from LINK, a
   wrong theme in card-mechanics.json, or a higher per-champion cap), each one testable as a rule on TRAIN.
3. From near-miss-train.json, pick up to 60 pairs (prefer n >= 100) that you judge to be a REAL synergy from the card texts and the
   champion's kit (say the mechanism in one short line). Do not pick by the win number alone.

## Output (to the -o answer file)
First the findings and rule proposals in plain text, then one fenced ```json block with
{"rules":[{"name":"...","change":"...","why":"..."}],"pairs":[{"c":<id>,"cards":[<id>,<id>],"names":["",""],"why":"..."}]}
End with "Verdict: Pass" (method sound) or "Verdict: Fix".
