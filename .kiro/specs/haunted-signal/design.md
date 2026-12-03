# Spec: haunted-signal — design

## The thesis

Horror here is an *engineering* effect, not an art effect. We already
implemented a correct decoder; a correct decoder failing is frightening for
free. So the haunting is built by pushing the real pipeline out of spec rather
than by adding a spooky layer on top.

Concretely, the three mechanisms are all things that actually happened on air:

1. **Packet dropout.** `renderPage` discards cells with probability
   proportional to degradation, *after* painting their background. This is why
   the result reads as "data lost in transit" rather than "filter applied".
2. **Ghost rows.** The carousel keeps the previously displayed page. Above a
   degradation threshold, a row that "fails to arrive" is filled from that
   previous page instead. Decoders did exactly this, and the half-replaced
   page is the single most uncanny artefact of the medium.
3. **Bit flips in character codes.** Corrupting the code, not the pixels,
   means the ROM renders a real glyph — so text decays into other text. `NEWS`
   becomes `NGWS` becomes `N\x7fWS`. Drawn glitch art cannot do this.

## Where each effect lives

Putting these in the wrong layer is the whole failure mode, so it is stated
explicitly:

| Effect | Layer | Why |
|---|---|---|
| Cell dropout | `render.ts` | It is data loss; background must still paint |
| Row jitter | `render.ts` | Timebase error affects a whole scanline row |
| Byte corruption | `broadcast/carousel.ts` | It happens in transit, before display |
| Ghost rows | `broadcast/carousel.ts` | Requires knowledge of the previous page |
| Noise, roll, persistence | `crt.ts` | Analogue artefacts of the display |

## Ramping

A step change in degradation looks like a CSS transition. The ramp is
exponential towards a target, driven from the same `tick` as the carousel, so
entering page 666 is a slow slide into failure and leaving it is a slow
recovery. 1.5 s minimum (R1.4) because that is roughly how long a real set took
to re-lock.

## Audio

All synthesis, no samples — partly because the rules forbid unlicensed
copyrighted material, and partly because a 15.625 kHz line whistle *is* an
oscillator. Scaled down three octaves to 1.95 kHz so it is audible on laptop
speakers without being painful.

Muted by default with a visible control (R4.4). An autoplaying haunted
soundscape is how you get a judge to close the tab.

## Restraint as a design goal

R5 is in the spec because the temptation is real and the cost is high. A
screamer would make the project worse, less memorable, and potentially
harmful. The effect we want is the one you get from looking at a dead channel
at 3 a.m.: nothing happens, and that is the problem.
