**Don’t ship.** The three round-3 repros return the same items on d146f4d and 3c, so deferring those exact defects is sound. The patch still creates a separate way to lose an active counter, and the stat pass misses crit from counters outside its candidate pool.

## P1

- **Alias-aware cleanup can drop an active counter before the stat lock.** With `me = { damage: 'physical', frontline: false }`, `enemy = { tanks: 0, cc: 0, magic: 3 }`, no requirements, and the line `[Berserker's Greaves, Bloodthirster, Seraph's Embrace, Infinity Edge, Death's Dance, Maw of Malmortius]`, d146f4d keeps Maw. The patch recognizes Seraph’s as a Lifeline item and replaces Maw with Black Cleaver. The Lifeline conflict is real, but the earlier slot wins even when the later item is the active counter. **Fix:** Give active counters priority over unrequired items when resolving alias clashes in cleanup. [Patched `augmentTree.ts:722`](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/app.patch:159>)

## P2

- **Canonical presence and raw slot protection can lose a hard requirement.** For `[Sorcerer's Shoes, Luden's Echo, Zhonya's Hourglass, Rabadon's Deathcap, Stormsurge, Seraph's Embrace]` with hard requirements for Archangel’s Staff and then Infinity Edge, d146f4d returns both required items. The patch sees Seraph’s as satisfying Archangel’s, then overwrites Seraph’s with Infinity Edge. This is a confirmed `adaptItems` input repro. The replay did not establish that the overlay currently supplies that requirement pair. **Fix:** Canonicalize the pinned set and every replacement-slot lookup. [Patched `augmentTree.ts:655`](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/app.patch:94>)
- **The conversion cap misses crit from items outside `STAT_POOL`.** `CARD_CRIT_FROM` now enters the cap for both sides of a swap, but the item total comes from `ITEM_TAGS`. With Gauntlet, Infinity Edge, The Collector, and Mortal Reminder, the build already has 100% crit before AP. The pass sees 75% before AP because Mortal Reminder has no tag row. Yun Tal also has a zero crit tag where the app’s `ITEM_CRIT` lists 25%. **Fix:** Calculate the cap from the full build’s crit data, including inserted counters, and use those same values when clipping candidate crit. [Patched `statItems.ts:59`](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/app.patch:229>)
- **The AP conversion is gated in scoring and missing from candidate discovery.** A conversion-only source never enters `openNow` or the boot demand check. The scoring gate also zeros the whole conversion bonus when a candidate reaches 100%, so AP that fills the last bit of headroom can score worse than AP that leaves it unfilled. **Fix:** Include conversion sources in demand discovery and value only the crit each candidate adds within the remaining headroom. [Patched `statItems.ts:64`](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/app.patch:234>)
- **Quest-limited clash and boot clash:** no findings in the stat pass. Canonical duplicates still clash, the quest exception requires both items to be on its list, and boot candidates check the surviving line. I found no newly introduced incompatible pair in the tree-line probes.

## P3

- **Card generation:** The stable mechanics and note tie-breaks are fixed. State share is applied to conversion output, but a state-scoped `replace` still zeroes the source multiplier for every state. A priced conversion now needs a positive output to suppress fallback, but a zero-valued `crit_abilities` or `crit_dot` op still suppresses it. I found no emitted card affected by either remaining case. **Fix:** Weight source loss by state share and suppress fallback only when an op contributes a finite, positive crit weight. [stat-items.mjs](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/stat-items.mjs:61>)
- **3c non-holders:** no unexplained changes. A has zero. B’s sole row is Sona with `[2064, 3163, 1141, 1420]`. Both builds get Seraph’s Embrace from `winItems` and Banshee’s Veil from the enemy pass. The patch then blocks card `2064`’s soft Sterak’s Gage because Seraph’s canonicalizes to Archangel’s Staff in the Lifeline group. Dawncore stays. The soft-pick order plays no part in this row. [3c Part B non-holder report](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/report-b-3c-nonholders.json:1>)
- **Replay:** Boots-only by extracted names and eligibility by `CARD_STAT` or `CARD_CRIT_FROM` have no findings. I matched the old `augmentTree.js` hash and all three new hashes against both saved reports. Two fidelity gaps remain beyond requirement order. The replay sends historical IDs directly to `buildLine` and the learned item lookups, while the overlay uses the IDs of the displayed cards the player marks. The hash list also omits replay dependencies such as the tree, win-item, boot, and card-pair data. **Fix:** Map historical twins to displayed IDs before replay and hash the loaded dependency set. [test-3.mjs twin handling](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/test-3.mjs:23>) · [test-3.mjs emit hashes](<E:/Users/FoxOS_User/Desktop/Uncle-Gragas/knowledge/codex-claude/T427-card-stat-items/test-3.mjs:61>)

### Ten largest emitted `w` values

| Rank | Card | Stat | `w` |
|---:|---|---|---:|
| 1 | Protein Shake | MR | 1.0500 |
| 2 | Jeweled Gauntlet | Crit | 1.0000 |
| 3 | Mind to Matter | Mana | 0.9536 |
| 4 | Protein Shake | Armor | 0.9450 |
| 5 | No Mana, No Problem | Item mana | 0.7866 |
| 6 | Gift of the Drowned | HP | 0.5618 |
| 7= | Vulnerability | Crit | 0.5000 |
| 7= | Upgrade Infinity Edge | Crit | 0.5000 |
| 7= | Critical Missile | Crit | 0.5000 |
| 7= | Twin Fire | Crit | 0.5000 |

Big Shot also ties at `0.5000`. I checked the patch in memory and replayed the targeted cases. The external game-data cache denied access, so I used the saved A/B reports and the patch’s emitted table. No files changed.