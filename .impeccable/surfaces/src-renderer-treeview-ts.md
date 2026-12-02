---
version: 1
slug: "src-renderer-treeview-ts"
primary_target: "src/renderer/treeView.ts"
related_targets: ["static/index.html","static/styles.css","src/renderer/overlay.ts"]
---

Scope: the main window shell (navigation) and the augment tree page; the F7 overlay follows in the same world. Mode: Operate.
Audience/job: the owner and friends (Arabic, ADHD-friendly), before/after a Mayhem match: pick a champion, mark cards taken, see the next best card and the build line it serves. Constraints: RTL Arabic, card/item names in English, Cairo + Inter fonts (owner pick), icons from the game.
Chosen direction: midnight transit diagram (owner chose «خريطة المترو» on 2026-12-02).
Unresolved: how many lines per champion fit one diagram at 1280px; the F7 compact form.

## Direction contract
THESIS: The tree is a metro map. Each build line is a coloured route, held cards are stations already passed, the next pick is the next station. It refuses the category default of stacked gold-bordered cards and text walls.
OWN-WORLD: midnight-blue enamel ground (not black); porcelain-white station ticks and labels; four line inks: scarlet AD, cobalt AP, amber tank/utility, green heal/support; the followed line burns brightest, others dim to 35%. Lines bend only at 45/90 degrees. Stations are white circles; interchanges are double rings; "you are here" is a filled ring with a pulse. No card borders, no glass.
STORY: he sees where his build is going, which card moves him along it, and why in one Arabic line; everything else is one tap away.
FIRST VIEWPORT: top: champion + route legend as a horizontal line bar (station-style labels, all words). Centre: the diagram of his lines, the followed line bold, next stations ringed with the card name and one reason. Side: a short "next stop" board with the top 3 cards.
FORM: transit diagram, challenger 2 of the dealt hand; seed key 5714f7bf.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
