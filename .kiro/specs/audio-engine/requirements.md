# Audio engine — requirements

## Introduction

The audio engine plays a track, applies a ten-band equaliser, and measures the
signal for the visualiser and the analyser. It also **generates** the default
track, because the project ships no media files.

## Requirements

### R1 — Playback

1. The system SHALL play a user-supplied file via `decodeAudioData`.
2. WHEN no file is supplied THEN the system SHALL play a synthesised track.
3. The system SHALL support play, pause, stop, seek, and previous/next.
4. The system SHALL report position and duration to the display, formatted as
   `MM:SS`, and SHALL support the count-down display mode.
5. IF decoding fails THEN the system SHALL report it in the title display and
   SHALL remain usable.

### R2 — The generated track

**User story:** As the project, I ship no audio files, so the default track has
to be synthesised.

1. The system SHALL synthesise a track with clear bass, mid and treble content,
   so that the visualiser and analyser visibly respond.
2. It SHALL be deterministic, from an injected `rand`.
3. It SHALL have structure — sections with differing energy — rather than a
   loop, so that a 158-second tour is not 158 seconds of the same thing.
4. Buffers SHALL be typed `Float32Array<ArrayBuffer>` so `copyToChannel`
   accepts them.
5. The repository SHALL contain no audio files.

### R3 — Equaliser

1. The system SHALL provide ten bands at 60, 170, 310, 600, 1 k, 3 k, 6 k,
   12 k, 14 k and 16 kHz.
2. Each band SHALL be a `BiquadFilterNode`: lowshelf, eight peaking, highshelf.
3. Range SHALL be ±12 dB, with a preamp.
4. The system SHALL provide an enable toggle and an auto flag.
5. The response curve drawn in the equaliser window SHALL be derived from the
   band gains by cosine interpolation, not drawn as straight segments.

### R4 — Analysis

1. The system SHALL expose `bass`, `mid`, `treb` and `vol`.
2. Each SHALL be divided by a running average (≈12 s time constant) so typical
   material reads ≈ **1.0**, clamped to `[0, 8]`.
3. The divisor SHALL be floored at 0.02.
4. The system SHALL expose a 512-sample waveform and a spectrum for the
   analyser.
5. WHEN silent THEN the analysis SHALL decay to zero rather than hold.

### R5 — Panning and volume

1. Volume SHALL be a `GainNode`, 0–100 mapped to the 28-frame slider.
2. Balance SHALL be a `StereoPannerNode`, −100..+100 to the 38-frame slider.
3. The mono/stereo lamps SHALL reflect the actual channel count of the track.

## Non-functional

- The graph SHALL be built once and reconfigured, never rebuilt per track.
- `AudioContext` SHALL be created on the first user gesture, per browser policy.
- No `Math.random()`: all randomness injected.
