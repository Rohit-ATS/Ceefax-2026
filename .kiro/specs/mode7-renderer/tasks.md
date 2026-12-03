# Spec: mode7-renderer — tasks

- [x] 1. Cut the SAA5050 character ROM
  - [x] 1.1 Encode all 96 G0 glyphs as 5×9 binary literals (_R1.1, R1.3_)
  - [x] 1.2 Apply the UK national option mappings (_R1.2_)
  - [x] 1.3 Return a space for unmapped bytes (_R1.4_)
- [x] 2. Mosaic generation
  - [x] 2.1 Generate the 64 patterns from the sixel bit layout (_R2.1_)
  - [x] 2.2 Keep 0x40–0x5F alphanumeric in mosaic mode (_R2.2_)
  - [x] 2.3 Implement separated-mosaic inset (_R2.3_)
  - [x] 2.4 Use 3/3/4 sixel bands (_R2.4_)
- [x] 3. Character rounding
  - [x] 3.1 Implement the quadrant rule with the diagonal exclusion (_R3.1, R3.2_)
  - [x] 3.2 Exclude mosaics; cache per code point (_R3.3, R3.4_)
- [x] 4. Level 1 attribute state machine
  - [x] 4.1 `resolveRow` with fixed 40-cell output and per-row reset (_R4.1, R4.2_)
  - [x] 4.2 Split set-at and set-after application (_R4.3, R4.4_)
  - [x] 4.3 New-background semantics (_R4.5_)
  - [x] 4.4 Hold mosaic, including mode-change reset (_R4.6, R4.7_)
  - [x] 4.5 `resolvePage` double-height pass with lower-half mask (_R5_)
- [x] 5. Rasteriser
  - [x] 5.1 480×500 raster, background-always-paints (_R6.1, R6.2_)
  - [x] 5.2 Conceal and flash handling (_R6.3, R6.4_)
  - [x] 5.3 Run-length fills; injectable random source (_R6.5, R6.6_)
- [x] 6. CRT display stage
  - [x] 6.1 4:3 picture area with strip-based barrel distortion (_R7.1, R7.2_)
  - [x] 6.2 Phosphor persistence buffer, bloom, chroma bleed (_R7.2, R7.5_)
  - [x] 6.3 Scanlines, noise, vignette, sheen, single degradation dial (_R7.3_)
- [x] 7. Parallel text layer (_R8_)
- [x] 8. Engineering test page displaying the full G0 set and all 64 mosaics
      (risk mitigation from design.md)

## Remaining — for the Kiro session

- [ ] 9. Property-based test suite with fast-check
  - [x] 9.1 `resolveRow` returns 40 cells and only colours 0..7, for arbitrary
        byte arrays including hostile ones (_R4.1, R4.8_)
  - [ ] 9.2 Hold-mosaic invariant: for any row, a spacing attribute inside a
        held mosaic run never emits code 0x20 (_R4.6_)
  - [ ] 9.3 Tie the two mosaic implementations together: for all 64 codes, the
        rectangles the renderer draws cover exactly the sixels that
        `mosaicBitmap` sets (_R2.1, design.md "two implementations"_)
  - [ ] 9.4 Rounding never removes a set pixel: every set source pixel maps to
        four set output pixels (_R3.1_)
- [x] 10. Attribute column-landing tests: one test per attribute class
      asserting the exact column at which the change takes effect
      (_R4.3, R4.4; risk "set-at/set-after inverted"_)
- [ ] 11. National option switching beyond English, driven by the C12–C14
      language bits already parsed in `transport.ts` (_out of scope in R1,
      promoted to a task_)
