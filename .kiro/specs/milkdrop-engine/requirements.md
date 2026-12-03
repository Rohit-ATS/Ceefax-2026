# MilkDrop engine — requirements

## Introduction

The visualiser reads a real `.milk` preset, compiles its ns-eel equations, and
renders them as a warp-mesh feedback animation driven by the audio.

Two things make this hard, and neither of them is the graphics. The first is
that ns-eel has semantics you would never choose, which the entire historical
corpus depends on. The second is that **every failure in this subsystem is
silent**: a wrong answer renders a black frame or a still image, with nothing
in the console.

Stakeholder: somebody with a `.milk` file, and somebody who has never seen one
and just wants the page to look extraordinary.

## Requirements

### R1 — Expression language

**User story:** As the author of a preset written in 2003, I want my equations
to mean what they meant then.

#### Acceptance criteria

1. The system SHALL evaluate `+ - * / % ^`, unary minus and negation,
   comparison, `&&`, `||`, assignment, and parenthesised grouping.
2. WHEN the divisor of `/` or `%` is zero THEN the result SHALL be zero.
   - *Not infinity. Not NaN. Presets rely on this as a guard-free `1/x`.*
3. All values SHALL be doubles. Comparisons SHALL yield `1.0` or `0.0`, and
   conditions SHALL test `!= 0`.
4. Assignment SHALL be an expression returning the assigned value, so that
   `x = y = 3` and `a + (b = 2)` are both legal.
5. WHEN an identifier has not been assigned THEN reading it SHALL yield zero
   and SHALL NOT be an error.
6. The system SHALL provide `sin cos tan asin acos atan atan2 log log10 exp
   pow sqrt abs min max sign int floor ceil rand bnot bor band sigmoid if`.
7. `if(c, a, b)` SHALL be a function with both branches evaluated.
8. Statements SHALL be separated by `;` and a trailing separator SHALL be
   permitted.
9. `-2^2` SHALL evaluate to `4`.
   - *A documented choice: unary minus binds tighter than `^`, as in C. ns-eel's
     own resolution is unverified, so this is pinned by a test and claimed as a
     decision, not as parity.*

### R2 — Totality

**User story:** As a user who dropped in a file from the internet, I want the
page not to go black.

#### Acceptance criteria

1. `compile(src)` SHALL either return a program or throw `ExprError`, and SHALL
   NOT throw any other error type, **for any input string whatsoever**.
2. `tryCompile(src)` SHALL return `{ program, error }` and SHALL NOT throw.
3. A compiled program SHALL return a **finite double** for any contents of the
   register file, NaN and both infinities included.
4. Every variable **read** SHALL be guarded, not only every write, because the
   register file is shared mutable state that other equations poison.
5. Any non-finite intermediate SHALL be clamped to zero at the node that
   produced it.
6. R2.1–R2.4 SHALL be verified by property tests over arbitrary source and
   arbitrary register contents, at no fewer than 300 runs each.

### R3 — Preset format

#### Acceptance criteria

1. The system SHALL parse `.milk` `key=value` lines, tolerating CRLF, blank
   lines, comments, and a `[preset00]` section header.
2. Numbered equation blocks (`per_frame_N`, `per_vertex_N`, `per_pixel_N`,
   `wave_N`, `comp_N`, `warp_N`) SHALL be concatenated in **numeric** order.
   - *Lexical order puts `per_frame_10` before `per_frame_9`. The preset still
     renders; it is just wrong, and nothing says so.*
3. `parsePreset` SHALL NOT throw for any input. Unparseable lines SHALL become
   warnings.
4. WHEN a value must be numeric THEN the system SHALL use `Number()`, not
   `parseFloat`.
   - *`parseFloat('0.97*bass')` returns `0.97`, silently discarding the
     expression. This was a real bug, caught by a property test.*
5. WHEN a preset contains HLSL shader blocks THEN the system SHALL report
   `hasShaders: true` and SHALL NOT attempt to execute them.
6. `writePreset` SHALL round-trip a parsed preset back to valid `.milk` text.

### R4 — Audio reactivity

**User story:** As a user, I want it to move with the music, not with the
volume knob.

#### Acceptance criteria

1. The system SHALL expose `bass`, `mid`, `treb`, `vol`, and their attenuated
   forms, as registers.
2. Each band SHALL be divided by a long-run average of itself, so that typical
   programme material yields approximately **1.0**.
3. The normalised value SHALL be clamped to `[0, 8]`.
4. The averaging time constant SHALL be approximately 12 seconds.
5. The divisor SHALL be floored (at 0.02) so that silence cannot produce a
   division by a vanishing average.
6. Bundled presets SHALL be written against the ~1.0 convention, using forms
   such as `max(0, bass - 1)`.
   - *A preset written for a 0..1 range renders as a still image. There is no
     error; it simply does not move.*

### R5 — Rendering

#### Acceptance criteria

1. The system SHALL render through a 48×36 warp mesh with frame feedback: the
   previous frame redrawn through the distorted mesh, multiplied by decay.
2. The system SHALL apply zoom, rotation, stretch, translation and warp, in
   that order.
3. The system SHALL draw the waveform over the warped field, with 512 samples.
4. The system SHALL use WebGL2 with ping-pong framebuffers.
5. IF a program fails to link, or a frame fails THEN the system SHALL record
   `lastError`, continue presenting the previous frame, and SHALL NOT throw.
6. The system SHALL hold 60fps with both player windows open.
7. WHEN audio is silent THEN the system SHALL feed a defined silence vector
   rather than zeros, so the field decays rather than freezing.

### R6 — Corpus

#### Acceptance criteria

1. The project SHALL bundle no fewer than eight presets, **all original**.
2. Every bundled preset SHALL parse with zero warnings and compile with zero
   errors, asserted in CI.
3. The corpus SHALL cover: pure zoom, rotation, warp-dominant, wave-dominant,
   high decay, low decay, and at least one preset that is nearly static.

## Non-functional

- Variables SHALL resolve to indices into a `Float64Array` at **compile** time.
  The per-vertex block runs 1,813 times a frame; it must not touch a string or
  a map in the hot loop.
- `expr.ts`, `preset.ts` and `compose.ts` SHALL NOT reference the DOM, and this
  SHALL be enforced by a separate tsconfig with no DOM lib rather than by
  convention.
- Evaluation SHALL be deterministic given the same source and the same injected
  `rand`.
