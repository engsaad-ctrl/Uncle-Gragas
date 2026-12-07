**Don’t ship.** The stat pass can recommend an item for crit when the build has zero crit headroom, and it can misrank swaps when two cards convert AP into crit.

## P1

- **No findings on item retention.** The post-cleanup locks preserve active counters, canonical names of card-required items, kept soft items, earlier picks and boots weighed by `winBoots`. [src/app/augmentTree.ts:705](knowledge/codex-claude/T427-card-stat-items/app.patch:70)
- **No findings on no-stat-card output.** With no held `CARD_STAT` or `CARD_CRIT_FROM` row, the item order and swap records are identical to d146f4d. [src/app/statItems.ts:54](knowledge/codex-claude/T427-card-stat-items/app.patch:136)

## P2

- **A swap can be admitted for crit that contributes zero.** Use `[Profane Hydra, Voltaic Cyclosword, Zhonya’s Hourglass, Blackfire Torch, Void Staff]`, physical non-frontline, no enemy or item requirements, and `win: { held: [1048, 2009, 1328] }`. The baseline keeps Voltaic Cyclosword. The patch replaces it with Infinity Edge and cites crit, although the other items and cards already supply about 101.6% crit. **Fix.** Require a positive increase in the usable amount of the wanted stat before scoring a candidate. [src/app/statItems.ts:89](knowledge/codex-claude/T427-card-stat-items/app.patch:171)
- **Two conversions can undercount shared crit headroom.** Each conversion subtracts the other’s full contribution before claiming room, so both can receive zero credit with room still available. With `[Malignance, Guinsoo’s Rageblade, Infinity Edge, Horizon Focus, Archangel’s Staff]` and held `[1048, 2009, 1026, 1195]`, the patch picks Archangel’s Staff → Lich Bane. Capping the conversions jointly picks Guinsoo’s Rageblade → Statikk Shiv. **Fix.** Compute the incremental conversion crit jointly, cap it once against the remaining headroom, and value the portion that fits. [src/app/statItems.ts:66](knowledge/codex-claude/T427-card-stat-items/app.patch:148)

## P3

- **The boots search can introduce a different incompatible pair on an already-invalid two-boots input.** With `[Boots, Boots of Swiftness, Bloodthirster, Infinity Edge]`, physical non-frontline, no enemy or item requirements, and `win: { held: [1026, 1195, 1225] }`, the patch replaces Boots with Gluttonous Greaves and leaves Boots of Swiftness. The modeled canonical and unique-group checks otherwise have **no findings**. **Fix.** Reject a boot candidate if another boot remains in the line. [src/app/statItems.ts:103](knowledge/codex-claude/T427-card-stat-items/app.patch:185)
- **The 3e summary blurs two separate counts.** A had 11,221 core changes **plus** 41 boots-only changes. B had 10,861 **plus** 27. The non-holder check also compares only canonical core sets, so its zero counts do not independently verify full output equality. **Fix.** Report the counts separately and compare ordered item arrays for non-holders. [README.md:137](knowledge/codex-claude/T427-card-stat-items/README.md:137) · [test-3.mjs:44](knowledge/codex-claude/T427-card-stat-items/test-3.mjs:44)

Both 3e reports pass the stated point-estimate gate, and all three new per-file emit hashes match the patch. I did not rerun the full replay. No files changed.