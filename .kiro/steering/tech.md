---
inclusion: always
---

# Stack, layering, and the rules that have bitten us

## Stack

TypeScript (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`),
Vite 6, Vitest 2, fast-check for properties, Cloudflare Workers for the one
server endpoint, esbuild for the command-line tools. **No runtime
dependencies.** The BMP codec, the ZIP reader and writer, the PNG writer, the
expression compiler and the synthesiser are all written here.

That is not asceticism. A project whose claim is "it reads the real format"
cannot outsource reading the real format.

## Layering, one direction only

```
core/      bitmap · zip · paint          (depends on nothing)
skin/      sprites · font5x6 · builtin · skin      (depends on core)
milkdrop/  expr · preset · compose · corpus · engine
audio/     compose · engine
ui/        render · hotspots · canvas · autopilot  (depends on skin, milkdrop)
worker/    (depends on src/milkdrop only)
```

- `core/` must never import from anywhere else in the project.
- `milkdrop/expr.ts`, `milkdrop/preset.ts` and `milkdrop/compose.ts` must never
  touch the DOM. `tsconfig.worker.json` compiles exactly those three with no
  DOM lib, so this is enforced by the build rather than by discipline.
- `ui/render.ts` must stay pure: state in, blits out. No clock, no DOM, no
  state. It is what makes headless screenshots possible.

## Rules that have bitten us

Each of these is a bug we actually had or came within one commit of having.

- **Pixel geometry is fixed, never derived.** 275×116 for the player, 12×20
  per equaliser band, 5×6 per character. A derived size puts sprite boundaries
  on fractional pixels.
- **`image-rendering: pixelated` on every canvas.** Without it the browser
  interpolates the skin and a crisp 1998 window becomes a blurry photograph of
  one. This is the single most common way these tributes get the look wrong.
- **Never `Math.random()` in a tested path.** Every stochastic component takes
  an injected `rand`. The track generator, the visualiser and the composer are
  all seeded, so a failing test can be replayed.
- **`parseFloat` is not a validator.** It reads a leading number and discards
  the rest, so `0.97*bass` passes as `0.97`. Use `Number()` when the whole
  string must be a number. A property test caught this in the composer.
- **Skin archives are a casing disaster.** `MAIN.BMP`, `main.bmp` and
  `Main.Bmp` all occur, often in the same archive. Every lookup folds case.
- **32-bit BMPs in skins usually have a zeroed fourth byte**, not an alpha
  channel. Treating it as alpha makes the entire skin invisible.
- **BMP rows are bottom-up and padded to four bytes.** A width that is not a
  multiple of four is the case that breaks a naive decoder, and most skin
  sheets are not.
- **Audio bands are normalised to ~1.0, not 0..1.** Every preset ever written
  assumes it. Hand the visualiser a 0..1 level and the entire historical
  corpus renders as a still image.

## Performance budget

60fps with the visualiser running and both windows open. The per-vertex
equation block runs 1,813 times per frame; variables are resolved to indices
into a `Float64Array` at compile time so the hot loop never touches a string
or a map.

## The invariants that must be property-tested

Not unit-tested. Property-tested, over arbitrary input:

1. The expression compiler either returns a program or throws `ExprError` —
   never any other error type, for any input string.
2. A compiled program returns a **finite** double for any register values,
   NaN and infinities included. One non-finite value reaching a GPU uniform
   blacks out the frame with nothing in the console.
3. Dividing or modding by zero yields zero, at every level.
4. BMP encode then decode reproduces every pixel, at any width — especially
   widths that are not multiples of four.
5. The deterministic composer produces a preset that parses with zero
   warnings, for any prompt at all.
6. `marquee()` returns exactly the requested width for any offset, including
   negative and enormous ones.
