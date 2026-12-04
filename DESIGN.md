# DESIGN.md — Uncle Gragas: midnight transit diagram

Owner's choice on 2026-12-02: «خريطة المترو». The app reads like a metro map at night. Build lines are coloured routes, cards are stations, and the next pick is the next stop. This file supersedes the old splash-art and random-theme look. No background images, no random themes, no glass, and no gold card borders.

## Thesis
Each page shows where the build is going, which card moves it along, and why, in one Arabic line. Everything else is one tap away.

## Tokens (`static/styles.css` `:root`)
| Token | Value | Use |
|---|---|---|
| `--enamel` | `#0e1a31` | Page ground (midnight-blue enamel, not black) |
| `--enamel-2` | `#14233f` | Panels |
| `--enamel-3` | `#1b2e52` | Hover |
| `--porcelain` | `#eef1f5` | Text, station rings, active states, the next-stop board |
| `--porcelain-2` | `#aab6cb` | Secondary text |
| `--rule` | `#2a3b5c` | Hairlines and input borders |
| `--route-ad` | `#ef4b4f` | AD route (scarlet) |
| `--route-ap` | `#4f86ff` | AP route (cobalt); also focus and selection |
| `--route-tank` | `#f2a93b` | Tank/utility route (amber); item swaps and target pairs |
| `--route-heal` | `#33b872` | Heal/support route (green); score up |
| `--bar-h` | `64px` | Height of the top line bar |

Old names (`--bg`, `--panel`, `--panel-2`, `--line`, `--text`, `--muted`, `--accent`) are kept as aliases of these, so the other pages follow without rewrites. Card rarity keeps `--prism`, `--gold`, `--silver` and `--event`, but only as small dots or rings, never as borders.

Fonts: Cairo for Arabic and Inter for English card and item names. These are the owner's picks; keep them even though the design detector flags Inter.

## Components
- **Line bar** (`header.line-bar`): the top navigation is plain word tabs (owner 2026-12-04 replaced the station line). The current page is porcelain text with a cobalt underline. The champions page is first and opens when the app starts. The mode switch (Mayhem / ARAM / Arena / Rift) is a pill segment, and the active mode is porcelain-filled.
- **Route** (`.route`): one row per build line. Its ink comes from the line's items: AD scarlet, AP cobalt, two or more heal items green, otherwise amber. The followed line is at full strength and the others dim to 38%. Lines stay straight.
- **Station** (`.stop`): a white ring on the track.
  - *Passed* (card taken): the ring fills with the route ink and the name is struck through.
  - *Next* (best card not yet taken on the followed line): a porcelain-filled ring with a pulse. The pulse is replaced by a static double ring under `prefers-reduced-motion`.
  - *Interchange* (a card on two or more lines): a double ring.
  - A station is a button. Clicking it takes the card.
- **Next-stop board** (`.tv-next`): a porcelain panel styled like a departure board. It shows the top 3 cards not yet taken, each with its score, the change since the last pick, one reason from `fitOffer`, and the inks of the lines it serves.
- **Timetable** (`.tv-list`): every card in the tree, grouped by rarity, on thin rules.
- **F7 overlay** (`body.overlay`): the same world. It has flat enamel panels and a pill tab segment. Rarity shows as a ring around the augment icon. The pick mark is a station ring, filled cobalt when on. In each augment row the name sits on its own line, with the fit bar under it.

## Rules
- Scores and reasons always come from the app's own code (`fitRaw`, `fitOffer`, `buildLine`). The design never invents a number.
- No side-stripe borders, no coloured glows, no gradients or glass, no card borders. Separate things with space and flat panel tones.
- Every icon or symbol has a word next to it.
- Text is RTL Arabic. Card and item names are LTR English.

## Preview
`.impeccable/preview/`:
- `serve.mjs` serves the repo on port 5178.
- `app.html` opens the main window with a stub bridge.
- `overlay.html` opens the F7 window in Mayhem on Aatrox.
- `make-stub.mjs` builds `stub.json` from cached data.

## Provenance
No raster assets were added. The preview screenshots in `.impeccable/review/` were taken from the preview pages.
