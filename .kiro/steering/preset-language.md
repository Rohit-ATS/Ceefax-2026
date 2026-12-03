---
inclusion: fileMatch
fileMatchPattern: 'src/milkdrop/**|worker/**'
---

# The preset language, and why it behaves strangely

The expression language in a `.milk` file is **ns-eel**, a small C-flavoured
evaluator. Its edge cases are not bugs to fix — they are the semantics the
entire historical corpus was written against. Change one and presets that
worked for twenty years render wrong.

## The rules, in order of how badly they bite

1. **Division by zero yields zero.** Not infinity, not NaN. So does modulo by
   zero. Presets rely on this constantly, because it is how you write a
   guard-free `1/x`. This is the single most important rule in the file.
2. **Everything is a double.** No integers, no booleans. Comparisons yield
   `1.0` or `0.0`, and conditions test `!= 0`.
3. **Assignment is an expression** and returns the assigned value, so
   `x = y = 3` and `a + (b = 2)` are both legal and both occur.
4. **An unknown identifier is a variable that reads zero**, not an error.
   Presets reference registers that only MilkDrop 2 ever set.
5. **`if(cond, a, b)` evaluates both branches.** It is a function, not a
   conditional. Since there are no side effects we care about, this is safe,
   but it means you cannot use `if` to guard a division — see rule 1 for why
   you do not need to.
6. **`per_frame_N` blocks sort numerically**, so `per_frame_10` runs after
   `per_frame_9`. Lexical sorting is wrong and the failure is silent: the
   preset still renders, just with the equations in the wrong order.
7. **Line continuation**: an equation may be split across numbered keys, and
   the convention is simply that the blocks concatenate in order.

## Our one documented divergence

`-2^2` evaluates to `4` here: unary minus binds tighter than `^`, as in C.
Several languages resolve this the other way and give `-4`. I could not verify
ns-eel's resolution against a reference implementation, so this is **a
documented choice pinned by a test**, not a claim of parity. If anyone
establishes the real answer, change the test first.

## Band normalisation — the detail that decides whether anything moves

`bass`, `mid`, `treb` and `vol` are **divided by a long-run average**, so
typical music sits near **1.0** and the usable range is roughly 0 to 8.

They are *not* 0..1. Every preset ever written assumes this, which is why they
are full of `bass - 1` and `max(0, treb - 1)`: they react to the *delta from
normal*, and that is what makes a visualiser respond to a kick drum instead of
to the volume knob.

Get this wrong in either direction and the symptom is not an error. It is a
still image. Or a preset that pins at maximum and stays there.

Any preset written for this project must follow the convention:

```
per_frame_1=zoom = 1.0 + 0.05*max(0, bass - 1)
```

not

```
per_frame_1=zoom = 1.0 + 0.05*bass        # pinned: bass is ~1 at idle
```

## Totality is a hard requirement

A single non-finite value reaching a GPU uniform blacks out the frame with
nothing in the console. So:

- every arithmetic node clamps non-finite results to zero;
- every variable *read* is guarded, not just every write, because the register
  file is shared mutable state;
- `tryCompile` returns `{ program, error }` and never throws;
- the engine records `lastError` and keeps rendering the previous frame.

These are property-tested over arbitrary source and arbitrary register
contents, NaN and both infinities included. That test is the reason it is safe
to run a preset a stranger dropped in, or one a language model wrote.

## What we deliberately do not do

MilkDrop 2 presets carry HLSL pixel shaders. We parse them, report
`hasShaders: true`, and **do not execute them**. Translating HLSL to GLSL is a
compiler, not a feature, and a half-working one would render those presets
wrong while claiming support. Saying "not supported" is more honest than
rendering it badly.
