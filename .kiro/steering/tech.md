---
inclusion: always
---

# Technical steering

## Stack

- TypeScript, strict. No framework, no UI library, no state manager. The whole
  picture is one `<canvas>`; a framework would have nothing to do.
- Vite for the bundle. Vitest + fast-check for tests.
- One Cloudflare Worker for the broadcast API (live feeds + the agent
  newsroom). Static assets served from the same Worker.
- Zero runtime dependencies in the client. Check `package.json`: if a runtime
  dependency appears, something has gone wrong.

## Layering, strictly one-directional

```
mode7/      charset -> level1 -> render -> crt        (no imports from above)
            markup, transport                        (pure byte codecs)
pages/      builders that emit Page objects from data
broadcast/  the carousel: magazines, cycling, page wait
ui/         keypad, remote, accessibility, audio, autopilot
worker/     feed fetching + agent typesetting, server side only
```

`mode7/` must never import from `pages/`, `broadcast/`, `ui/` or `worker/`.
It is a library that happens to live in this repo, and it is the thing we
would open-source on its own.

## Rules that have bitten us

- **Pixel geometry is fixed.** 6×10 source cell, doubled to 12×20 by character
  rounding, so the raster is 480×500. Do not parameterise it; code that assumes
  those numbers is correct code.
- **`resolveRow` must always return exactly 40 cells.** Short rows pad with
  spaces, long rows truncate. A teletext row physically cannot be another
  length, and downstream code indexes blind.
- **Set-at vs set-after.** Colour, flash, double-height, box and
  release-mosaic take effect from the *next* cell. Steady, normal-size,
  conceal, contiguous/separated, both backgrounds and hold-mosaic take effect
  on the cell they occupy. Getting this backwards shifts every colour boundary
  one column and looks almost right, which is worse than looking wrong.
- **Control codes are visible.** They occupy a column and paint the current
  background. Any layout maths must count them. `widthOf()` exists for this.
- **Never `Math.random()` inside a code path with a test.** Take a `rand`
  parameter so renders are reproducible.
- **The canvas is never cleared to transparent.** A failing decoder shows the
  last field, not nothing. `{ alpha: false }` on the context, always.

## Performance budget

60 fps on a 2019 laptop with the CRT stage on. The rasteriser issues one
`fillRect` per horizontal run of pixels, not per pixel; the barrel distortion
draws 125 strips, not 500 scanlines. If a frame costs more than 8 ms, cut
features, not fidelity.

## Testing

- Unit tests for anything with a table: Hamming, parity, the attribute state
  machine.
- **Property-based tests (fast-check) for every codec**, because codecs are
  where silent corruption lives. The invariants that matter:
  - `fromTti(toTti(p))` reproduces `p` for any page
  - `decodeT42(encodePageT42(p))` reproduces every non-blank row of `p`
  - `unham84(ham84(n)) === n` for all 16 nibbles, and for every single-bit
    corruption of every codeword
  - `row(markup)` is exactly 40 bytes for all inputs, including hostile ones
  - `resolveRow` never emits a colour index outside 0..7
- No snapshot tests of the canvas. They rot and teach nothing.

## Secrets and failure

The Worker holds any API keys. The client never sees one. If the Worker is
unreachable, or a key is absent, the client falls back to its bundled carousel
and the service keeps transmitting — a teletext decoder with no signal shows
the last page it received, and so do we.
