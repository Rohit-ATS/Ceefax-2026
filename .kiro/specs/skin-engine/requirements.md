# Skin engine — requirements

## Introduction

The skin engine reads a real `.wsz` archive and renders the player's windows
from the sprites inside it. It is the load-bearing claim of the whole project:
if a skin somebody made in 2001 does not load, nothing else matters.

The format was never specified. What follows is derived from the archives
themselves, and the requirements are written to tolerate what those archives
actually contain rather than what a sane format would contain.

Stakeholder: somebody with a folder of `.wsz` files and no software left that
opens them.

## Glossary

- **Sheet** — one BMP inside the archive (`MAIN.BMP`, `CBUTTONS.BMP`, …).
- **Sprite** — a named rectangle within a sheet.
- **Atlas** — the table of sprite rectangles, in `src/skin/sprites.ts`.
- **Blitter** — the interface sprites are drawn through, so that rendering
  works both to a canvas and to an in-memory bitmap.

## Requirements

### R1 — Archive reading

**User story:** As someone with a twenty-year-old skin file, I want it to open,
so that I can see my skin again.

#### Acceptance criteria

1. WHEN given a `.wsz` or `.zip` byte array THEN the system SHALL enumerate
   entries from the **central directory**, not by scanning for local headers.
2. WHEN an entry is stored (method 0) THEN the system SHALL use its bytes
   directly.
3. WHEN an entry is deflated (method 8) THEN the system SHALL inflate it using
   an injected decompressor.
4. IF an entry uses any other compression method THEN the system SHALL skip
   that entry and continue with the rest.
5. WHEN an entry name contains directory separators THEN the system SHALL key
   it by its **basename**, folded to lowercase.
6. IF two entries resolve to the same lowercase basename THEN the system SHALL
   keep the first and SHALL record a warning.
7. WHEN the archive is not a ZIP at all THEN the system SHALL throw a typed
   error naming the problem, and SHALL NOT leave the player in a broken state.

### R2 — Bitmap decoding

**User story:** As a skin author of 1999, I used whatever my paint program
emitted, so I want all of it to work.

#### Acceptance criteria

1. The system SHALL decode 1, 4, 8, 24 and 32 bits-per-pixel BMPs.
2. The system SHALL accept both the 40-byte `BITMAPINFOHEADER` and the 12-byte
   `BITMAPCOREHEADER`, dispatching on the header size field.
3. WHEN the height field is positive THEN the system SHALL treat row order as
   bottom-up; WHEN negative, top-down.
4. The system SHALL honour four-byte row padding at every bit depth.
5. WHEN a palette is present THEN the system SHALL read entries as **BGRA**.
6. WHEN decoding 32bpp AND the fourth byte of a pixel is zero THEN the system
   SHALL treat that pixel as **opaque**.
   - *Rationale: in skin sheets that byte is padding, not alpha. Honouring it
     makes the entire skin invisible.*
7. IF the pixel data is shorter than the header implies THEN the system SHALL
   throw `BitmapError` rather than reading out of bounds.

### R3 — Graceful degradation

**User story:** As someone whose favourite skin only ever shipped four files, I
want the player to work anyway.

#### Acceptance criteria

1. IF a sheet is absent from the archive THEN the system SHALL substitute the
   corresponding sheet from the built-in skin.
2. Substitution SHALL be **per sheet**. A skin missing `EQMAIN.BMP` SHALL still
   use its own `MAIN.BMP`.
3. IF a present sheet fails to decode THEN the system SHALL treat it as absent
   and SHALL record a warning naming the sheet and the reason.
4. The system SHALL expose the warning list to the interface so a user can see
   what in their skin did not load.
5. The system SHALL never render a blank window because a sheet was missing.

### R4 — Sprite geometry

**User story:** As a user, I want controls to be where they look like they are.

#### Acceptance criteria

1. All sprite rectangles SHALL be defined in exactly one module.
2. The atlas SHALL be used both to cut sprites out of a loaded skin and to
   place sprites when generating the built-in skin.
3. The main window SHALL be 275×116 and the windowshade 275×14 at all times,
   independent of viewport size.
4. Scaling SHALL be by integer factors only.
5. Every clickable region SHALL be derived from the same coordinates used to
   draw the control it belongs to.

### R5 — Bitmap text

**User story:** As a user, I want the display to read like the original, which
means a bitmap font and a scrolling marquee.

#### Acceptance criteria

1. Text inside a window SHALL be composed exclusively of 5×6 sprites cut from
   the text sheet.
2. IF a character is outside the sheet's character set THEN the system SHALL
   render a space.
3. The system SHALL NOT fall back to any system or web font inside a window.
4. WHEN a string exceeds the display cell THEN the system SHALL scroll it, with
   a separator, wrapping continuously.
5. `marquee(text, offset, width)` SHALL return exactly `width` characters for
   any integer offset, negative or arbitrarily large.

### R6 — Sidecar files

#### Acceptance criteria

1. WHEN `VISCOLOR.TXT` is present THEN the system SHALL parse 24 `r,g,b`
   triples, ignoring trailing comments and tolerating CRLF.
2. IF fewer than 24 valid lines are present THEN the system SHALL fill the
   remainder from the defaults, per index.
3. WHEN `PLEDIT.TXT` is present THEN the system SHALL parse its `[Text]`
   section for `#rrggbb` colours, falling back per field.
4. Neither file SHALL be required.

### R7 — Generating a skin

**User story:** As the project, I must ship no borrowed artwork, so the default
skin has to be generated from source.

#### Acceptance criteria

1. The system SHALL generate all 13 sheets procedurally at build time.
2. The generated skin SHALL be written as a valid deflated `.wsz`.
3. The build SHALL read that archive **back through the same loader a
   downloaded skin uses** and SHALL assert 13 sheets, 24 colours and zero
   warnings.
4. The repository SHALL contain no image file that is an INPUT. Generated
   screenshots under `docs/shots/` are permitted, because they are output of
   `npm run make:shots` and nothing at runtime reads them.

## Non-functional

- No runtime dependencies. The BMP codec and the ZIP reader are written here,
  because a project claiming to read the real format cannot outsource it.
- Rendering SHALL be pure: state in, blits out, no clock and no DOM, so that
  the interface can be rendered to PNG headlessly.
- A malformed archive SHALL NOT be able to cause unbounded allocation.
