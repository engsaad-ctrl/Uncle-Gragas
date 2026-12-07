**Don’t ship.** The round-4 repros are fixed, but the cleanup can still drop a counter or a required item that d146f4d kept. It can also leave a new incompatible pair. The three deferred `repro.mjs` defects remain outside this verdict.

## P1

- **Cleanup keep rule partly fixed.** The original Seraph’s Embrace + Maw repro now keeps Maw. A newly inserted Maw can still overwrite a canonical pin in the swap-relocation pass before `keep` runs. Use `[Berserker’s Greaves, Bloodthirster, Seraph’s Embrace, Infinity Edge, Death’s Dance, Phantom Dancer]`, physical non-frontline, `{ tanks: 0, cc: 0, magic: 3 }`, and a hard Archangel’s Staff requirement. d146f4d returns Archangel’s Staff and Seraph’s Embrace. The patch returns neither. **Fix.** Apply protection when relocating swaps as well as when choosing fillers. [app.patch:164](knowledge/codex-claude/T427-card-stat-items/app.patch:164)
- **The patch can lose an active counter.** With the same champion profile, enemy counts, and hard requirement, use `[Berserker’s Greaves, Winter’s Approach, Void Staff, Bloodletter’s Curse, Archangel’s Staff, Maw of Malmortius]`. d146f4d keeps Maw. The patch keeps Archangel’s and replaces Maw with Spear of Shojin. These are direct `adaptItems` inputs. The current overlay’s card tags do not supply the hard Archangel’s requirement used here. **Fix.** Define an explicit priority for conflicts between hard requirements and active counters, and preserve the counter whenever a compatible requirement choice is available. [app.patch:175](knowledge/codex-claude/T427-card-stat-items/app.patch:175)

## P2

- **New incompatible pair after cleanup.** With the same profile, enemy counts, and hard requirement, use `[Berserker’s Greaves, Diadem of Songs, Edge of Night, Winter’s Approach, Serylda’s Grudge, Archangel’s Staff]`. Both builds insert Maw over Serylda’s. When cleanup reaches Archangel’s, its first conflict is Winter’s Approach. The patch fills that earlier slot and advances, leaving **Maw + Archangel’s** in the Lifeline group. d146f4d fills Archangel’s slot and returns a clash-free line. **Fix.** Recheck the survivor against every remaining item after filling an earlier slot, using the same priority for each conflict. [app.patch:172](knowledge/codex-claude/T427-card-stat-items/app.patch:172)
- **Canonical slot pins fixed.** The round-4 Archangel’s/Infinity Edge repro now keeps Seraph’s and inserts Infinity Edge. The hard, counter, and soft replacement-slot searches all use canonical pins. The cleanup defects above occur after those searches. [app.patch:92](knowledge/codex-claude/T427-card-stat-items/app.patch:92)
- **Crit cap fixed for the round-4 repros.** The 134 emitted tag rows cover every `ITEM_KIND` and `ITEM_CRIT` entry. Mortal Reminder counts, and Yun Tal’s raw zero is overridden by `ITEM_CRIT`’s 25%. Rite Of Ruin and The Golden Spatula take their crit from the generated tags because the app table has no entries for them. Gauntlet and Zealot’s emitted conversion rates match their mechanics, and scoring credits the portion that fits. **No findings** on the emitted rates or the stat pass’s quest and boot clash checks. [app.patch:226](knowledge/codex-claude/T427-card-stat-items/app.patch:226)
- **Conversion-source discovery partly fixed.** AP enters `wanted()` below 100% crit, but it cannot open a core slot on the emitted lines. With no AP, `off()` excludes it. With AP, a non-boot item already supplies it, since no emitted boots give AP. This affects Jeweled Gauntlet and the capped crit portion of Zealot. Their conversion can still change the score of a candidate admitted for another stat. **Fix.** Let a conversion nominate a same-kind candidate that increases its source on an eligible line, while retaining the damage-kind and headroom checks. [app.patch:259](knowledge/codex-claude/T427-card-stat-items/app.patch:259)

## P3

- **Card generation partly fixed.** Mechanics and note tie-breaks remain stable. Zero-valued crit ops now allow fallback. A non-finite positive value can still suppress fallback even though `add()` rejects it. A single state-scoped replacement now removes the correct share, but replacements in both states multiply the surviving shares and leave 25% of the source when they should leave zero. I found no emitted card affected by either edge case. **Fix.** Apply source removal once per distinct state and suppress fallback only for finite, positive contributions. [stat-items.mjs:62](knowledge/codex-claude/T427-card-stat-items/stat-items.mjs:62) · [stat-items.mjs:69](knowledge/codex-claude/T427-card-stat-items/stat-items.mjs:69)
- **3d non-holders — no findings.** I reproduced all six rows. Four Viego rows keep active anti-heal by filling inactive Lord Dominik’s Regards instead of Mortal Reminder. Rengar keeps card `2140`’s required Ravenous Hydra and fills Profane Hydra’s slot. Sona’s soft Sterak’s suggestion is blocked by Seraph’s canonical Lifeline group, leaving Dawncore. None comes from stat scoring. [Part A](knowledge/codex-claude/T427-card-stat-items/report-a-3d-nonholders.json:1) · [Part B](knowledge/codex-claude/T427-card-stat-items/report-b-3d-nonholders.json:1)
- **Replay — displayed-ID mapping and emit coverage fixed.** The replay maps game twins to `a.id` and deduplicates before the tree and learned lookups. Boots-only counting and stat eligibility still have **no findings**. The separate requirement-order difference remains: the overlay filters its displayed card list, while replay walks game acquisition order. **Fix.** Build `neededItems` inputs by filtering the displayed list in overlay order. Both reports record aggregate hashes `b729ce373384d44d` and `c60db82e7ea2edf4`. I reproduced all four per-file digests in memory. The original full emit directories were unavailable, so I could verify aggregate hash coverage from the code but could not independently match those two values. [test-3.mjs:25](knowledge/codex-claude/T427-card-stat-items/test-3.mjs:25) · [test-3.mjs:36](knowledge/codex-claude/T427-card-stat-items/test-3.mjs:36) · [test-3.mjs:63](knowledge/codex-claude/T427-card-stat-items/test-3.mjs:63)

### Ten largest emitted `w` values

| Card | Stat | `w` |
|---|---|---:|
| Protein Shake | MR | 1.0500 |
| Jeweled Gauntlet | Crit | 1.0000 |
| Mind to Matter | Mana | 0.9536 |
| Protein Shake | Armor | 0.9450 |
| No Mana, No Problem | Mana | 0.7866 |
| Gift of the Drowned | HP | 0.5618 |
| Vulnerability | Crit | 0.5000 |
| Upgrade Infinity Edge | Crit | 0.5000 |
| Critical Missile | Crit | 0.5000 |
| Twin Fire | Crit | 0.5000 |

Big Shot also ties at `0.5000`. The game-data cache denied read access, so the item coverage and rankings above come from the emitted patch tables. No files changed.