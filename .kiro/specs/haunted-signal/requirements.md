# Spec: haunted-signal — requirements

## Introduction

The Kiroween brief asks for something wicked. The cheap version of that is
dripping fonts and a jump scare. The version worth building uses the fact that
**a dying teletext signal is genuinely eerie all by itself**: rows freeze
half-replaced, the previous page's ghost stays on the phosphor, parity fails
and letters mutate, and the header clock keeps ticking through all of it.

Everything on page 666 is also true, which is the actual source of the dread:
Ceefax ended at 23:30 on 23 October 2012, its last page said "Goodbye, and
thanks for watching", and the engineering reality is that a decoder with no
signal keeps showing you the last thing it received, forever.

## Requirements

### R1 — Degradation model

1. THE SYSTEM SHALL model signal decay as a single value in 0..1 affecting, in
   the correct layer: per-cell packet dropout and row jitter in the rasteriser,
   and noise, roll and persistence in the display stage.
2. THE SYSTEM SHALL drop *cells before rasterisation*, so that a lost cell
   still paints its background — the way a decoder loses data, not pixels.
3. THE SYSTEM SHALL NOT implement decay as a post-process video filter.
4. THE SYSTEM SHALL ramp degradation smoothly when the viewer enters or leaves
   the haunted magazine, over no less than 1.5 seconds.

### R2 — Ghost packets

1. WHEN degradation exceeds a threshold THE SYSTEM SHALL allow rows from a
   previously displayed page to persist into the current page, replacing rows
   that "failed to arrive".
2. THE SYSTEM SHALL corrupt individual text bytes by flipping bits, so that
   the corruption is in the character codes and produces real glyphs from the
   ROM rather than drawn glitches.
3. THE SYSTEM SHALL keep the header clock accurate and ticking throughout.

### R3 — Content

1. THE SYSTEM SHALL state only verifiable facts about the end of Ceefax and
   about how teletext decoders behave.
2. THE SYSTEM SHALL use concealed rows for its most unsettling lines, so that
   REVEAL is the payoff.
3. THE SYSTEM SHALL use flashing red sparingly — once per page at most.

### R4 — Audio

1. THE SYSTEM SHALL synthesise all audio in the Web Audio API with no media
   files, so there is no third-party copyright anywhere in the submission.
2. THE SYSTEM SHALL provide: CRT line whistle at 15.625 kHz scaled to an
   audible octave, mains hum, keypad clicks, and a teletext data burst.
3. WHEN degradation rises THE SYSTEM SHALL detune and add noise to the hum.
4. THE SYSTEM SHALL start muted and SHALL require a user gesture before any
   audio, with a clearly visible control.

### R5 — Restraint

1. THE SYSTEM SHALL NOT use jump scares, screamers, sudden volume increases,
   strobing beyond the teletext flash rate, or any effect that could trigger
   photosensitivity beyond what Level 1 flash already does.
2. THE SYSTEM SHALL confine all haunting to magazine 6, so that the rest of the
   service remains a sober information service.
