---
inclusion: fileMatch
fileMatchPattern: 'tests/**|src/milkdrop/compose.ts'
---

# How this project is tested, and why it is tested that way

## The failure mode determines the test style

Nothing in this project crashes. The bugs are:

- a frame that renders black,
- a skin that loads upside down,
- a control that looks right and is clickable two pixels to the left,
- a preset that renders as a still image,

with no error anywhere. Example-based tests check the inputs you thought of,
and these are all inputs you did not think of. So:

**Every parser, codec and evaluator that touches untrusted input gets a
property test.** Untrusted means: a skin a user drops in, a preset a user
drops in, the bundled corpus, and equations written by a language model. Four
sources, one evaluator, and no way to enumerate what arrives.

## The six properties that matter

1. `compile` either returns a program or throws `ExprError` — **never any
   other error type, for any input string**. A `TypeError` escaping here means
   untrusted text reached a path nobody reasoned about.
2. A compiled program returns a **finite double** for any register values,
   NaN and both infinities included. THE invariant.
3. Division and modulo by zero yield zero, at every level of the grammar.
4. BMP encode→decode reproduces every pixel at any width. Widths that are not
   multiples of four are the interesting case, because of row padding.
5. The deterministic composer emits a preset that parses with **zero
   warnings**, for any prompt at all — including an empty one.
6. `marquee()` returns exactly the requested width for any offset, including
   negative and enormous ones.

Property tests use `fast-check` with `numRuns` raised to 300–500 on the
evaluator properties. The default 100 is too few when the input space is
"arbitrary ASCII".

## Layout is tested by rendering and looking

`ui/render.ts` is pure — state in, blits out — specifically so a Node process
can render the interface to PNG with no browser. `tools/shots.ts` does this.

This is not a nicety. Every layout bug in this project was found that way, and
none of them would have been caught by a unit test:

- a ghost digit left over from a previous frame,
- kbps and kHz drawn over bare chrome because the cell was too narrow,
- `STEREO` rendering as `STEREC` (six glyphs × 5px = 30, in a 29px cell),
- equaliser labels merging into `170310600`,
- grid lines bleeding through an opaque blitted cell,
- `1411` truncating to `141`.

So the rule: **when you change geometry, render it and look at it.** The
screenshot is the test. `tests/layout.test.ts` then pins what you fixed, so it
cannot come back.

## The round trip is the real format test

`tools/make-skin.ts` writes a genuine `.wsz` and then **reads it back through
the same `Skin.fromArchive` a downloaded skin goes through**, asserting 13
sheets, 24 colours and zero warnings.

A reader tested only against archives its own writer produced proves nothing
except that the two agree. So the writer's output has also been verified
externally, with Python's `zipfile`: all 16 CRCs check, and `MAIN.BMP` reads
as a valid 275×116 24bpp bitmap. If you change the ZIP or BMP code, verify it
with a tool that did not come from this repository.

## Determinism

No `Math.random()` in any tested path. Every stochastic component takes an
injected `rand`, so a failing property test can be replayed exactly. A
non-deterministic renderer is a debugging tax you pay forever.
