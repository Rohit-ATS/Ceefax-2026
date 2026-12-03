# Audio engine — design

## The named risk

**The visualiser reacts to the volume knob instead of to the music.**

It is the same bug twice over. Hand the engine a raw RMS and loud tracks pin
every preset at maximum while quiet ones look dead. Normalise to 0..1 and the
entire historical preset corpus — written against ≈1.0 — renders as a still
image. Both failures look like a design decision rather than a bug.

## The graph

```
source -> preamp -> [10 biquads] -> gain -> panner -> destination
                                      |
                                      +-> analyser  (waveform, spectrum)
                                      +-> bass/mid/treb splits -> RMS
```

Built once in the constructor, reconfigured per track. Rebuilding the graph
per track is the standard way to get clicks between tracks.

## Decision 1 — normalise to ≈1.0, not to 0..1

```ts
const averageRate = 1 - Math.exp(-dt / 12);
band.average += (r - band.average) * averageRate;
band.value = Math.max(0, Math.min(8, r / Math.max(0.02, band.average)));
```

Three details, each of which has a symptom if removed:

- **`/ average`** — makes the output a *delta from normal*, so a kick drum
  moves the picture and the volume knob does not. Remove it and loud music
  pins everything.
- **`/ 12`** — a twelve-second time constant. Shorter and the average chases
  the beat, cancelling the thing we are trying to measure. Longer and a change
  of track takes a minute to settle.
- **`Math.max(0.02, …)`** — silence drives the average towards zero; without
  the floor, the first sample after silence divides by ~0 and the preset
  explodes. (Division by zero in the *expression* language gives zero; this is
  TypeScript, where it gives `Infinity`.)
- **clamp to 8** — a transient after silence can still spike. Eight is roughly
  where real presets stop being interesting anyway.

## Decision 2 — the track is synthesised, with structure

A seeded synthesiser producing sections of differing energy. Not a loop: the
tour runs 158 seconds, and 158 seconds of one bar makes the visualiser look
broken rather than the music look repetitive.

**Consequence:** no audio files, no licensing question, and a signal designed
to exercise the analyser — real bass, real transients, real top end.

## Decision 3 — the response curve is interpolated

Ten band gains, cosine-interpolated across the window width. Straight segments
between ten points look like a chart; the original drew a curve, and the curve
is what makes the window read as that window.

## Verification plan

| Requirement | How |
|---|---|
| R2.2 | unit: same seed → identical samples |
| R3.5 | `tests/layout.test.ts` pins the curve's sampled points |
| R4.2 | unit: the normaliser at silence, at a step, and at sustained input |
| R4.3 | unit: a step out of silence must not produce a non-finite value |
| R4.5 | unit: sustained silence decays to zero |
