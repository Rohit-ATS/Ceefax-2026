# Skin engine — design

## The named risk

**A control that LOOKS right and is clickable two pixels to the left.**

Everything renders. Nothing errors. The window is pixel-perfect in a
screenshot. And the play button does nothing unless you hit its left edge,
because the draw call and the hit test were written from the same number typed
twice — and then one of them was corrected.

This risk drives the two main structural decisions below: one atlas used in
both directions, and hit testing derived from draw coordinates rather than
written alongside them.

The secondary named risk is **invisible failure in the decoder**: a skin that
loads upside down, or fully transparent, with no error. Both are one-line bugs
(row order, and the zeroed fourth byte) with no symptom except a wrong picture,
which is why layout is verified by rendering to PNG and looking.

## Module structure

```
core/zip.ts      readZip(bytes, inflate) -> Map<basename, Uint8Array>
                 writeZip(entries, deflate?) -> Uint8Array
                 crc32(bytes) -> number
core/bitmap.ts   decodeBmp(bytes) -> Bitmap        (throws BitmapError)
                 encodeBmp(bitmap) -> Uint8Array   (24bpp, bottom-up)
core/paint.ts    a software rasteriser: rect, bevel, gradient, text, line
skin/sprites.ts  THE ATLAS. Pure data. No logic.
skin/font5x6.ts  67 glyphs as '#'/'.' strings
skin/builtin.ts  buildBuiltinSheets() -> Map<name, Bitmap>
skin/skin.ts     Skin.fromArchive(bytes) -> Skin
                 Skin.builtin() -> Skin
                 interface Blitter { blit(sheet, src, dx, dy) }
```

Dependency direction is one-way: `core` knows nothing about skins; `skin`
knows nothing about the UI.

## Decision 1 — the atlas is data, used in both directions

`sprites.ts` exports rectangles and nothing else. It is consumed by:

- `skin.ts`, to cut sprites out of a loaded sheet;
- `builtin.ts`, to decide where to *draw* each sprite when generating the
  default skin.

**Consequence, and the reason for the decision:** the built-in skin is not a
privileged internal rendering path. It is an ordinary `.wsz` that goes through
`Skin.fromArchive` exactly as a stranger's skin does. So the reader is
exercised on every page load, not only when someone drops a file in. A
regression in the ZIP or BMP code breaks the default skin immediately and
loudly, instead of lying in wait for the first user with a real archive.

**Rejected alternative:** render the default skin directly from drawing code
and only use the atlas when loading. Simpler by a hundred lines, and it leaves
the entire format path untested in normal operation.

## Decision 2 — hit testing is derived, not parallel

`hotspots.ts` imports the same rectangles `render.ts` draws with. There is no
second set of numbers. A hit region can therefore be wrong only if the sprite
is also drawn wrong, which is visible.

**Rejected alternative:** a hand-written hit table. It is what the named risk
is made of.

## Decision 3 — the `Blitter` interface

```ts
interface Blitter {
  blit(sheet: Bitmap, src: Rect, dx: number, dy: number): void;
}
```

Two implementations: `CanvasBlitter` (browser) and `PainterBlitter`
(in-memory, for PNG). Renderers are written against the interface and never
touch a canvas.

**Consequence:** `tools/shots.ts` renders the real interface in Node with no
browser. This is how every layout bug in the project was found. It is also the
answer to "how do you test a renderer in CI".

## Decision 4 — per-sheet fallback

`Skin` holds a `Map<name, Bitmap>` and resolves a sheet as *loaded, else
built-in*. Resolution is per sheet at access time, not a merge at load time,
so a decode failure discovered late degrades the same way a missing file does.

## The decoder's three traps

1. **Row order.** Positive height means bottom-up. Both occur in the wild.
2. **Row padding.** Every row is padded to four bytes, at every bit depth.
   Most sheet widths are not multiples of four, so this is the normal case.
3. **The fourth byte at 32bpp.** Zero in skin sheets, and it is not alpha:

   ```ts
   const v = bytes[o + 3]!;
   a = v === 0 ? 255 : v;
   ```

   Without that line the skin is correct in every respect and completely
   invisible.

## Verification plan

| Requirement | How |
|---|---|
| R1, R2 | property test: arbitrary bytes either decode or throw the typed error |
| R2.4 | property test: encode→decode at every width 1..40, incl. non-multiples of 4 |
| R2.6 | unit test on a synthesised 32bpp sheet with a zeroed fourth byte |
| R3 | unit test: archive with only `main.bmp` yields a usable Skin + warnings |
| R4 | `tests/layout.test.ts` pins every control's rectangle |
| R5.5 | property test: `marquee` width is exact for any offset |
| R7.3 | `tools/make-skin.ts` writes then re-reads through `Skin.fromArchive` |
| all | `tools/shots.ts` renders to PNG; a human looks at it |

External verification: the generated `.wsz` has been checked with Python's
`zipfile` (16 of 16 CRCs valid; `MAIN.BMP` reads as 275×116 24bpp). A reader
tested only against its own writer proves only that the two agree.
