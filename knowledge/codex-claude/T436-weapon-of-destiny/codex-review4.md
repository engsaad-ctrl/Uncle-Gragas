- **P2 `src/renderer/overlay.ts:1173`** The late gate counts held legendaries but discards their identities. If the player already bought Runaan’s Hurricane and the current plan shows `Kraken Slayer → The Collector → Runaan’s Hurricane`, the gate opens and the patch displays Runaan’s second. The live recommendation has put an already-owned item in the slot it is supposed to help the player buy. Use the held legendary’s identity when applying the late rule, and preserve it in the first slot when it is present in the shown build.

The shared ordering works relative to the normal display order. Stacking and mana-mage promotions run first. Runaan’s has priority over Infinity Edge, the selected item stays put if it is already second among non-boots, and boots retain their positions. The champion and tree planners have no inventory input, so that display-order behavior fits those callers. The overlay preserves the first-card gate and stops the late rule at two held legendaries.

`git apply --check` passed against `0acc72c`. I relied on the reported typecheck and 1,622 passing tests.

Verdict: Fix