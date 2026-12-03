# Skin engine — tasks

- [x] 1. ZIP reader
  - [x] 1.1 `crc32` with a known vector (`"123456789"` → `0xcbf43926`)
  - [x] 1.2 central-directory parse; stored and deflate only
  - [x] 1.3 basename folding, duplicate detection, warning list
  - [x] 1.4 injected inflate (`DecompressionStream('deflate-raw')` in browser)
  - _R1_

- [x] 2. ZIP writer
  - [x] 2.1 stored entries, correct CRC and sizes
  - [x] 2.2 optional injected deflate
  - [x] 2.3 verify the output with an external tool, not our own reader
  - _R7.2_

- [x] 3. BMP decoder
  - [x] 3.1 both header sizes; 1/4/8/24/32 bpp
  - [x] 3.2 bottom-up and top-down row order
  - [x] 3.3 four-byte row padding at every depth
  - [x] 3.4 BGRA palettes
  - [x] 3.5 the zeroed-fourth-byte rule, with a comment naming the symptom
  - [x] 3.6 bounds checks → `BitmapError`
  - _R2_

- [x] 4. BMP encoder (24bpp, bottom-up, padded)
  - [x] 4.1 property test: round trip at any width
  - _R2.4, R7.2_

- [x] 5. The atlas
  - [x] 5.1 transcribe the classic coordinates as data
  - [x] 5.2 main, titlebar, cbuttons, shufrep, numbers, text, volume, balance,
        posbar, monoster, playpaus, eqmain, pledit
  - [x] 5.3 widen `KBPS`/`KHZ` cells — the narrow ones drew over bare chrome
  - _R4_

- [x] 6. The 5×6 font
  - [x] 6.1 cut 67 glyphs by hand as '#'/'.' strings
  - [x] 6.2 condensed 4×5 alphabet for the channel lamps
  - _R5_

- [x] 7. `Skin`
  - [x] 7.1 `fromArchive`, `builtin`, per-sheet fallback
  - [x] 7.2 `drawText`, `drawDigit`, `charsFor`
  - [x] 7.3 `parseViscolor`, `parsePledit`, per-field fallback
  - _R3, R5, R6_

- [x] 8. Blitters
  - [x] 8.1 the `Blitter` interface
  - [x] 8.2 `CanvasBlitter`
  - [x] 8.3 `PainterBlitter` + minimal PNG writer
  - _design decision 3_

- [x] 9. Generate the built-in skin
  - [x] 9.1 all 13 sheets from `paint.ts` through the atlas
  - [x] 9.2 seven-segment digits, bevels, gradients
  - [x] 9.3 `VISCOLOR.TXT`, `PLEDIT.TXT`, `README.TXT`
  - [x] 9.4 `tools/make-skin.ts` writes the `.wsz` and reads it back,
        asserting 13 sheets / 24 colours / 0 warnings
  - _R7_

- [x] 10. Render and look
  - [x] 10.1 `tools/shots.ts` → PNGs of both windows and windowshade
  - [x] 10.2 fix what the screenshots showed: ghost digit, kbps/khz over bare
        chrome, `STEREC`, merged EQ labels, missing EQ curve, grid bleed, `141`
  - [x] 10.3 pin each fix in `tests/layout.test.ts`
  - _the named risk_

- [x] 11. Drop-to-load in the browser, with the warning list surfaced
  - _R3.4_
