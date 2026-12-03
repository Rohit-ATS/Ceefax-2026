/**
 * The built-in track, synthesised from source.
 * ----------------------------------------------------------------------------
 * A visualiser with nothing to visualise is a screenshot. But shipping music
 * means shipping somebody's copyright, and a demo video with a borrowed track
 * is a rules problem in every competition and a takedown everywhere else.
 *
 * So the player generates its own. This file writes PCM samples directly --
 * kick, snare, hat, bass, pad, arpeggio -- into a stereo buffer. There are no
 * media files in this repository, and the result is original by construction.
 *
 * It is also DETERMINISTIC: same seed, same samples, byte for byte. That makes
 * it testable, which matters because "the visualiser looks wrong" and "the
 * track changed" are otherwise impossible to tell apart.
 *
 * It is deliberately not trying to be good music. It is trying to be a signal
 * with a clear beat, a moving bass line and bright transients, because those
 * are what a visualiser has opinions about.
 */

export interface TrackSpec {
  sampleRate: number;
  /** Beats per minute. */
  bpm: number;
  /** Length in bars of 4 beats. */
  bars: number;
  seed: number;
}

export const DEFAULT_TRACK: TrackSpec = {
  sampleRate: 44100,
  bpm: 112,
  bars: 16,
  seed: 0x6c6c616d,
};

export interface Track {
  // Explicitly ArrayBuffer-backed, not ArrayBufferLike: `copyToChannel` will
  // not accept a possibly-shared buffer, and the error it gives is four lines
  // of variance complaint that says nothing about the cause.
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
  sampleRate: number;
  /** Seconds. */
  duration: number;
  title: string;
}

/**
 * A small deterministic generator. Never `Math.random()`: a track that differs
 * between runs cannot be used as a test fixture, and the project's steering
 * forbids unseeded randomness in any tested path.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semitones above A0, as frequency. */
const note = (semitone: number): number => 27.5 * Math.pow(2, semitone / 12);

/* A natural minor scale, as semitone offsets from the root. */
const MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
/* Four chords, as scale degrees. i - VI - III - VII, the one everybody uses. */
const PROGRESSION = [0, 5, 2, 6];

export function composeTrack(spec: TrackSpec = DEFAULT_TRACK): Track {
  const { sampleRate, bpm, bars, seed } = spec;
  const rand = mulberry32(seed);

  const beatsPerBar = 4;
  const secondsPerBeat = 60 / bpm;
  const totalBeats = bars * beatsPerBar;
  const length = Math.ceil(totalBeats * secondsPerBeat * sampleRate);

  const left = new Float32Array(length);
  const right = new Float32Array(length);

  /** Mix a sample in, with a stereo position in -1..1. */
  const mix = (index: number, value: number, pan = 0): void => {
    if (index < 0 || index >= length) return;
    const l = (1 - pan) * 0.5 + 0.5;
    const r = (1 + pan) * 0.5 + 0.5;
    left[index] = left[index]! + value * l * 0.5;
    right[index] = right[index]! + value * r * 0.5;
  };

  const beatToSample = (beat: number): number => Math.floor(beat * secondsPerBeat * sampleRate);

  /* ---------------------------------------------------------------------- */
  /* Voices                                                                 */
  /* ---------------------------------------------------------------------- */

  /** Kick: a sine whose pitch falls fast. The classic 808-ish thump. */
  const kick = (atBeat: number, gain = 1): void => {
    const start = beatToSample(atBeat);
    const dur = Math.floor(0.28 * sampleRate);
    let phase = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 14);
      const freq = 120 * Math.exp(-t * 28) + 42;
      phase += (freq * 2 * Math.PI) / sampleRate;
      // A little waveshaping gives it a transient the analyser can see.
      const s = Math.tanh(Math.sin(phase) * 2.2) * env * gain;
      mix(start + i, s * 0.9);
    }
  };

  /** Snare: filtered noise plus a short tone. */
  const snare = (atBeat: number, gain = 1): void => {
    const start = beatToSample(atBeat);
    const dur = Math.floor(0.2 * sampleRate);
    let lp = 0;
    let phase = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 26);
      const noise = rand() * 2 - 1;
      // One-pole high-ish band: subtract a lagging low-pass from the signal.
      lp += (noise - lp) * 0.35;
      const band = noise - lp;
      phase += (185 * 2 * Math.PI) / sampleRate;
      const tone = Math.sin(phase) * 0.35;
      mix(start + i, (band * 0.8 + tone) * env * gain * 0.55, -0.1);
    }
  };

  /** Hat: very short bright noise. */
  const hat = (atBeat: number, gain = 1): void => {
    const start = beatToSample(atBeat);
    const dur = Math.floor(0.06 * sampleRate);
    let lp = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 70);
      const noise = rand() * 2 - 1;
      lp += (noise - lp) * 0.6;
      mix(start + i, (noise - lp) * env * gain * 0.3, 0.25);
    }
  };

  /** Bass: a square through a one-pole low-pass, which is most of a Moog. */
  const bass = (atBeat: number, beats: number, freq: number, gain = 1): void => {
    const start = beatToSample(atBeat);
    const dur = Math.floor(beats * secondsPerBeat * sampleRate);
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t * 90) * Math.exp(-t * 2.2);
      phase += (freq * 2 * Math.PI) / sampleRate;
      const square = Math.sin(phase) >= 0 ? 1 : -1;
      // Cutoff falls over the note, so each one closes down.
      const k = 0.08 + 0.1 * Math.exp(-t * 6);
      lp += (square - lp) * k;
      mix(start + i, lp * env * gain * 0.42);
    }
  };

  /** Pad: three detuned saws with a slow attack, spread across the stereo field. */
  const pad = (atBeat: number, beats: number, freq: number, gain = 1): void => {
    const start = beatToSample(atBeat);
    const dur = Math.floor(beats * secondsPerBeat * sampleRate);
    const detune = [0.994, 1, 1.006];
    const phases = [rand() * 6.28, rand() * 6.28, rand() * 6.28];
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t * 2.2) * Math.min(1, (dur - i) / sampleRate * 3);
      let s = 0;
      for (let v = 0; v < 3; v++) {
        phases[v] = phases[v]! + (freq * detune[v]! * 2 * Math.PI) / sampleRate;
        // A saw from a phase ramp, band-limited enough by the low gain.
        const ph = (phases[v]! / (2 * Math.PI)) % 1;
        s += (ph * 2 - 1) * (v === 1 ? 1 : 0.6);
      }
      mix(start + i, s * env * gain * 0.07, (i % 2 === 0 ? -0.4 : 0.4));
    }
  };

  /** Arpeggio: a triangle, bright and short, carrying the treble band. */
  const pluck = (atBeat: number, freq: number, gain = 1): void => {
    const start = beatToSample(atBeat);
    const dur = Math.floor(0.22 * sampleRate);
    let phase = 0;
    for (let i = 0; i < dur; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 11);
      phase += (freq * 2 * Math.PI) / sampleRate;
      const tri = Math.asin(Math.sin(phase)) * (2 / Math.PI);
      mix(start + i, tri * env * gain * 0.22, 0.3);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Arrangement                                                            */
  /* ---------------------------------------------------------------------- */

  const root = 16; // C#2-ish: low enough to register in the bass band.

  for (let bar = 0; bar < bars; bar++) {
    const barBeat = bar * beatsPerBar;
    const degree = PROGRESSION[bar % PROGRESSION.length]!;
    const chordRoot = root + MINOR[degree % MINOR.length]! + (degree >= 7 ? 12 : 0);

    // Sections: an intro with no drums, then everything, then a breakdown.
    const section = bar < 2 ? 'intro' : bar >= bars - 2 ? 'outro' : bar % 8 === 7 ? 'fill' : 'main';

    // Pad holds the chord for the bar.
    pad(barBeat, beatsPerBar, note(chordRoot + 24), section === 'intro' ? 0.7 : 1);
    pad(barBeat, beatsPerBar, note(chordRoot + 24 + 7), section === 'intro' ? 0.5 : 0.8);

    if (section !== 'intro') {
      // Four on the floor, with the off-beat kick that makes it move.
      for (let b = 0; b < beatsPerBar; b++) {
        kick(barBeat + b);
        if (b === 2) kick(barBeat + b + 0.75, 0.7);
      }
      snare(barBeat + 1);
      snare(barBeat + 3);
      for (let eighth = 0; eighth < beatsPerBar * 2; eighth++) {
        if (eighth % 2 === 1) hat(barBeat + eighth * 0.5, 0.8);
      }
      if (section === 'fill') {
        for (let i = 0; i < 4; i++) snare(barBeat + 3 + i * 0.25, 0.5 + i * 0.15);
      }
    }

    // Bass: root on 1 and 3, a fifth on the and-of-4.
    bass(barBeat, 1.5, note(chordRoot));
    bass(barBeat + 2, 1.5, note(chordRoot));
    if (section !== 'intro') bass(barBeat + 3.5, 0.5, note(chordRoot + 7), 0.8);

    // Arpeggio from the chord tones, sixteenths, only once the track is going.
    if (section === 'main' || section === 'fill') {
      const tones = [0, 3, 7, 10, 12];
      for (let s = 0; s < 16; s++) {
        if (s % 2 === 1 && rand() > 0.55) continue;
        const tone = tones[(s + bar) % tones.length]!;
        pluck(barBeat + s * 0.25, note(chordRoot + 24 + tone), 0.6 + rand() * 0.4);
      }
    }
  }

  // Normalise to just under full scale. Clipping shows up in a visualiser as a
  // waveform that sits flat against the top of the window.
  let peak = 0;
  for (let i = 0; i < length; i++) {
    peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!));
  }
  const scale = peak > 0 ? 0.92 / peak : 1;
  for (let i = 0; i < length; i++) {
    left[i] = left[i]! * scale;
    right[i] = right[i]! * scale;
  }

  return {
    left,
    right,
    sampleRate,
    duration: length / sampleRate,
    title: 'Nullwave - Resurrection Theme',
  };
}
