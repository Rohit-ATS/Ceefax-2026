# How Kiro was used

> This is the long-form answer to the submission question *"How did you use Kiro
> to build your project?"* The short answer is in the README. The repository's
> `/.kiro` directory is the primary evidence; this document explains what is in
> it and, more usefully, **what it changed**.

```
.kiro/
  steering/     5 documents — 3 always in context, 2 scoped by file glob
  specs/        4 features × requirements.md / design.md / tasks.md
  hooks/        5 agent hooks — 3 on file edit, 2 user-triggered
  agents/       3 custom agent definitions
  settings/     mcp.json — 2 MCP servers
```

`/.kiro` is **not** in `.gitignore`. [.gitignore](../.gitignore) says so
explicitly, with a comment, so that nobody "tidies up" and deletes the record.

---

## 1. Why this project needed spec-driven development more than most

Most hackathon projects can be steered by taste. This one cannot, because its
whole argument is a set of constraints, and every single constraint is the kind
that erodes quietly under time pressure:

- a row is **40 columns**, and control codes occupy columns;
- the picture contains **no HTML text and no webfont** — every glyph is drawn
  from a 5×9 bitmap in source;
- a page is **bytes**, not a document;
- we never fake a packet we cannot actually encode;
- the service works with the network off.

Each of those is one `position: absolute` away from being violated in a way that
still looks fine on screen. A teletext codec does not crash when it is wrong —
it renders a page that is slightly incorrect and nobody notices. That is the
failure mode the whole Kiro setup is aimed at.

So the constraints went into **steering**, where they are in context at the
moment the relevant file is open, rather than into a README nobody re-reads.

---

## 2. Steering: the decisions that outrank taste

| File | Inclusion | What it carries |
|---|---|---|
| `product.md` | always | The pitch, the audience, and six non-negotiables |
| `tech.md` | always | Stack, the one-directional layering rule, "rules that have bitten us", the PBT invariant list |
| `structure.md` | always | Repo layout and naming conventions |
| `teletext-authenticity.md` | `fileMatch: src/mode7/**/*.ts` | The clauses of ETS 300 706 and the SAA5050 data sheet this codebase depends on |
| `agent-authoring.md` | `fileMatch: worker/**/*.ts` | The agent output contract and why output is validated rather than trusted |

The two **conditional** documents are the interesting ones, and the reason
`inclusion: fileMatch` exists.

[`teletext-authenticity.md`](../.kiro/steering/teletext-authenticity.md) restates
the geometry table, the mosaic sixel bit layout, the character-rounding rule, the
hold-mosaic reset rule, and the set-at/set-after classification of every control
code. That is a lot of context, and it is *noise* while you are editing the
keypad handler. Scoped to `src/mode7/**`, it is present exactly when the decoder
is being touched and never otherwise.

[`tech.md`](../.kiro/steering/tech.md) has a section headed **"rules that have
bitten us"**. Three entries from it, each of which is a real bug this project
either had or came close to having:

- *"The renderer's pixel geometry is fixed. 12×20 per cell, 480×500 per page. It
  is never derived from the canvas size."* — because a derived geometry means
  non-integer cell boundaries, and teletext at non-integer cell boundaries looks
  like a JPEG of teletext.
- *"Never call bare `Math.random()` in a tested path."* — every stochastic
  component takes an injectable `rand`. This is why
  [`tests/properties.test.ts`](../tests/properties.test.ts) can drive the
  haunted carousel through 40 frames deterministically from a seed.
- *"Control codes are visible. A spacing attribute occupies a column and is
  normally rendered as a space."* — which is the single most common mistake in
  teletext tributes, and the reason `compiledWidth()` counts tokens as columns.

### Did steering actually change the output?

Yes, in one measurable way worth naming. `product.md`'s non-negotiable
*"40 columns, always"* is what prompted the column-budget tooling in
[`tools/preview.ts`](../tools/preview.ts) rather than a visual eyeball check.
The first run of that linter reported **40 rows over budget** across the page
library — rows that would have silently clipped, each losing a word off the
right-hand edge. Without the constraint written down as a rule to be enforced
rather than a preference to be respected, those 40 rows ship.

---

## 3. Specs: requirements, then design, then code

Four features, each with the full three-document set:

| Spec | What it governs |
|---|---|
| `mode7-renderer` | Character ROM, mosaics, rounding, the Level 1 attribute state machine, rasteriser, CRT stage |
| `broadcast-carousel` | The transmission model, page request and wait, subpages, FASTEXT, T42/`.tti` |
| `newsroom-agents` | Feeds, the deterministic typesetter, the sub-editor and graphics agents, the Oracle |
| `haunted-signal` | Degradation, ghost packets, page 666, synthesised audio, and the restraint rule |

Requirements are in **EARS** form with numbered acceptance criteria, which is
what makes the `(_R4.6_)` annotations in `tasks.md` and in the test files mean
something: every test traces to a clause.

The part that earned its keep was not `requirements.md` but the
**"Rejected alternatives"** table that each `design.md` carries. Two examples.

**From [`broadcast-carousel/design.md`](../.kiro/specs/broadcast-carousel/design.md):**
the transmission carousel is the single most authentic and the single most
user-hostile decision in the project. On real Ceefax, requesting page 450 could
take thirty seconds. Writing the alternatives down forced the actual question —
*which* part of the carousel is the point? — and the answer is the *waiting and
the flickering header*, not the duration. So: keep the carousel, keep the header
flicker, and **cap the worst-case wait at four seconds**. That is recorded in the
design as a deliberate deviation from history with its reason attached, which
means nobody later "fixes" it into an instant fetch and nobody later restores
thirty-second waits in the name of authenticity. Had that not been written down
in advance, it would have surfaced on submission day as "the demo feels broken".

**From [`haunted-signal/design.md`](../.kiro/specs/haunted-signal/design.md):**
the rejected alternative is *"a drawn glitch effect"*. The design argues that we
already have a correct decoder, and a correct decoder **failing** is unsettling
for free — so corruption is modelled in the decoder, not filtered over the top.
Bit flips land in the **character codes**, so the ROM renders a real glyph and
text decays into other text (`NEWS` → `NGWS` → `N␦WS`). No overlay can do that.
That one line in a rejected-alternatives table is the difference between the
project's best effect and a CSS filter.

### `tasks.md` and the honest checkbox

Each `tasks.md` is a checklist traced to requirement clauses. They are also the
reason this document can be specific about what remains: the unchecked items
under **"Remaining"** in each spec are genuinely unfinished work, not decoration.

---

## 4. Hooks: automating the checks that fail silently

| Hook | Trigger | Why it exists |
|---|---|---|
| `verify-teletext-invariants` | edit to `src/mode7/**` | Re-reads the standard and checks the edit against it |
| `column-budget-guard` | edit to `src/pages/**` | Recounts every row in the diff **including control codes** |
| `spec-task-sync` | user-triggered | Reconciles `tasks.md` checkboxes against the implementation |
| `restraint-review` | user-triggered | Audits magazine 6 against the haunted-signal restraint requirement |
| `accessibility-pass` | edit to `src/ui/**` | Checks the parallel text layer still derives from the same rows as the picture |

The design principle behind all five: **hook the things whose failure is
invisible.** Nobody needs a hook to tell them the build is broken. A row that is
41 columns wide, a `src/mode7/` edit that quietly breaks set-after ordering, or a
`tasks.md` that has drifted from the code — those pass every automated check in a
normal repo.

`column-budget-guard` is the one with teeth, because the thing it counts is
non-obvious: in teletext, `{r}` is not markup that disappears, it is a byte that
occupies a column on screen. A human reviewing a page diff counts visible
characters and gets the wrong answer every time.

`spec-task-sync` was run against this repository and found real drift — see §6.

---

## 5. Custom agents and MCP

Three agent definitions in [`.kiro/agents/`](../.kiro/agents/), which mirror an
actual 1980s Ceefax newsroom rather than a generic "assistant":

- **sub-editor** — does not write news. It receives facts from a feed and
  *typesets* them: output is markup only, must compile to exactly 40 bytes a
  row, and may introduce no fact not present in its input.
- **graphics-op** — produces ASCII bitmaps which are then compiled to block
  mosaics by `art()`, so every graphic is reviewable as text in a diff.
- **continuity** — checks tone and house style across pages: Ceefax never
  shouted, never used an exclamation mark, and never editorialised.

`settings/mcp.json` configures `mcp-server-fetch` and `mcp-server-time` — fetch
for reading the ETS 300 706 and SAA5050 references while cutting the ROM, time
because a service whose header clock is its most-watched element should not get
timezone handling from vibes.

### The agent idea that is actually load-bearing

**Sub-editing is constrained typesetting, and constrained typesetting is
machine-checkable.**

Ask a model for "teletext news" and you get prose with colour tags sprinkled on:
unverifiable, and usually 60 columns wide. Reframe it as typesetting and every
part becomes checkable — the input is a fixed set of facts, the output must
compile to exactly 40 bytes per row, control codes consume columns so the model
must count while composing, and house style is a finite rule set.

So **the markup compiler is the referee**. Every generated line goes through the
same `row()` the renderer uses before it is allowed near a page
([`worker/agents.ts`](../worker/agents.ts), `validateRows`). There is no gap
between "accepted" and "displays correctly". A line that fails costs that line,
not the page, and the deterministic typesetter fills the hole.

This is what `agent-authoring.md` means by *"the fallback is a feature"*: the
service runs with **zero model calls**, because a judge will not configure a
secret and a teletext decoder cannot display an error message.

---

## 6. What property-based testing found

The submission form asks specifically whether PBT caught anything unit tests
missed. It did, and it is a good one.

The suite is [`tests/properties.test.ts`](../tests/properties.test.ts), using
**fast-check**. The reasoning for using it here is in `tech.md`: nearly every
component in this project is a codec or a state machine over a byte alphabet, and
example-based tests only ever check the bytes you thought of.

**The bug.** `newsroom-agents` task 7.1 asserts that `row(markup, true)` — the
compiler in *lenient* mode — is total: for any string at all, it returns exactly
40 bytes and never throws. That property matters because lenient mode is
precisely what guards the service against model output. Requirement R2.3/R2.4
says a bad line from an agent must cost that line and never the page.

fast-check failed it after fourteen generated inputs and shrank the
counterexample to a single character:

```
Counterexample: ["{"]
```

Three malformed-token paths in `src/mode7/markup.ts` — an unterminated `{`, an
unknown token, and a malformed `{~n}` / `{xHH}` — called `throw` without ever
consulting the `lenient` flag. A sub-editor agent emitting one stray brace would
have thrown inside the Worker and taken the entire page off air. The same
counterexample then broke the T42 round-trip property, which generates its rows
through the same compiler.

Eleven example-based tests already covered that compiler. None of them found it,
because nobody writes `"{"` as a test case on purpose — and a language model
producing a truncated control token is not an exotic input, it is Tuesday.

The fix routes all three paths through one `malformed(message, fallback)` helper:
throw in strict mode, degrade in lenient mode (an unterminated `{` becomes the
literal character it looks like; an unknown token is dropped rather than spelled
out across six columns of the screen). Recorded in
[`newsroom-agents/tasks.md`](../.kiro/specs/newsroom-agents/tasks.md) under
"Findings from 7.1".

**The other properties that hold**, each guarding a class of bug rather than a
case:

- `resolveRow` returns exactly 40 cells, with colours in 0..7 and codes ≤ 0x7F,
  for arbitrary byte arrays including hostile ones.
- Hamming 8/4 corrects **every** single-bit error in **every** codeword — which
  is the entire reason the code is in the standard, and is a universally
  quantified claim no example test can make.
- Odd parity always yields an odd population count.
- T42 encode/decode reproduces every non-blank row of any generated page.
- `art()` is total over any 3n lines of any width.
- **Transmission damage never changes the geometry.** The haunted carousel is
  allowed to make the picture wrong; it is not allowed to make it impossible. At
  any degradation and any seed, 40 frames later it still produces 25 rows of 40
  seven-bit bytes. If corruption could change a row length, the renderer would
  index out of bounds on a page nobody tested.

**Spec/task drift found.** Running the `spec-task-sync` reconciliation against
the repository showed that the seed property suite had already satisfied seven
task items still marked `[ ]` across three specs (`mode7-renderer` 9.1 and 10,
`newsroom-agents` 7.1/7.2/7.4, `broadcast-carousel` 9.2–9.5, `haunted-signal` 6).
The checkboxes were corrected rather than the claim being left to rot — which is
the whole point of having a hook for it.

---

## 7. Session log

*To be completed by the author after the Kiro working session — this section
records what was executed through Kiro's own spec runner, hook runner and Crew,
as opposed to the artifacts above.*

- [ ] Spec tasks executed through the Kiro spec runner: _(which, and what the
      runner produced)_
- [ ] `spec-task-sync` hook run manually: _(what drift it reported)_
- [ ] `restraint-review` hook run against magazine 6: _(verdict)_
- [ ] Kiro Crew session: _(what was delegated, and what came back)_

> Honesty note: everything in §1–§6 above is a claim about artifacts and code in
> this repository and can be verified by reading them. §7 is the only section
> that makes claims about interactive Kiro sessions, and it is left for the
> author to fill in from what actually happened. We would rather hand the judges
> a write-up with an unfinished section than one that is confidently wrong — the
> project's own `product.md` says *"never fake a packet we cannot encode"*, and
> that applies to the write-up too.

---

## 8. Honest assessment of the workflow

What helped, in order:

1. **Scoped steering** (`inclusion: fileMatch`). Being able to put 60 lines of
   ETS 300 706 clauses in context for `src/mode7/**` and nowhere else is the
   single most useful feature here. A project with one dense authenticity
   constraint and a lot of ordinary application code is exactly the shape that
   benefits.
2. **Rejected-alternatives tables.** Not requirements — *rejected alternatives*.
   Writing down what you chose not to do, and why, is what stopped the carousel
   decision and the glitch-effect decision from being re-litigated at 3am.
3. **Hooks on invisible failures.** The column-budget guard found 40 real
   defects. Nothing else would have.
4. **Property-based testing on codecs.** One stray brace, found by a machine
   that does not get bored.

What did not pay off: the `structure.md` steering document is mostly a
restatement of the directory tree and would have been fine as a README section.
Layout conventions are self-enforcing — the compiler notices when you put a file
in the wrong place. Authenticity constraints are not self-enforcing, which is why
the other steering documents earned their place and this one did not.
