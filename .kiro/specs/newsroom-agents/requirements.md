# Spec: newsroom-agents — requirements

## Introduction

Teletext was made by sub-editors. A journalist's copy arrived and somebody cut
it to fit 40 columns by 23 rows, chose which figures went in cyan, and drew the
weather symbols out of block graphics. That job was abolished along with the
service.

This spec puts language models on that desk. The interesting part is not
"AI writes the news" — it is that the task is *constrained typesetting*, a
genuinely hard generation problem with a machine-checkable result, which is a
far better use of a model than asking it for prose.

## Requirements

### R1 — Live sources, no keys

1. THE SYSTEM SHALL source all factual content from public feeds requiring no
   API key, so that the deployed service works for any judge without
   configuration.
2. THE SYSTEM SHALL use: Hacker News (technology), Wikipedia current events,
   Open-Meteo (weather), USGS (earthquakes), Open Notify / ISS (space),
   CoinGecko (crypto), and exchange-rate and index data where freely available.
3. WHEN a feed fails THE SYSTEM SHALL serve the last good page for that number
   and SHALL NOT surface the failure to the viewer.
4. THE SYSTEM SHALL attribute every page to its source on the page itself.

### R2 — The sub-editor agent

**User story:** As a reader, I want a dense, scannable page that uses the grid
well, so that 1 kB tells me as much as a megabyte of web page.

1. THE SYSTEM SHALL pass the agent the feed data, the target page number, the
   house style, and the remaining row budget.
2. THE SYSTEM SHALL require the agent to emit **only** rows in the project's
   authoring markup, and SHALL reject any other output.
3. THE SYSTEM SHALL validate every generated row through the markup compiler
   before it reaches a page.
4. WHEN a generated row fails to compile or exceeds 40 columns THE SYSTEM SHALL
   drop that row and substitute the deterministic typesetter's output for it.
5. THE SYSTEM SHALL NOT permit the agent to introduce any fact, figure, name or
   date that is not present in the feed data passed to it.
6. THE SYSTEM SHALL apply house style: double-height yellow headline, white
   body, cyan figures, flashing red for warnings, green attribution.

### R3 — The deterministic fallback

1. THE SYSTEM SHALL implement a non-AI typesetter that word-wraps and colours
   feed data to house style.
2. THE SYSTEM SHALL use the fallback WHEN no model is configured, WHEN the
   model call fails, WHEN it exceeds its time budget, or WHEN its output fails
   validation.
3. THE fallback output SHALL be good enough to ship unattended.

### R4 — The Oracle (page 401)

1. THE SYSTEM SHALL accept a free-text question entered on page 401 using the
   numeric keypad metaphor and a text field.
2. THE SYSTEM SHALL answer in at most 14 rows of teletext, typeset to house
   style.
3. WHEN no model is available THE SYSTEM SHALL answer from a bundled corpus of
   teletext and broadcast history, so that the page is never dead.
4. THE SYSTEM SHALL present the answer as a page in the carousel, with page
   wait, like any other page.

### R5 — Graphics from data

1. THE SYSTEM SHALL draw bar charts for market and index data using separated
   block mosaics.
2. THE SYSTEM SHALL draw a weather map using contiguous block mosaics with
   per-region symbols.
3. THE SYSTEM SHALL generate all graphics from an ASCII bitmap intermediate, so
   that they are reviewable in source and diffable in git.

### R6 — Cost and cadence

1. THE SYSTEM SHALL regenerate live pages on a fixed cycle, not per request.
2. THE SYSTEM SHALL cache generated pages and serve every viewer the same
   cached page for its dwell period.
3. THE SYSTEM SHALL function with zero model calls if no key is present.
