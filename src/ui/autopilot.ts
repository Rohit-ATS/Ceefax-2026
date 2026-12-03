/**
 * The self-driving demonstration.
 *
 * A broadcast service should be able to present itself. Press PLAY and the
 * autopilot works the remote control on a fixed timeline, with a caption strip
 * *outside* the picture explaining what you are looking at -- the captions
 * never touch the teletext, because the whole claim of the project is that
 * what is inside the frame is real teletext and nothing else.
 *
 * It exists for three reasons, in this order:
 *   1. a stranger landing on the URL sees the good parts without knowing the
 *      page numbers;
 *   2. it is the demo video -- press record, press play, talk over it;
 *   3. it is a regression test you can watch: if a feature breaks, the tour
 *      visibly stops working.
 */

export type AutopilotAction =
  | { kind: 'page'; page: number }
  | { kind: 'reveal' }
  | { kind: 'hold' }
  | { kind: 'subpage' }
  | { kind: 'ask'; question: string }
  | { kind: 'end' };

export interface Step {
  /** Milliseconds from the start of the tour. */
  at: number;
  action: AutopilotAction;
  /** Shown in the caption strip beneath the television. */
  caption: string;
}

/**
 * The running order. Timings are generous: a judge watching a three-minute
 * video needs a beat to read the screen before it changes.
 */
export const TOUR: readonly Step[] = [
  {
    at: 0,
    action: { kind: 'page', page: 0x100 },
    caption: 'Ceefax ended at 23:30 on 23 October 2012. This is broadcast teletext, rebuilt and transmitting live in 2026.',
  },
  {
    at: 9000,
    action: { kind: 'page', page: 0x900 },
    caption: 'Page 900. The whole SAA5050 character ROM and all 64 block mosaics — hand-cut as 5x9 bitmaps in source. No webfont, no images.',
  },
  {
    at: 21000,
    action: { kind: 'page', page: 0x101 },
    caption: 'Live news. An agent works the sub-editor’s desk: it cuts the copy to 40 columns, counting control codes, and colours it to house style.',
  },
  {
    at: 34000,
    action: { kind: 'page', page: 0x302 },
    caption: 'Real earthquakes from USGS in the last 24 hours, plotted by latitude and longitude onto a world map drawn in 2x3 sixels.',
  },
  {
    at: 48000,
    action: { kind: 'page', page: 0x201 },
    caption: 'Market moves as separated block mosaics — the same chart a graphics operator would have drawn in 1983, generated from an ASCII bitmap checked into git.',
  },
  {
    at: 60000,
    action: { kind: 'page', page: 0x401 },
    caption: 'Page 401 never existed. Teletext had no way to ask it anything.',
  },
  {
    at: 66000,
    action: { kind: 'ask', question: 'What happened to Ceefax, and why does teletext still matter?' },
    caption: 'So you type a question on the keypad, and wait for the answer to come round in the carousel like any other page.',
  },
  {
    at: 84000,
    action: { kind: 'page', page: 0x666 },
    caption: 'Magazine 6 is the dead channel. The decay is modelled in the decoder, not filtered over the top: cells are dropped before rasterising, so a lost cell still paints its background.',
  },
  {
    at: 96000,
    action: { kind: 'reveal' },
    caption: 'Bit flips hit the character codes, not the pixels — so the ROM renders a real glyph and the text decays into other text. Press REVEAL for the concealed rows.',
  },
  {
    at: 107000,
    action: { kind: 'subpage' },
    caption: 'Rows that fail to arrive are filled from the previous page, exactly as a real decoder did. A half-replaced page is the most uncanny artefact of the medium.',
  },
  {
    at: 118000,
    action: { kind: 'page', page: 0x700 },
    caption: 'Why bother. A news homepage is 3 to 6 megabytes. A teletext page is under one kilobyte, needs no DNS, no TLS and no account, and reads aloud losslessly.',
  },
  {
    at: 132000,
    action: { kind: 'subpage' },
    caption: 'Every page here round-trips through Hamming 8/4 T42 packets and .tti files, so a page an agent composed in 2026 can be handed to a 1980s VBI inserter unmodified.',
  },
  {
    at: 145000,
    action: { kind: 'page', page: 0x100 },
    caption: 'CEEFAX 2026. The signal never died.',
  },
  { at: 158000, action: { kind: 'end' }, caption: '' },
];

export class Autopilot {
  private startedAt = 0;
  private next = 0;
  running = false;
  caption = '';

  constructor(
    private readonly perform: (action: AutopilotAction) => void,
    private readonly script: readonly Step[] = TOUR,
  ) {}

  start(now: number): void {
    this.startedAt = now;
    this.next = 0;
    this.running = true;
    this.caption = '';
  }

  stop(): void {
    this.running = false;
    this.caption = '';
  }

  /** Any viewer input cancels the tour; nobody likes fighting a demo. */
  interrupt(): void {
    if (this.running) this.stop();
  }

  tick(now: number): void {
    if (!this.running) return;
    const elapsed = now - this.startedAt;
    while (this.next < this.script.length && this.script[this.next]!.at <= elapsed) {
      const step = this.script[this.next]!;
      this.next++;
      if (step.action.kind === 'end') { this.stop(); return; }
      this.caption = step.caption;
      this.perform(step.action);
    }
  }

  /** 0..1 through the tour, for the progress strip. */
  progress(now: number): number {
    if (!this.running) return 0;
    const total = this.script[this.script.length - 1]?.at ?? 1;
    return Math.min(1, (now - this.startedAt) / total);
  }
}
