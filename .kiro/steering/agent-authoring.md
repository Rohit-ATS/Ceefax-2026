---
inclusion: fileMatch
fileMatchPattern: 'worker/**/*.ts'
---

# Steering for the newsroom agents

The agents in `worker/` are sub-editors on a 1974 subbing desk. They are not
chatbots and their output is not prose — it is markup that compiles to exact
40-byte teletext rows.

## The contract every agent works to

1. Output **only** rows in our authoring markup. No markdown, no JSON prose,
   no commentary, no apology.
2. A row is at most 40 columns **including control codes**. `{r}` costs a
   column. The model is told this in the prompt and the compiler enforces it
   in `lenient` mode so an overrun clips rather than blanking the page.
3. Rows 1–23 only. The header and the FASTEXT strip are ours.
4. House style: headline in double-height yellow, body in white, figures in
   cyan, warnings in flashing red, attribution in green. Sentence case for
   copy, caps for headlines.
5. Never invent a fact, a figure or a date. Everything on a page must come
   from the feed passed in. A sub-editor cuts; it does not write.

## Why the output is validated, not trusted

Models miscount columns. Every generated row goes through `row(markup, true)`
before it reaches a page, and any row that still fails validation is dropped
and replaced with the deterministic fallback typesetter. A page that is
slightly sparse is fine; a page that fails to compile is not. The service must
never show an error — a teletext decoder cannot.

## Fallback is a feature, not a safety net

The deterministic typesetter (`wrap` + house-style colouring) must be good
enough to ship on its own. If the model is unavailable, over budget, or
talking nonsense, the page still goes out and still looks like Ceefax. We
measure the agents against that baseline, not against a blank screen.

## Cost discipline

Pages are regenerated on a cycle, not per request, and cached. One agent call
produces one page that is then broadcast to every viewer for its whole dwell
time — which is exactly how a real teletext service worked, and why it was
cheap.
