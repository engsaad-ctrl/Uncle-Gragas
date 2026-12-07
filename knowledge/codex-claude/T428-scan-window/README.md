# T428: the card scan finds the game's window at every read (owner 2026-12-07 «اريد حل جذري»)

Cause (12-07): a scan kept an empty 1x1 picture: the game window rect was taken once while the game opened (1x1) and kept for the
whole match, and the screen-copy retry (T426) used the same rect.

Fix:
- The game window is the LARGEST visible, non-minimised window of the 'League of Legends' processes (EnumWindows + client rect under
  per-monitor DPI), at least 640x360 (src/main/gameWindow.ts).
- The persistent OCR helper answers a "win" request (~2 ms warm) and the reader asks it before every read and again before the screen
  copy (src/main/cardReader.ts). A failed lookup (null) differs from "no window" (""); the band is clipped to all displays; a band
  under 200x100 is not read.
- followGame has a match-epoch guard and restarts on a new match (src/main/main.ts); the "no cards" log names the game size and source.

Checks: live on this PC (found windows, a minimised one rejected, a screen copy after the lookup read text); tests 1618 pass, tsc clean;
Codex reviews 1-9 here, the last "Ship". Not yet seen in a real match: the owner plays 2-3 matches, then «افحص».
