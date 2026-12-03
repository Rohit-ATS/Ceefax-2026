# How Kiro was used to build Nullwave

Everything described here is in `/.kiro` and can be read in the repository.

| | |
|---|---|
| Steering documents | 6 — 3 always-on, 3 conditional on file pattern |
| Specs | 4, each requirements → design → tasks |
| Agent hooks | 5 |
| Custom agents | 3 |
| MCP servers | 3, with deliberately narrow auto-approval |

---

## The problem this project has, which shaped all of it

Nullwave does not crash. Its bugs are:

- a frame that renders black,
- a skin that loads upside down,
- a control that looks right and is clickable two pixels to the left,
- a preset that renders as a still image.

No stack trace exists for any of them, and three of the four produce output
that looks like a design decision. A codebase like this punishes an assistant
that is confidently approximate — which is exactly what steering documents,
specs with named risks, and hooks that force verification are for.

So the `.kiro` directory here is not an artefact produced to satisfy a rule.
It is how a project with no visible failures was kept honest.

---

## Steering

`.kiro/steering/` — three documents load on every interaction, three load only
when a matching file is open.

| File | Inclusion | What it carries |
|---|---|---|
| `product.md` | always | What Nullwave is, who for, and six non-negotiables |
| `tech.md` | always | Stack, one-way layering, and the rules that have bitten us |
| `structure.md` | always | Layout and conventions |
| `skin-format.md` | `src/{skin,core}/**`, `tools/make-skin.ts` | What `.wsz` archives actually contain |
| `preset-language.md` | `src/milkdrop/**`, `worker/**` | ns-eel semantics |
| `testing.md` | `tests/**`, `src/milkdrop/compose.ts` | Why this project is property-tested |

The conditional ones are the interesting half. `preset-language.md` loads only
when a file under `src/milkdrop/` is open, and it carries the rules that have
no analogue anywhere else in programming:

> **Division by zero yields zero.** Not infinity, not NaN. So does modulo by
> zero. Presets rely on this constantly, because it is how you write a
> guard-free `1/x`. This is the single most important rule in the file.

and:

> `bass`, `mid`, `treb` and `vol` are **divided by a long-run average**, so
> typical music sits near **1.0**. They are *not* 0..1. […] Get this wrong in
> either direction and the symptom is not an error. It is a still image.

Both of these are rules an assistant will get wrong by default, because the
default is sensible and the format is not. Putting them in a file that loads
automatically — rather than re-explaining them in a prompt each time — is the
difference between a correct engine and a plausible one.

The always-on documents carry the things that are true everywhere.
`tech.md`'s "rules that have bitten us" are not style preferences; every entry
is a bug this project had or came within a commit of having:

> **`parseFloat` is not a validator.** It reads a leading number and discards
> the rest, so `0.97*bass` passes as `0.97`. Use `Number()` when the whole
> string must be a number. A property test caught this in the composer.

---

## Specs

`.kiro/specs/` — four features, each in three documents.

| Spec | Named risk in its design |
|---|---|
| `skin-engine` | A control that LOOKS right and is clickable two pixels to the left |
| `milkdrop-engine` | A plausible-looking evaluator silently disagrees with MilkDrop on edge cases |
| `preset-composer` | A model writes twenty plausible lines, two compile, and we ship the two |
| `audio-engine` | The visualiser reacts to the volume knob instead of to the music |

**Requirements** are EARS acceptance criteria under user stories, written to
tolerate what archives actually contain rather than what a sane format would:

> 6. WHEN decoding 32bpp AND the fourth byte of a pixel is zero THEN the
>    system SHALL treat that pixel as **opaque**.
>    - *Rationale: in skin sheets that byte is padding, not alpha. Honouring it
>      makes the entire skin invisible.*

**Design** documents open with a **named risk** and then justify each decision
against it, including the alternatives rejected and *why*:

> **Rejected alternative:** render the default skin directly from drawing code
> and only use the atlas when loading. Simpler by a hundred lines, and it
> leaves the entire format path untested in normal operation.

Each design ends with a verification plan: a table mapping every requirement
to the test that proves it.

**Tasks** are the checklist, each item tagged with the requirement it serves.

### The specs are load-bearing, not decorative

The test suite cites them **by path**, because the named risk is the reason
those tests exist. From `tests/layout.test.ts`:

```
 * The named risk in .kiro/specs/skin-engine/design.md is a control that LOOKS
 * right and is clickable two pixels to the left.
```

and from `tests/expr.test.ts`:

```
 * The named risk in .kiro/specs/milkdrop-engine/design.md is that a
 * plausible-looking evaluator silently disagrees with MilkDrop on edge cases,
 * so presets from the real corpus render subtly wrong and the cause is
 * impossible to see.
```

A reader who wonders why `tests/properties.test.ts` poisons the register file
with NaN before every run finds the answer in the spec, not in a commit
message.

---

## Agent hooks

`.kiro/hooks/` — five. Each exists because a specific class of silent failure
needs a verification step that a person will skip.

**`sprite-atlas-guard`** — on `src/skin/sprites.ts`. The atlas is used in both
directions, so changing a rectangle has two consequences, and changing it in
one direction only produces the named risk exactly. The hook checks the
generator, forbids coordinate literals in `render.ts` and `hotspots.ts`,
checks that no text cell got narrower than 5 pixels per character, and then:

> Run `npm run make:shots`, then read the PNGs in `docs/shots/` and describe
> what you actually see in the changed region. **Do not report success from
> the tests alone** — every layout bug in this project was invisible to the
> tests and obvious in the screenshot.

**`preset-semantics-guard`** — on the expression files. Re-states the eight
ns-eel rules and requires each to be confirmed *by naming the line that
implements it*, not by assertion. It also watches for a specific regression:

> If any property test's `numRuns` was lowered, raise it back — the evaluator
> properties run at 300–500 because the input space is arbitrary ASCII and 100
> runs does not reach the interesting strings.

**`no-borrowed-assets`** — on any file creation. The project's central claim
is that every pixel and every sample is generated from source here. One
committed PNG makes the README false. The hook also catches a runtime
dependency being added, and a web font appearing in the CSS.

**`spec-drift`** — on `.kiro/specs/**`. Specs that describe an older version of
the code are worse than no specs, because they are confidently wrong. The hook
reconciles in both directions and is explicitly told that the spec may be the
thing that is wrong:

> Report mismatches as a list, each as spec-wrong or code-wrong, and say which
> you believe it is.

**`claims-audit`** — on `README.md` and the submission documents. Every number
in a public document must be reproducible by a command in the README. This
hook exists because of a real failure: a "19 kB gzipped" figure was published
that covered JavaScript only, against a real total of 24.0 kB. The hook now
says so by name:

> We have already published a JS-only figure as a total once; do not do it
> again.

---

## Custom agents

`.kiro/agents/` — three, each a working posture rather than a task list.

**`format-archaeologist`** — for the ZIP reader, the BMP codec, the atlas.
Scoped to the format steering document and the four files that parse bytes.

> Tolerate, then record. A format with no specification has no invalid files,
> only files some readers rejected. […] Do not trust a reader tested only
> against its own writer. That proves the two agree and nothing else.

**`preset-wright`** — writes and audits ns-eel equations.

> Therefore you write `zoom = 1.0 + 0.05*max(0, bass - 1)` and never
> `zoom = 1.0 + 0.05*bass`. The second one compiles, runs, and pins at idle.

It also carries the composer's rejection discipline: reject rather than
repair, record the reason, and discard the whole response below three
surviving lines, because two good lines out of twenty is a preset that
technically runs and visibly is not what was asked for.

**`pixel-inspector`** — the only part of the project that looks at the output.

> If you cannot describe it, you have not looked.

Each agent is given a narrow tool set and a short resource list, so it loads
the steering and spec files relevant to its domain and not the rest.

---

## MCP

`.kiro/settings/mcp.json` — `fetch`, `filesystem` and `git`, with
auto-approval scoped to read operations only:

```json
"autoApprove": ["read_file", "list_directory", "search_files"],
"_comment": "Read operations auto-approved; writes deliberately left to
             prompt, so a spec-driven run cannot quietly rewrite the atlas."
```

The `git` server is there because `spec-drift` and `claims-audit` need the
diff to distinguish spec-wrong from code-wrong. Inspection is auto-approved;
commit and push are not.

---

## What specification actually bought

Three things that would not otherwise exist:

**The atlas used in both directions.** The requirement "the atlas SHALL be
used both to cut sprites out of a loaded skin and to place sprites when
generating the built-in one" was written before the generator existed. The
consequence — that the format reader is exercised on every page load instead
of only when someone drops in a file — is a structural property that comes
from stating the requirement, not from writing the code.

**Guarded reads, not just guarded writes.** The requirement said "a compiled
program SHALL return a finite double for any contents of the register file".
*Any contents*. The property test therefore poisons the registers with NaN
before running, which immediately showed that guarding only writes was not
enough, because the register file is shared mutable state. Written as "handle
NaN properly", that is a passing test and a false claim.

**The honest refusal.** `hasShaders: true`, and no HLSL execution. That is in
the spec as a decision with a reason — "a half-working one would render those
presets wrong while claiming to support them" — rather than as a gap someone
later has to discover and explain.
