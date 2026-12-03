# Preset composer — design

## The named risk

**A model writes twenty plausible lines, two of them compile, and we ship the
two.** The result runs. It looks intentional. It is not the preset that was
asked for, and nothing in the system can tell the difference between "the
model did well" and "the model did badly and we salvaged scraps".

The second named risk: a composed preset is the one place where text from
outside reaches a GPU through an expression compiler. Any path that skips
validation is a vulnerability, not a bug.

## Shape

```
src/milkdrop/compose.ts      SHARED, DOM-free
  HOUSE_RULES                allowed registers, functions, ranges, convention
  validateLines(lines)       -> { accepted, rejected: [{line, reason}] }
  assemblePreset(lines)      -> .milk text, blocks numbered, defaults filled
  composeDeterministic(p)    -> .milk text, seeded from the prompt

worker/compose.ts            model paths only
  viaAnthropic(env, prompt)  claude-opus-5-5
  viaWorkersAi(env, prompt)  @cf/meta/llama-3.1-8b-instruct
  composePreset(env, prompt) try model -> validate -> MIN_ACCEPTED -> fallback
```

## Decision 1 — three tiers, descending

Anthropic → Workers AI → deterministic. Each tier is strictly optional and the
last needs nothing at all.

**Consequence, and the reason:** the demo cannot break in front of a judge.
There is no "the API was down" story available, because the bottom tier is a
seeded PRNG and a grammar. The site works as pure static files.

## Decision 2 — validation is shared, not duplicated

`validateLines` lives in `src/milkdrop/compose.ts`, which both the browser
bundle and the Worker import. `tsconfig.worker.json` compiles it with no DOM
lib, so an accidental `document` reference fails the build rather than failing
at the edge.

**Rejected:** validate in the Worker only. The browser fallback would then run
unvalidated, which is the bypass path R3.1 forbids.

## Decision 3 — validate per line, then judge the whole

Each line is compiled in isolation against a fresh register file and checked
against the house rules. A rejection is recorded with a reason rather than
silently dropped, so the interface can show what the model got wrong — which
is the interesting part of the feature.

Then the *count* decides: fewer than three survivors and the whole response is
discarded. Per-line validation keeps a good response from being lost to one
bad line; the threshold keeps a bad response from being presented as a good
one.

## Decision 4 — the prompt is data

The user's phrase is interpolated into a fixed system prompt as a quoted
string, and nothing it says changes `HOUSE_RULES` or the validator. The
validator is the actual boundary; the system prompt is only an optimisation
that makes the model's output more likely to pass it.

This is the right order of defences. A prompt-level instruction not to emit
bad equations is advice. The compiler rejecting them is enforcement.

## Decision 5 — the deterministic composer is a real feature

It is not a stub. It reads the prompt for mood words — slow, fast, red, deep,
sharp, calm, violent — seeds a PRNG from the string, and picks coherent
parameter ranges, emitting equations in the house grammar with the ~1.0 band
convention applied.

Property-tested: for **any** prompt, zero parse warnings and zero compile
errors. That property is what makes the fallback trustworthy enough to be the
default rather than the apology.

## Verification plan

| Requirement | How |
|---|---|
| R1.4 | property: any prompt → 0 warnings, 0 compile errors |
| R1.5 | unit: same prompt twice → identical output |
| R2.2 | unit: a known-bad line is rejected with its reason |
| R2.3 | unit: unknown register, unknown function, out-of-range assignment |
| R2.5 | unit: two valid lines → fallback used, `source` says so |
| R3.1 | the worker has no code path from response to output that skips it |
| R4.4 | unit: no bindings → deterministic preset, HTTP 200 |
