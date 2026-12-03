---
inclusion: always
---

# CEEFAX 2026 — product steering

## What we are building

A faithful resurrection of broadcast teletext as a live, AI-authored
information service. Not a retro theme: the actual medium, rebuilt — character
ROM, Level 1 attribute semantics, Hamming-protected packets, a rotating
carousel — and then fed with 2026 data by a newsroom of agents.

Category: **Resurrection** (Kiroween 2026).

## The one-sentence pitch

Teletext was the fastest, cheapest and most accessible information service ever
built, and we switched it off; CEEFAX 2026 switches it back on, with language
models working the sub-editor's desk.

## Who it is for

- People on bandwidth that modern web pages have abandoned — a news homepage is
  3–6 MB, a teletext page is under 1 kB.
- People who need information to survive infrastructure failure: blackouts,
  disasters, censorship, ships, remote clinics, deep rural.
- Screen reader users. Teletext is a literal character grid; it reads aloud
  losslessly, with no DOM archaeology.
- Anyone who remembers waiting for page 302 to come round.

## Non-negotiables

These are product decisions, not implementation details. Do not "improve" them.

1. **40 columns × 25 rows.** Never widen, never scroll, never reflow. If copy
   does not fit, the sub-editor cuts it. The constraint is the product.
2. **No webfonts, ever.** Glyphs come from our hand-cut SAA5050 bitmap ROM. A
   webfont would be an impression of teletext; the ROM is teletext.
3. **No HTML text in the picture.** Everything inside the frame is rasterised
   from teletext bytes. The accessibility layer is a *parallel* text export of
   those same bytes, never a second source of truth.
4. **Pages are bytes, not documents.** Every page must survive a round trip
   through `.tti` and through T42 packets. If a feature cannot be expressed in
   40 bytes a row with spacing attributes, we do not ship the feature.
5. **Never fake a packet we cannot encode.** If it appears on screen it must be
   encodable for a real inserter. No decorative pseudo-teletext.
6. **The service works with the network off.** The carousel keeps cycling on
   cached pages. Degrade, never blank.

## Tone

Dry, factual, broadcast. Teletext never shouted. The horror on page 666 works
because everything around it is utterly deadpan and everything stated is true:
Ceefax really ended at 23:30 on 23 October 2012, and its last page really did
say "Goodbye, and thanks for watching."

## What "done" looks like

A stranger can open the URL, type `101`, wait for the page to come round, read
real news typeset into blocks by an agent, press a colour key, find page 666 by
accident, and feel something.
