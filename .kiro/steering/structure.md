---
inclusion: always
---

# Repository layout and conventions

```
src/core/      bitmap.ts   BMP decode and encode, 1/4/8/24/32 bpp
               zip.ts      ZIP read and write, deflate injected
               paint.ts    software rasteriser: rects, bevels, gradients, text
src/skin/      sprites.ts  THE ATLAS — the classic coordinates, as data
               font5x6.ts  the hand-cut bitmap font
               builtin.ts  the default skin, generated
               skin.ts     a loaded skin, and the Blitter abstraction
src/milkdrop/  expr.ts     ns-eel lexer, parser, compiler
               preset.ts   the .milk format
               compose.ts  the grammar, the validator, the composer
               corpus.ts   eight original presets
               engine.ts   WebGL2 warp mesh and feedback
src/audio/     compose.ts  the synthesised track
               engine.ts   graph, equaliser, band analysis
src/ui/        render.ts   pure window renderers
               hotspots.ts where the controls are
               canvas.ts   the browser blitter
               autopilot.ts the self-running tour
               style.css
worker/        index.ts    one endpoint
               compose.ts  the model path
tools/         make-skin.ts  writes a real .wsz and reads it back
               shots.ts      renders the interface to PNG, headlessly
               png.ts
tests/         expr · layout · compose · properties
```

## Conventions

- **File comments explain *why*, not *what*.** Every module opens with a block
  comment stating what problem it solves and which decision in it is
  load-bearing. If a comment restates the code, delete it.
- **A surprising line gets a comment naming the surprise.** `Number()` instead
  of `parseFloat`, the zeroed alpha byte, the bottom-up rows.
- **British spelling** in prose and in identifiers we own (`colour`,
  `normalise`, `equaliser`) — except where a format or a web API dictates
  otherwise (`color` in CSS, `VISCOLOR.TXT`).
- **No barrel files.** Import from the module that defines the thing.
- **`.js` extensions in relative imports**, because the project is ESM.
- Tests are named for the behaviour, not the function:
  `'divides by zero to zero'`, not `'test parseMultiplicative'`.
