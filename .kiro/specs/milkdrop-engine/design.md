# MilkDrop engine — design

## The named risk

**A plausible-looking evaluator silently disagrees with MilkDrop on edge
cases, so presets from the real corpus render subtly wrong and the cause is
impossible to see.**

Expand that, because it is the whole design rationale:

- `1/0` gives `Infinity` instead of `0` → one vertex goes to infinity → the
  whole mesh degenerates → black frame, no error.
- `per_frame_10` runs before `per_frame_9` → the preset renders, beautifully,
  and is not the preset the author wrote.
- bands handed over as 0..1 instead of ~1.0 → everything compiles, everything
  runs, and the image **does not move**.
- `parseFloat('0.97*bass')` → `0.97` → a reactive preset becomes a constant.

None of these produce an error. Three of the four produce a picture that looks
deliberate. This is why the engine is specified by *properties* and *rules*
rather than by examples, and why the rules are written down in
`.kiro/steering/preset-language.md` where they load automatically whenever
anyone opens a file in `src/milkdrop/`.

## Pipeline

```
.milk text
  -> parsePreset          lenient; numeric block sort; never throws
  -> tryCompile per block ExprError or a program; never anything else
  -> Registers            name -> index into one Float64Array
  -> per-frame run        once a frame
  -> per-vertex run       48*36 = 1,728 vertices, 1,813 with the border
  -> WebGL2               warp mesh + feedback, ping-pong, waveform on top
```

## Decision 1 — compile to closures, not an AST walk

`compile` returns a tree of JavaScript closures, each capturing the indices it
needs. No interpreter dispatch, no string lookup, no map access per node.

**Consequence:** the per-vertex block is fast enough to run 1,813 times at
60fps without a JIT-hostile hot loop, and the clamping rules live at the node
that produced the value rather than in a wrapper that has to guess.

**Rejected:** generating source and calling `new Function`. Faster still, and
it means arbitrary preset text becomes arbitrary JavaScript. Not for a file
format people download from strangers.

## Decision 2 — clamp at the node

```ts
const parseMultiplicative = (): Node =>
  binary(parsePower, ['*', '/', '%'], (op, a, b) => {
    if (op === '*') return a * b;
    if (b === 0) return 0;         // the ns-eel rule
    return op === '/' ? a / b : a % b;
  });
```

and on every variable **read**, not just every write:

```ts
return (regs) => {
  const v = regs[slot]!;
  return Number.isFinite(v) ? v : 0;
};
```

The read guard looks redundant — if every write is clean, every read is clean.
It is not: the register file is shared mutable state, written by other
equation blocks and by the host. Guarding only writes makes the totality claim
false in exactly the case that matters.

## Decision 3 — nothing throws past the boundary

`tryCompile` returns `{ program, error }`. The engine records `lastError` and
keeps presenting the previous frame. A preset that fails is a preset that does
not change the picture, not a page that dies.

## Decision 4 — normalise bands to ~1.0

```ts
const averageRate = 1 - Math.exp(-dt / 12);
band.average += (r - band.average) * averageRate;
band.value = Math.max(0, Math.min(8, r / Math.max(0.02, band.average)));
```

This is the load-bearing line of the audio side. It is what makes presets
react to *a kick drum* rather than to *how loud the track is*, and it is the
convention the entire historical corpus was written against. The `0.02` floor
stops silence from dividing by a vanishing average.

## Decision 5 — do not execute HLSL

MilkDrop 2 presets carry pixel shaders. We parse them, report `hasShaders`,
and do not run them. Translating HLSL to GLSL is a compiler; a half-working one
renders those presets wrong while claiming to support them. "Not supported" is
the honest output.

## Verification plan

| Requirement | How |
|---|---|
| R1.2 | property: `a / b` is finite for arbitrary doubles incl. 0, NaN, ±∞ |
| R1.9 | unit test, pinning the documented choice |
| R2.1 | property, 500 runs: only `ExprError` escapes, over arbitrary ASCII |
| R2.2 | property, 500 runs: `tryCompile` never throws |
| R2.3 | property, 500 runs: finite output with a **poisoned** register file |
| R2.4 | the same property; the poison is what tests the read guard |
| R3.2 | unit test with blocks 1..12 in shuffled order |
| R3.4 | unit test: `'0.97*bass'` must not be read as a number |
| R4.2 | unit test on the band normaliser at silence, step, and sustained input |
| R6.2 | CI asserts every bundled preset: 0 warnings, 0 compile errors |

The properties are the specification. The unit tests pin the cases a property
cannot express.
