/**
 * Viewer input: three-digit page entry, the four FASTEXT colour keys, HOLD and
 * REVEAL.
 *
 * The important behaviour, which is easy to get wrong and immediately obvious
 * to anyone who used teletext: digits accumulate and the page number appears
 * in the header *as you type*, one digit at a time, with the untyped digits
 * shown as dashes. Entry is only committed on the third digit, and an entry
 * that goes stale is abandoned.
 */

export type KeypadEvent =
  | { type: 'request'; page: number }
  | { type: 'partial'; text: string }
  | { type: 'colour'; key: 0 | 1 | 2 | 3 }
  | { type: 'hold' }
  | { type: 'reveal' }
  | { type: 'subpage' }
  | { type: 'ask' }
  | { type: 'index' }
  | { type: 'mute' };

/** Abandon a half-typed page number after this long. */
const ENTRY_TIMEOUT_MS = 3000;

export class Keypad {
  private digits = '';
  private lastKeyAt = 0;
  private readonly emit: (e: KeypadEvent) => void;

  constructor(emit: (e: KeypadEvent) => void) {
    this.emit = emit;
  }

  /** Current entry as the header should show it, e.g. "1--" or "10-". */
  get entryText(): string | null {
    if (this.digits.length === 0) return null;
    return this.digits.padEnd(3, '-');
  }

  tick(now: number): void {
    if (this.digits.length > 0 && now - this.lastKeyAt > ENTRY_TIMEOUT_MS) {
      this.digits = '';
      this.emit({ type: 'partial', text: '' });
    }
  }

  digit(d: string, now: number): void {
    // A leading zero is not a magazine, so it is ignored -- as a real decoder
    // ignored it.
    if (this.digits.length === 0 && d === '0') return;
    this.digits += d;
    this.lastKeyAt = now;

    if (this.digits.length >= 3) {
      const page = Number.parseInt(this.digits, 16);
      this.digits = '';
      this.emit({ type: 'partial', text: '' });
      if (Number.isFinite(page)) this.emit({ type: 'request', page });
    } else {
      this.emit({ type: 'partial', text: this.entryText ?? '' });
    }
  }

  /**
   * Attach to the document. Returns a detach function.
   *
   * Everything reachable by mouse is reachable by key, and nothing here
   * depends on pointer events, because the remote control is a set of buttons
   * and so is a keyboard.
   */
  attach(target: Window | HTMLElement = window): () => void {
    const onKey = (ev: Event) => {
      const e = ev as KeyboardEvent;
      // Never swallow keys while the viewer is typing in a real text field.
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;

      const now = performance.now();
      if (/^[0-9]$/.test(e.key)) {
        this.digit(e.key, now);
        e.preventDefault();
        return;
      }
      switch (e.key.toLowerCase()) {
        case 'r': this.emit({ type: 'colour', key: 0 }); break;
        case 'g': this.emit({ type: 'colour', key: 1 }); break;
        case 'y': this.emit({ type: 'colour', key: 2 }); break;
        case 'c': this.emit({ type: 'colour', key: 3 }); break;
        case 'h': this.emit({ type: 'hold' }); break;
        case ' ': this.emit({ type: 'reveal' }); break;
        case 'arrowright': this.emit({ type: 'subpage' }); break;
        case 'a': this.emit({ type: 'ask' }); break;
        case 'i': this.emit({ type: 'index' }); break;
        case 'm': this.emit({ type: 'mute' }); break;
        case 'escape': this.emit({ type: 'index' }); break;
        default: return;
      }
      e.preventDefault();
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener('keydown', onKey);
  }
}
