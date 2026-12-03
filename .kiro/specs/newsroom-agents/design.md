# Spec: newsroom-agents — design

## Why this is a typesetting problem, not a writing problem

Ask a model for "teletext news" and you get prose with some colour tags
sprinkled on. The output is unverifiable and usually 60 columns wide.

Reframed as typesetting, every part of it becomes checkable:

- the input is a fixed set of facts from a feed
- the output is markup that must compile to exactly 40 bytes a row
- control codes consume columns, so the model must *count* while composing
- house style is a finite set of rules we can inspect the output against

So the compiler is the referee. `row(markup, true)` is run on every generated
line before it is allowed near a page, and a failure costs that one row rather
than the page. This is the single most important design decision in the spec:
**the model's output is validated by the same code path that renders it**, so
there is no gap between "accepted" and "displays correctly".

## The newsroom

Four roles, deliberately separate so each has one small prompt and one
checkable output:

| Agent | Input | Output | Page |
|---|---|---|---|
| `editor` | all feeds | which stories lead, in what order | 101 |
| `sub-editor` | one story + row budget | markup rows | 101/102 |
| `graphics` | a series of numbers | mosaic bitmap rows | 201/202 |
| `oracle` | a viewer question | ≤14 markup rows | 401 |

Separation also means a failure is local: a bad `graphics` run loses a chart,
not the bulletin.

## Prompt construction

The prompt is assembled from the steering document
`.kiro/steering/agent-authoring.md` plus a machine-generated section listing
the exact tokens available and their column cost. Keeping the house rules in
steering rather than in the source means the same document governs both the
agents at runtime and Kiro while it writes the code that calls them — the
project's style is stated once.

## Model access

`worker/index.ts` supports, in order of preference:

1. Cloudflare Workers AI via the `AI` binding — no key to manage, free tier.
2. An Anthropic key in `env.ANTHROPIC_API_KEY`, if the operator sets one.
3. The deterministic typesetter.

Tier 3 is the default and is tested. The deployed demo must be fully
functional with no secrets configured at all, because a judge will not
configure secrets.

## Caching and cadence

Pages regenerate every 10 minutes on a `scheduled` trigger, writing to the KV
cache; `/api/pages` only ever reads the cache. A viewer request therefore never
waits on a model, and 1 000 viewers cost exactly what 1 viewer costs — which is
the economics of broadcast, recovered.

## Rejected alternatives

| Option | Why not |
|---|---|
| Model emits raw teletext bytes | Models cannot reliably emit 0x00–0x1F; unreadable in logs; no way to review a page in a diff. |
| Model emits JSON cells | Verbose, ~20× the tokens, and loses the column-counting discipline that makes the output good. |
| One agent for everything | One long prompt, unlocalised failures, and no way to tell which part went wrong. |
| Generate per viewer request | Cost scales with viewers, which is precisely the modern failure mode teletext did not have. |
| Let the model write copy | Unverifiable claims on a news page. The agent cuts; it does not write. |
