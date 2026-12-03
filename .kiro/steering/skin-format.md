---
inclusion: fileMatch
fileMatchPattern: 'src/{skin,core}/**|tools/make-skin.ts'
---

# The skin format, as it actually is

Everything here is a fact about archives that exist in the wild, not a
preference. The format was never specified; it was whatever the player
happened to accept in 1998, and the archives encode every accident of that.

## The archive

A `.wsz` is a ZIP with the extension renamed. Nothing else distinguishes it.

- **Read the central directory, never scan for local headers.** Local headers
  can carry zeroed sizes with the real values in a trailing data descriptor.
  Authoring tools of the era did this freely.
- Only two methods occur: **stored (0)** and **deflate (8)**. Treat anything
  else as a missing sheet rather than an error; one weird file must not lose
  the other twelve.
- **CRC32 in the header describes the uncompressed bytes.** Check it after
  inflating, not before.
- Entries may be nested in a folder, and that folder is usually named after
  the skin. Match on the **basename**, folded to lowercase.
- Filenames are mixed-case, inconsistently, often within one archive:
  `MAIN.BMP`, `main.bmp`, `Main.bmp`, `TITLEBAR.BMP`, `titlebar.BMP`.
- A missing sheet is normal. Many skins ship only `main`, `cbuttons`,
  `titlebar` and `text`. **Fall back per sheet, never per skin.**

## The bitmaps

- **Rows are stored bottom-up** unless the height is negative. Both occur.
- **Each row is padded to a four-byte boundary.** Most sheet widths are not
  multiples of four, so this is the common case, not the edge case.
- Palettes are **BGRA**, not RGBA. 1, 4, 8, 24 and 32 bpp all occur.
- **In a 32bpp skin sheet the fourth byte is usually zero**, and it is not
  alpha. Honouring it makes the skin fully transparent — the single most
  destructive bug available in this file. We treat a zero as opaque.
- Some sheets use a 12-byte `BITMAPCOREHEADER` instead of the 40-byte
  `BITMAPINFOHEADER`. Dispatch on the header size field.
- Magenta `#FF00FF` is the transparency convention in some sheets. We do not
  key it out: the original did not either, and keying it changes skins that
  use magenta deliberately.

## The sprite table

`src/skin/sprites.ts` is the whole truth about geometry, and it is **data,
used in both directions**:

- reading: where to cut each sprite out of a downloaded sheet;
- writing: where `builtin.ts` must draw each sprite so the generated skin
  satisfies the same reader.

That bidirectionality is the single most important structural decision in the
project. It means the built-in skin is not privileged — it goes through
exactly the code path a stranger's skin goes through, so the reader is
exercised on every page load, not only when someone drops a file.

**Never hardcode a coordinate anywhere else.** If a coordinate appears in
`render.ts` or `hotspots.ts`, that is a bug even when it renders correctly.

## Numbers that are not negotiable

| | |
|---|---|
| Main window | 275 × 116 |
| Windowshade | 275 × 14 |
| Equaliser | 275 × 116 |
| Character cell | 5 × 6 |
| Equaliser band | 12 wide, 20 of travel |
| Position bar thumb | 29 × 10 |
| Volume slider | 68 × 13, 28 frames |
| Balance slider | 38 × 13, 28 frames |

## The text sheet

`TEXT.BMP` is a 155×18 sheet of 5×6 glyphs in three rows of 31. The character
set is fixed and incomplete: uppercase, digits, and a specific handful of
punctuation. **There is no lowercase and no fallback font.** A character
outside the set becomes a space.

This is why the marquee exists. It is not decoration — a 30-character cell
holding a 5×6 font is how you fit a track title into 275 pixels, and the
scroll is the only way to read the rest.

## Sidecar text files

- `VISCOLOR.TXT` — 24 lines of `r,g,b`, with free-form trailing comments.
  Indices 0 and 1 are background and dots; 2–17 are the analyser gradient,
  bottom to top; 18 is the oscilloscope; 19–23 are the peak markers.
- `PLEDIT.TXT` — an INI-style `[Text]` section with `#rrggbb` values.
- Both may be CRLF, may be missing, and may have comments on any line. Parse
  leniently; fall back to the defaults field by field, not file by file.
