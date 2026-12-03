# Spec: mode7-renderer — design

## Shape of the solution

A one-directional pipeline, each stage a pure function of the last:

```
bytes            Uint8Array[25][40]
  │  level1.resolveRow / resolvePage      state machine, no pixels
  ▼
Cell[25][40]     code + fg + bg + mosaic + separated + flash + conceal + …
  │  render.renderPage                    pixels, no effects
  ▼
raster 480×500   offscreen canvas
  │  crt.CrtDisplay.present               effects, no knowledge of teletext
  ▼
screen
```

The split matters for two reasons. The state machine is where correctness
lives and it is testable without a DOM. The display stage is where the
expensive, fuzzy, taste-driven work lives and it must be replaceable without
touching anything that knows what a sixel is.

## Module decisions

### `charset.ts`

Glyphs are written as `0b`-prefixed binary literals, nine per glyph, so a
reviewer can read the letterforms in the source. That is worth more than the
bytes it costs.

`mosaicBitmap()` generates patterns for the codecs and tests. The renderer
does *not* use it: it draws mosaics as rectangles, because the sixel bands are
3/3/4 source rows and rectangles are both exact and faster than a bitmap blit.
Two implementations of one idea is normally a smell; here the bitmap version is
the executable specification and the rectangle version is the optimisation,
and a property test ties them together.

`roundGlyph()` returns a `Uint8Array` of 180 bytes rather than a bitfield.
Clarity beats 22 bytes.

### `level1.ts`

`resolveRow` is a single loop with an explicit `RowState`. The set-at switch
runs before the occupied cell is emitted, the set-after switch runs after. The
two switches are deliberately not merged, because the ordering *is* the spec
and merging them would hide it.

`resolvePage` handles the only cross-row state in Level 1 — double height —
and returns a `lowerHalf` mask rather than mutating the grid, so the renderer
can look up the originating cell on the row above.

### `render.ts`

Row-level horizontal jitter and per-cell dropout are applied here rather than
in the display stage, because a real decoder loses *data*, not pixels: the
background of a dropped cell still paints. Modelling the failure at the right
layer is what makes the haunted pages convincing instead of looking like a
video filter.

### `crt.ts`

Barrel distortion in 2D canvas, without WebGL, by drawing the raster in
4-pixel-tall horizontal strips with a per-strip horizontal scale from
`1 + curve·(1 − v²)`. 125 `drawImage` calls a frame is well inside budget and
avoids a WebGL context, a shader toolchain, and a class of driver bugs.

Phosphor persistence needs a buffer that is *not* the output, because the
output is resized by the page and composited with effects. A second offscreen
canvas at raster size is decayed with a translucent black fill and then has the
new field added with `lighter`.

Why 2D canvas at all, when a shader would be prettier: the project is judged on
a three-minute video recorded on unknown hardware. A WebGL path that fails on
one machine is worth less than a 2D path that works on every machine.

## Rejected alternatives

| Option | Why not |
|---|---|
| Webfont (Bedstead, Mode Seven) | Licensing, and it reduces the renderer to CSS. The ROM *is* the project. |
| DOM/HTML grid of `<span>`s | Cannot express hold mosaic, flash duty cycle, or dropout; 1000 elements a frame. |
| WebGL/shader CRT | Better looking, worse reliability on unknown demo hardware. Revisit after the deadline. |
| Storing rounded glyphs in source | 96 × 180 bytes of unreadable data, and rounding is 20 lines. |
| Parameterising the geometry | Nothing else is ever a valid value. Fixed constants are honest. |

## Risks

- **Hand-cut glyphs contain errors.** Mitigation: page 900 displays the entire
  G0 set and all 64 mosaics at once, so every glyph is visually verified on
  one screen, every time anyone looks at it.
- **Set-at/set-after inverted.** Mitigation: a unit test per attribute class
  asserting the exact column at which the change lands.
- **Performance on the demo machine.** Mitigation: effect strengths are all
  runtime values; the display can be flattened to plain scanlines by setting
  three numbers to zero.
