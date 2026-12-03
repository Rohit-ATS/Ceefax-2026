---
inclusion: fileMatch
fileMatchPattern: 'src/mode7/**/*.ts'
---

# Authenticity reference — read before touching the renderer

This file exists because the renderer is the one place where "close enough"
destroys the project. Everything below is from ETS 300 706 and the SAA5050
data sheet, restated in the terms this codebase uses.

## Geometry

| Thing | Value |
|---|---|
| Display | 40 columns × 25 rows |
| Row 0 | page header; a decoder overwrites columns 0–7 with the page it is showing |
| Rows 1–23 | editorial |
| Row 24 | FASTEXT prompt strip, four 10-column coloured fields |
| Source cell | 6 × 10 pixels |
| Glyph within cell | 5 × 9, top-left, leaving column 5 and row 9 for spacing |
| After rounding | 12 × 20 per cell, so 480 × 500 for the page |
| Mosaic sixel bands | rows 0–2, 3–5, 6–9 of the cell (6/6/8 after doubling) |
| Aspect | 4:3. The raster is not square and must be stretched, not letterboxed. |

## The mosaic bit layout

Six sixels, with the mode bit (0x20) sitting in the middle of the pattern:

```
  bit0 0x01 | bit1 0x02      top
  bit2 0x04 | bit3 0x08      middle
  bit4 0x10 | bit6 0x40      bottom
```

In mosaic mode, 0x20–0x3F and 0x60–0x7F are blocks; **0x40–0x5F stay
alphanumeric**, which is how broadcasters put capital letters inside graphics.

## Character rounding

Double the 5×9 bitmap to 10×18. For every *empty* source pixel, fill the
quadrant facing a pair of orthogonally adjacent set pixels, provided the
diagonal beyond them is clear. Interior corners of solid shapes are left
alone. This is the whole reason teletext capitals look curved.

Rounding applies to alphanumerics only. Mosaics are already block-aligned and
are drawn as rectangles.

## Hold mosaic — the rule everyone skips

While hold is active and we are in mosaic mode, a spacing control code
displays **the most recent mosaic character** instead of a blank. Without it,
every colour change inside a block graphic punches a hole through it. The held
character resets to space at the start of a row and whenever the
alphanumeric/mosaic mode changes.

## Colour

Eight colours, fully saturated, no blending: black, red, green, yellow, blue,
magenta, cyan, white. No intermediate shades exist at Level 1. Do not add any,
however much better that gradient would look.

`New Background` (0x1D) sets the background to the *current foreground*; it is
how solid colour blocks are made. `Black Background` (0x1C) resets it.

## Double height

A double-height run on row N borrows row N+1 for its lower half. Content on
row N+1 beneath that run **is not displayed at all**, and row N+1 cannot start
a new run. There is no double height on the last row.

## Transport

- Packet = 42 bytes: two Hamming 8/4 address bytes, then 40 data bytes.
- Text bytes carry **odd** parity.
- Magazine 8 travels on the wire as 0.
- Packet 0 is the header: 8 Hamming-protected bytes of page identity and
  control bits, then 32 columns of header text (columns 8–39 of row 0).
- Blank rows are not transmitted. The decoder keeps what it had.

## Things that are not Level 1 and must not appear

Level 2.5 and 3.5 colour redefinition, proportional spacing, side panels,
DRCS, 25th-row enhancements, anti-aliased text, drop shadows, opacity.
