# Preset composer — requirements

## Introduction

The composer turns a phrase — "slow underwater drift", "violent red tunnel" —
into a `.milk` preset that runs. It is the one place in the project where a
language model is involved, and it is specified defensively, because a model
writing into an expression language that a GPU consumes is an untrusted input
source with a very quiet failure mode.

The hard constraint: **it must work with no API key, no account and no
network.** A visitor with none of those still gets a preset.

## Requirements

### R1 — Fallback first

**User story:** As a visitor with no key, I want the button to work.

#### Acceptance criteria

1. The system SHALL include a deterministic composer that runs entirely in the
   browser with no network access.
2. WHEN no model is configured THEN the system SHALL use it without reporting
   an error.
3. WHEN a model call fails, times out, or returns nothing usable THEN the
   system SHALL fall back to it and SHALL tell the user which path produced
   the result.
4. `composeDeterministic(prompt)` SHALL return a preset that parses with
   **zero warnings** and compiles with **zero errors**, for any input string,
   including the empty string. This SHALL be property-tested.
5. The deterministic composer SHALL be seeded from the prompt, so the same
   phrase yields the same preset.

### R2 — The grammar is the contract

**User story:** As the engine, I want to be handed equations I can run.

#### Acceptance criteria

1. The system SHALL define `HOUSE_RULES`: the permitted registers, the
   permitted functions, the numeric ranges, and the ~1.0 band convention.
2. `validateLines(lines)` SHALL accept or reject each candidate line
   independently, returning the accepted lines and a reason per rejection.
3. A line SHALL be rejected IF it fails to compile, references a register
   outside the allowed set, calls a function outside the library, or assigns
   outside the documented range.
4. `assemblePreset(lines)` SHALL emit valid `.milk` text with correctly
   numbered blocks and SHALL fill any missing mandatory field from the
   defaults.
5. IF fewer than `MIN_ACCEPTED` (3) lines survive validation THEN the system
   SHALL discard the model's output entirely and use the deterministic
   composer.
   - *Rationale: two surviving lines out of twenty is a preset that technically
     runs and visibly is not what was asked for. Falling back is more honest
     than shipping the fragments.*

### R3 — Model output is untrusted

#### Acceptance criteria

1. Model output SHALL pass through `validateLines` before reaching the engine.
   There SHALL be no path that bypasses validation.
2. Model output SHALL NOT be evaluated as JavaScript, `eval`-ed, or used to
   construct code. It is compiled by our own compiler or discarded.
3. The prompt SHALL be treated as data. Text in it SHALL NOT be able to change
   the system prompt, the house rules, or the validation.
4. The system SHALL cap prompt length and SHALL cap the number of lines
   accepted from a response.
5. Validation SHALL be identical in the browser and in the Worker, by sharing
   one module.

### R4 — Server shape

#### Acceptance criteria

1. The Worker SHALL expose one endpoint, `POST /api/preset`.
2. IF `ANTHROPIC_API_KEY` is bound THEN the system SHALL use the Anthropic API
   with model `claude-opus-5-5`.
3. ELSE IF the `AI` binding is present THEN the system SHALL use Workers AI.
4. ELSE the endpoint SHALL return the deterministically composed preset.
5. The endpoint SHALL return `{ preset, source, warnings, rejected }` so the
   interface can state which path ran.
6. The endpoint SHALL never return a preset that has not been validated.
7. The static site SHALL be fully functional with the Worker absent.

## Non-functional

- The shared module SHALL be DOM-free, enforced by `tsconfig.worker.json`.
- No key SHALL ever reach the client.
- A composed preset SHALL be offered as a download, so it can be kept.
