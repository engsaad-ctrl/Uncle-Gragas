- **Fixed** · `src/main/cardReader.ts:51` · A zero DPI-context return aborts capture, and `finally` restores the previous context.
- **Fixed** · `src/main/cardReader.ts:57`, `:85`, `:94` · Graphics, the crop, the memory stream, and the screen bitmap are disposed on failure.
- **Not fixed** · `src/main/cardReader.ts:69`, `:357` · The strip plan uses the exact capture height. The helper still truncates overlong crops and silently skips invalid ones.
- **Not fixed** · `src/main/cardReader.ts:39`, `:64` · Parsing moved inside `try`, but the helper still accepts incomplete headers and silently drops an unmatched strip field.
- **Not fixed** · `src/main/cardReader.ts:346` · The band and layout share one physical game rectangle, but the capture still lacks clipping to the selected monitor.
- **Not fixed** · `src/main/cardReader.ts:49`, `:346` · Signed coordinates survive the request. The supplied live check does not cover a negative-origin display at 125% or 150%.
- **Not fixed** · `src/main/cardReader.ts:151`, `:277` · A failed fallback preserves the first outcome. `stop()` still drops the child reference without confirming termination.
- **Fixed** · `src/main/cardReader.ts:61`, `:353` · F7 returns on the matching capture acknowledgement, and veiling runs inside `try`.
- **Fixed** · `src/main/cardReader.ts:273`, `:311` · Missing, empty, and black first captures now reach the fallback when the game rectangle is known.
- **Not fixed** · `src/main/cardReader.ts:336`, `src/main/main.ts:309` · A known game rectangle gates the write, and the log reflects success. Retention is still enabled by default, and the PNG survives successful scans.
- **Fixed** · `tests/main/cardReader.test.ts:39` · The mock covers the wire format and acknowledgement ID. The reported 2560×1440 owner check exercises native capture and OCR.

**New bugs**

- `src/main/cardReader.ts:29`, `:232` · The helper announces readiness before loading screen-copy code and cannot read stdin during that load. A cold first scan can spend most of its 2.5-second OCR deadline waiting for the reported 2.2-second preload.
- `src/main/cardReader.ts:184`, `:353` · If restoring F7 opacity throws in the stdout listener, the exception escapes the request handler. `shown` is already true, so cleanup also skips restoration.
- `src/main/cardReader.ts:277`, `:345`, `src/main/main.ts:361` · The log counts two pictures even when the fallback exits before taking one.

**Verdict — fix first** (cold-start deadline, F7 callback error handling, capture count, crop and request validation, monitor clipping, worker shutdown, PNG retention, and scaled secondary-monitor verification).