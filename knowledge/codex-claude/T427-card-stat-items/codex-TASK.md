# Codex review: T427 card stat items (read-only)

Read `knowledge/codex-claude/T427-card-stat-items/README.md` (the rule, the preview, the declared no-loss check and its results), then
`stat-items.mjs` and `test.mjs` in the same folder. The rule is meant to go into the app after `adaptItems` in
`src/app/augmentTree.ts` (read `adaptItems`, `winItems`, `winBoots` there). Item tags come from
`knowledge/codex-claude/T416-free-build/compose.mjs` (`itemTags`). Card numbers: `src/ai/cardMathData.ts`.

Owner's intent: item suggestions follow the stat a held card grows with, by logic (any stat), not by match statistics. No item or card
names in the rule.

Check:
1. cardDemand: are the magnitudes right? Units of each convert ratio (crit and attack speed as fractions, move speed and AP as points),
   the gold table, `replace` conversions, multipliers, the twin-id lookup, the skip of fountain/out-of-combat cards. Any card whose
   stat is read wrongly or whose pull is far too big or small? List the 10 largest w values with your verdict.
2. statItems: open stats, the slot chosen, same-kind and unique-group checks, LINE_KEEP, the boots kind rule, the damage-kind guard.
   Any path where it can produce an illogical line (a tank item on a carry, a lost core item, two items of one unique group)?
3. test.mjs: does it measure what the README declares? Part split, grouping, bootstrap, "changed" players only. Any bias?
4. Look at 10 changed lines (run `node knowledge/codex-claude/T427-card-stat-items/examples.mjs` and `breadth.mjs` if you can; they
   only read files) and judge each swap.

Format: P1 / P2 / P3 with file:line and a one-line fix; "no findings" for a clean point. Change no file.
