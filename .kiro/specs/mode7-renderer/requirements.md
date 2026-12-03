# Spec: mode7-renderer — requirements

## Introduction

The renderer is the foundation of CEEFAX 2026 and the component with the least
room for interpretation: teletext presentation is a published standard
(ETS 300 706) implemented in a specific piece of silicon (the Mullard SAA5050),
and anything that deviates is visibly wrong to the people most likely to judge
this project.

This spec covers the path from teletext bytes to pixels on glass. It
deliberately excludes where the bytes come from — that is
`broadcast-carousel` — and what the bytes say, which is `newsroom-agents`.

## Glossary

- **Cell** — one of the 1000 character positions on a page (40 × 25).
- **Spacing attribute** — a control code in 0x00–0x1F that occupies a visible
  cell and changes presentation state for the remainder of the row.
- **Set-at / set-after** — whether an attribute affects the cell it occupies or
  only subsequent cells.
- **Sixel** — one of the six blocks of a mosaic (block graphics) character.
- **Character rounding** — the SAA5050's diagonal smoothing on output.
- **Degradation** — our 0..1 model of signal decay, driving dropout and noise.

## Requirements

### R1 — Character ROM

**User story:** As a viewer who grew up with Ceefax, I want the letterforms to
be the ones I remember, so that the resurrection is credible rather than
merely themed.

Acceptance criteria:

1. THE SYSTEM SHALL store all 96 displayable G0 glyphs as 5×9 bitmaps in
   source, with no external font file.
2. THE SYSTEM SHALL use the UK/English national option, mapping 0x23 to the
   pound sign and 0x5F to the hash, and SHALL provide the arrows, fractions
   and solid block in the upper range.
3. THE SYSTEM SHALL reserve bitmap rows 7 and 8 for descenders so that
   `g j p q y` and the comma drop below the baseline.
4. WHEN a byte outside 0x20–0x7F is presented for display THE SYSTEM SHALL
   render a space rather than a substitute glyph or an error.

### R2 — Block mosaics

1. THE SYSTEM SHALL generate all 64 mosaic patterns from the character code,
   mapping sixels to bits 0,1,2,3,4,6 with 0x20 as the mode bit.
2. WHEN in mosaic mode THE SYSTEM SHALL treat 0x40–0x5F as alphanumeric, so
   that capitals can appear inside block graphics.
3. WHEN separated mosaics are selected THE SYSTEM SHALL inset each sixel by one
   source pixel on its left and top edges.
4. THE SYSTEM SHALL divide the cell into sixel bands of 3, 3 and 4 source
   rows, not three equal bands.

### R3 — Character rounding

1. THE SYSTEM SHALL double each glyph bitmap to 10×18 on output.
2. FOR every empty source pixel THE SYSTEM SHALL fill the quadrant facing any
   pair of orthogonally adjacent set pixels WHERE the diagonal pixel beyond
   that pair is clear.
3. THE SYSTEM SHALL NOT apply rounding to mosaic characters.
4. THE SYSTEM SHALL cache rounded bitmaps per code point.

### R4 — Level 1 attribute state machine

1. THE SYSTEM SHALL resolve a 40-byte row into exactly 40 cells, padding short
   input with spaces and truncating long input.
2. THE SYSTEM SHALL reset presentation state at the start of every row to
   white on black, alphanumeric, contiguous, steady, normal height, not
   concealed, not held, not boxed.
3. THE SYSTEM SHALL apply as **set-at**: steady, normal size, conceal,
   contiguous mosaic, separated mosaic, black background, new background, hold
   mosaic.
4. THE SYSTEM SHALL apply as **set-after**: all alpha and mosaic colours,
   flash, start box, end box, double height, double size, release mosaic.
5. WHEN `New Background` is received THE SYSTEM SHALL set the background to the
   current foreground colour.
6. WHEN hold mosaic is active AND the current mode is mosaic THEN WHEN a
   spacing attribute is received THE SYSTEM SHALL display the most recently
   received mosaic character in that cell instead of a space.
7. THE SYSTEM SHALL reset the held mosaic character to space at the start of a
   row and whenever the alphanumeric/mosaic mode changes.
8. THE SYSTEM SHALL emit no colour index outside 0..7 for any input.

### R5 — Double height

1. WHEN a row contains a double-height attribute THE SYSTEM SHALL draw the
   upper half of affected cells on that row and the lower half on the row
   below.
2. THE SYSTEM SHALL NOT display content occupying the row below beneath a
   double-height run.
3. THE SYSTEM SHALL NOT allow a row consumed as a lower half to begin a new
   double-height run.

### R6 — Rasterisation

1. THE SYSTEM SHALL render to a fixed 480 × 500 raster (40 × 12 by 25 × 20).
2. THE SYSTEM SHALL paint every cell's background, including cells whose
   foreground is suppressed.
3. WHEN a cell is concealed AND reveal is not active THE SYSTEM SHALL paint
   background only.
4. WHEN a cell is flashing THE SYSTEM SHALL alternate its foreground with a
   duty cycle of approximately one third, slightly under 1 Hz.
5. THE SYSTEM SHALL issue at most one fill operation per horizontal run of
   set pixels, not one per pixel.
6. THE SYSTEM SHALL accept an injectable random source so that renders are
   reproducible under test.

### R7 — Display stage

1. THE SYSTEM SHALL present the 480 × 500 raster at 4:3 aspect, stretching
   rather than letterboxing the picture area.
2. THE SYSTEM SHALL apply barrel distortion, phosphor persistence, bloom, PAL
   chroma bleed, scanlines, vignette and a glass sheen.
3. THE SYSTEM SHALL drive all of the above from a single `degradation` value in
   0..1 plus named per-effect strengths.
4. THE SYSTEM SHALL maintain 60 fps with all effects enabled at 1080p on 2019
   laptop hardware.
5. THE SYSTEM SHALL NOT clear the output to transparent between frames; the
   previous field decays instead.

### R8 — Parallel text layer

1. THE SYSTEM SHALL expose the displayed page as 25 lines of plain text derived
   from the same bytes as the picture.
2. THE SYSTEM SHALL render control codes and mosaics as spaces in that text.
3. THE SYSTEM SHALL NOT maintain any text content that is not derived from the
   page bytes.

## Out of scope

Levels 2.5 and 3.5, DRCS, side panels, proportional spacing, national option
switching beyond English (tracked as a future task), and any form of
anti-aliasing.
