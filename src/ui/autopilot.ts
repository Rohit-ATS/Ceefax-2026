/**
 * The self-running demonstration.
 * ----------------------------------------------------------------------------
 * Press play and the application drives itself on a fixed timeline, with a
 * caption strip BENEATH the windows explaining what is on screen. The captions
 * never touch the player, because the whole claim of the project is that what
 * is inside those 275x116 pixels is a real skin and nothing else.
 *
 * It exists for three reasons, in this order:
 *
 *   1. someone landing on the URL sees the interesting parts without knowing
 *      which keys to press;
 *   2. it is the demo video -- start a screen recorder, press play, talk over
 *      it, stop. No editing;
 *   3. it is a regression test you can watch. If preset switching breaks, or
 *      the equaliser stops responding, the tour visibly stops working.
 *
 * Any interaction interrupts it, because a demo that fights the user is worse
 * than no demo.
 */

import type { VisMode } from './render.js';

export type TourAction =
  | { kind: 'preset'; index: number }
  | { kind: 'nextPreset' }
  | { kind: 'vis'; mode: VisMode }
  | { kind: 'equaliser'; open: boolean }
  | { kind: 'eqCurve'; bands: number[] }
  | { kind: 'shade'; shaded: boolean }
  | { kind: 'scale'; scale: number }
  | { kind: 'end' };

export interface Step {
  /** Milliseconds from the start of the tour. */
  at: number;
  action: TourAction;
  caption: string;
}

/**
 * The running order: 158 seconds, which leaves room under a three-minute cap
 * for a few seconds of introduction before you press play.
 *
 * Timings are generous. Someone watching a recording needs a beat to read the
 * screen before it changes.
 */
export const TOUR: readonly Step[] = [
  {
    at: 0,
    action: { kind: 'preset', index: 0 },
    caption: 'This is a skinnable audio player and a MilkDrop-class visualiser, rebuilt from the file formats up. The music is synthesised in the browser — there is no audio file.',
  },
  {
    at: 11000,
    action: { kind: 'vis', mode: 'spectrum' },
    caption: 'Everything inside the window is a sprite cut from a bitmap sheet at a fixed coordinate. No HTML, no web font. The 5×6 characters in the title are hand-cut binary in the source.',
  },
  {
    at: 22000,
    action: { kind: 'preset', index: 1 },
    caption: 'The visualiser is a feedback loop: each frame draws the PREVIOUS frame back through a distorted 48×36 mesh, slightly dimmed, then draws the waveform on top.',
  },
  {
    at: 34000,
    action: { kind: 'preset', index: 2 },
    caption: 'Nothing here is keyframed. The motion is the accumulated history of a still image being pulled through a moving transform — which is why it moves like liquid.',
  },
  {
    at: 46000,
    action: { kind: 'preset', index: 3 },
    caption: 'A preset is not a config file, it is a PROGRAM. Each one carries equations that run every frame, and some run once per mesh vertex: 1,813 little programs, 60 times a second.',
  },
  {
    at: 58000,
    action: { kind: 'equaliser', open: true },
    caption: 'The equaliser is ten real biquad filters in series, at the ten frequencies printed on the original window. Moving a slider changes the sound, not just the picture.',
  },
  {
    at: 68000,
    action: { kind: 'eqCurve', bands: [8, 6, 2, -2, -4, -3, 1, 5, 7, 8] },
    caption: 'The smiley curve — the only equaliser setting anybody ever actually used. The response line is interpolated between the bands, so it reads as a filter and not a bar chart.',
  },
  {
    at: 79000,
    action: { kind: 'preset', index: 5 },
    caption: 'Band energy is normalised against a long-running average, so "bass" sits near 1.0 for music at any volume. Every preset ever written assumes that. Get it wrong and the corpus renders as a still image.',
  },
  {
    at: 92000,
    action: { kind: 'vis', mode: 'scope' },
    caption: 'The small visualiser in the window is drawn from the skin\'s own 24-colour palette, one colour per pixel row — exactly how the original mapped it. Change the skin and this changes with it.',
  },
  {
    at: 103000,
    action: { kind: 'preset', index: 6 },
    caption: 'Drop a .wsz file on the window and a skin from 1999 loads. Drop a .milk file and its equations are compiled and run. That is the resurrection: the formats still work.',
  },
  {
    at: 116000,
    action: { kind: 'shade', shaded: true },
    caption: 'Windowshade mode. The player collapses to a 275×14 strip and keeps playing — the feature everybody used and nobody has rebuilt since.',
  },
  {
    at: 125000,
    action: { kind: 'shade', shaded: false },
    caption: 'Every untrusted number is clamped before it reaches the GPU. A single NaN in a preset would black out the frame with nothing in the console, so the expression evaluator is total by construction.',
  },
  {
    at: 136000,
    action: { kind: 'preset', index: 7 },
    caption: 'It is Kiroween, so this one inverts on the beat and drifts off centre. It is still just arithmetic — eight lines of equations, no special case in the engine.',
  },
  {
    at: 149000,
    action: { kind: 'preset', index: 0 },
    caption: 'Nullwave. The skin is generated from source, the music is synthesised, the presets are original, and the formats are real.',
  },
  { at: 158000, action: { kind: 'end' }, caption: '' },
];

export class Autopilot {
  private startedAt = 0;
  private next = 0;
  running = false;
  caption = '';

  constructor(
    private readonly perform: (action: TourAction) => void,
    private readonly script: readonly Step[] = TOUR,
  ) {}

  start(now: number): void {
    this.startedAt = now;
    this.next = 0;
    this.running = true;
    this.caption = '';
    // Fire the first step immediately rather than waiting a frame, so the
    // caption is on screen the instant the button is released.
    this.tick(now);
  }

  stop(): void {
    this.running = false;
    this.caption = '';
  }

  /** Any user input calls this. A demo that fights the user is worse than none. */
  interrupt(): void {
    if (this.running) this.stop();
  }

  tick(now: number): void {
    if (!this.running) return;
    const elapsed = now - this.startedAt;
    while (this.next < this.script.length && this.script[this.next]!.at <= elapsed) {
      const step = this.script[this.next]!;
      this.next++;
      if (step.action.kind === 'end') {
        this.stop();
        return;
      }
      this.caption = step.caption;
      this.perform(step.action);
    }
  }

  /** 0..1 through the script, for a progress indicator. */
  progress(now: number): number {
    const total = this.script[this.script.length - 1]?.at ?? 1;
    if (!this.running || total <= 0) return 0;
    return Math.max(0, Math.min(1, (now - this.startedAt) / total));
  }

  /** Total running time in seconds, so the README cannot drift from the code. */
  static get durationSeconds(): number {
    return (TOUR[TOUR.length - 1]?.at ?? 0) / 1000;
  }
}
