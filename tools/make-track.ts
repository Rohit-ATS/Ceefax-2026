/**
 * Renders the built-in synthesised track to a WAV file.
 * ----------------------------------------------------------------------------
 * The player generates its music in the browser, so there is normally no audio
 * file anywhere -- which is the point, and is why the repository contains no
 * media. But a demo video needs an audio bed, and the one thing you must not
 * put under a demo video is somebody else's record: a sped-up edit of a
 * commercial track is exactly what Content ID matches hardest, and a muted or
 * blocked video fails a submission requirement outright.
 *
 * So this renders OUR track, which is original by construction and cannot be
 * claimed by anyone. Same generator the browser runs, same seed, same samples.
 *
 * The output is a build product. It is written to .build/ and is not committed,
 * because "no media files in this repository" is a claim the README makes.
 */

import { writeFileSync, mkdirSync } from 'node:fs';

import { composeTrack, DEFAULT_TRACK } from '../src/audio/compose.js';

/** Minutes of audio, looped from the generated bars. */
const TARGET_SECONDS = 180;

/** 16-bit PCM stereo WAV. No dependency, because the format is forty bytes. */
function encodeWav(left: Float32Array, right: Float32Array, sampleRate: number): Uint8Array {
  const frames = left.length;
  const dataBytes = frames * 2 * 2; // 2 channels, 2 bytes per sample
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const ascii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);        // PCM header size
  view.setUint16(20, 1, true);         // format: PCM
  view.setUint16(22, 2, true);         // channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true); // byte rate
  view.setUint16(32, 4, true);         // block align
  view.setUint16(34, 16, true);        // bits per sample
  ascii(36, 'data');
  view.setUint32(40, dataBytes, true);

  let o = 44;
  for (let i = 0; i < frames; i++) {
    // Clamp before scaling: a sample fractionally over 1.0 wraps to full-scale
    // negative in 16-bit, which is an audible click rather than a quiet clip.
    const l = Math.max(-1, Math.min(1, left[i]!));
    const r = Math.max(-1, Math.min(1, right[i]!));
    view.setInt16(o, Math.round(l * 32767), true); o += 2;
    view.setInt16(o, Math.round(r * 32767), true); o += 2;
  }

  return new Uint8Array(buffer);
}

const track = composeTrack(DEFAULT_TRACK);
const { sampleRate } = track;

// Loop the generated bars up to the target length. The generator writes a whole
// number of bars, so the seam lands on a bar line and is inaudible.
const loopFrames = track.left.length;
const totalFrames = Math.ceil(TARGET_SECONDS * sampleRate);
const left = new Float32Array(totalFrames);
const right = new Float32Array(totalFrames);
for (let i = 0; i < totalFrames; i++) {
  const s = i % loopFrames;
  left[i] = track.left[s]!;
  right[i] = track.right[s]!;
}

const wav = encodeWav(left, right, sampleRate);
mkdirSync('.build', { recursive: true });
writeFileSync('.build/nullwave-track.wav', wav);

console.log(`"${track.title}"`);
console.log(`generated ${track.duration.toFixed(1)}s at ${sampleRate} Hz, looped to ${TARGET_SECONDS}s`);
console.log(`wrote .build/nullwave-track.wav (${(wav.length / 1_000_000).toFixed(1)} MB)`);
console.log('original by construction: no sample in it came from anywhere else');
