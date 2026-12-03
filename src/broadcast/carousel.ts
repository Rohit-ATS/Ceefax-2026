/**
 * The carousel.
 * ----------------------------------------------------------------------------
 * A website fetches the page you asked for. Teletext did not. Pages were
 * transmitted in an endless cycle and your decoder sat waiting for yours to
 * come past again -- which is why the page number flickered in the corner
 * while you waited, and why everyone over forty remembers page 302.
 *
 * This class is the transmission model, not a router. It is driven by a single
 * `tick(now)` from the render loop: no timers, so it pauses with the tab,
 * never leaks, and is fully deterministic under test with a fake clock.
 *
 * One deliberate deviation from history, recorded in the spec: a real cycle
 * could take 25 seconds to bring your page round. We keep the whole mechanism
 * but bound the worst case (REQUEST_DEADLINE_MS), so the *experience* of
 * waiting for a broadcast survives and the tedium does not.
 */

import { COLS, ROWS, type Page } from '../mode7/level1.js';

/** Nothing may take longer than this to arrive, however authentic that is. */
export const REQUEST_DEADLINE_MS = 4000;

/** Above this degradation, rows start failing to arrive and ghosts show. */
const GHOST_THRESHOLD = 0.45;

export interface CarouselState {
  /** The page currently on the glass. */
  displayed: Page;
  /** The number to show in the header: the request if one is outstanding. */
  headerNumber: number;
  /** True while a requested page has not yet come round. */
  waiting: boolean;
  /** True if the viewer has pressed HOLD. */
  held: boolean;
  /** Current subpage position, 1-based, and how many there are. */
  subpage: number;
  subpageCount: number;
  /** Signal quality, 0 = perfect. */
  degradation: number;
}

interface Cursor {
  magazine: number;
  index: number;
  subpage: number;
  since: number;
}

export class Carousel {
  /** Pages keyed by number, each an ordered list of its subpages. */
  private pages = new Map<number, Page[]>();
  /** Page numbers in transmission order. */
  private order: number[] = [];
  private cursor: Cursor = { magazine: 1, index: 0, subpage: 0, since: 0 };

  private requested: number | null = null;
  private requestedAt = 0;
  private displayedNumber = 0x100;
  private displayedSub = 0;
  private previous: Page | null = null;

  held = false;
  reveal = false;

  /** Current and target degradation, ramped exponentially. */
  private degradation = 0;
  private degradationTarget = 0;

  /**
   * Injectable randomness, so corruption is reproducible under test. The
   * tech steering forbids a bare Math.random() in any code path that has a
   * test, and the corruption invariants are property-tested.
   */
  private readonly rand: () => number;

  constructor(pages: readonly Page[] = [], rand: () => number = Math.random) {
    this.rand = rand;
    this.load(pages);
  }

  /**
   * Install or replace pages. Live pages arriving mid-cycle replace bundled
   * ones by number without disturbing what is on screen.
   */
  load(pages: readonly Page[]): void {
    for (const page of pages) {
      const subs = this.pages.get(page.number);
      if (!subs) {
        this.pages.set(page.number, [page]);
      } else {
        const at = subs.findIndex((p) => p.subpage === page.subpage);
        if (at >= 0) subs[at] = page;
        else subs.push(page);
        subs.sort((a, b) => a.subpage - b.subpage);
      }
    }
    this.order = [...this.pages.keys()].sort((a, b) => a - b);
    if (!this.pages.has(this.displayedNumber) && this.order.length > 0) {
      this.displayedNumber = this.order[0]!;
    }
  }

  get knownPages(): number[] {
    return [...this.order];
  }

  get pageCount(): number {
    let n = 0;
    for (const subs of this.pages.values()) n += subs.length;
    return n;
  }

  /** Ask for a page. The wait is part of the medium. */
  request(number: number, now: number): void {
    if (!this.pages.has(number)) {
      const fallback = this.nearestIn(number);
      if (fallback === null) return;
      number = fallback;
    }
    this.reveal = false;
    this.held = false;
    if (number === this.displayedNumber) {
      // Already transmitting: no artificial delay.
      this.requested = null;
      return;
    }
    this.requested = number;
    this.requestedAt = now;
    // Magazine 6 is the only haunted part of the service.
    this.degradationTarget = (number >> 8) === 6 ? 0.78 : 0;
  }

  /**
   * A real decoder, asked for a page that was never transmitted, sat there
   * forever. That is useless, so we land on the nearest page in the same
   * magazine -- and if the magazine is empty, the nearest page anywhere.
   */
  private nearestIn(number: number): number | null {
    if (this.order.length === 0) return null;
    const magazine = number >> 8;
    const sameMag = this.order.filter((n) => (n >> 8) === magazine);
    const pool = sameMag.length > 0 ? sameMag : this.order;
    return pool.reduce((best, n) =>
      Math.abs(n - number) < Math.abs(best - number) ? n : best, pool[0]!);
  }

  /** Advance the transmission. Call once per frame. */
  tick(now: number): CarouselState {
    if (this.order.length === 0) throw new Error('carousel has no pages');

    // Exponential ramp towards the target, so entering 666 is a slide into
    // failure rather than a step change.
    const k = 1 - Math.exp(-1 / 90);
    this.degradation += (this.degradationTarget - this.degradation) * k;
    if (Math.abs(this.degradationTarget - this.degradation) < 0.002) {
      this.degradation = this.degradationTarget;
    }

    const currentNumber = this.order[this.cursor.index % this.order.length]!;
    const currentSubs = this.pages.get(currentNumber)!;
    const dwell = currentSubs[this.cursor.subpage % currentSubs.length]!.dwellMs;

    if (this.cursor.since === 0) this.cursor.since = now;

    // --- advance the cycle -------------------------------------------------
    if (now - this.cursor.since >= dwell) {
      this.cursor.since = now;
      const displayedSubs = this.pages.get(this.displayedNumber);

      if (this.requested === null && !this.held && displayedSubs
        && displayedSubs.length > 1 && this.displayedNumber === currentNumber) {
        // Roll this page's subpages before moving to the next page.
        this.cursor.subpage = (this.cursor.subpage + 1) % currentSubs.length;
        this.displayedSub = this.cursor.subpage;
        if (this.cursor.subpage === 0) this.cursor.index++;
      } else {
        this.cursor.subpage = 0;
        this.cursor.index = (this.cursor.index + 1) % this.order.length;
        if (this.requested === null && !this.held) {
          // Attract cycle: whatever comes round next goes on the glass.
          this.promote(this.order[this.cursor.index]!, 0);
        }
      }
    }

    // --- serve an outstanding request --------------------------------------
    if (this.requested !== null) {
      const arrived = this.order[this.cursor.index % this.order.length] === this.requested;
      const expired = now - this.requestedAt >= REQUEST_DEADLINE_MS;
      if (arrived || expired) {
        const target = this.requested;
        this.requested = null;
        this.cursor.index = this.order.indexOf(target);
        this.cursor.subpage = 0;
        this.cursor.since = now;
        this.promote(target, 0);
      }
    }

    const subs = this.pages.get(this.displayedNumber)!;
    const base = subs[Math.min(this.displayedSub, subs.length - 1)]!;

    return {
      displayed: this.degradation > 0.01 ? this.corrupt(base) : base,
      headerNumber: this.requested ?? this.displayedNumber,
      waiting: this.requested !== null,
      held: this.held,
      subpage: Math.min(this.displayedSub, subs.length - 1) + 1,
      subpageCount: subs.length,
      degradation: this.degradation,
    };
  }

  private promote(number: number, subpage: number): void {
    const subs = this.pages.get(number);
    if (!subs) return;
    const current = this.pages.get(this.displayedNumber);
    if (current) {
      this.previous = current[Math.min(this.displayedSub, current.length - 1)] ?? null;
    }
    this.displayedNumber = number;
    this.displayedSub = Math.min(subpage, subs.length - 1);
  }

  /**
   * Transmission damage.
   *
   * Two mechanisms, both of which really happened on air:
   *
   *  - Ghost rows. A decoder keeps whatever it last received until a new
   *    packet overwrites it, so a row that fails to arrive still shows the
   *    *previous page's* content. A half-replaced page is the single most
   *    uncanny artefact of the medium.
   *  - Bit flips in character codes. Corrupting the code and not the pixels
   *    means the ROM renders a real glyph, so text decays into other text.
   *    No drawn glitch effect can do that.
   *
   * Note what this does NOT do: change the geometry. Every row is still
   * exactly 40 bytes and every byte is still 7-bit, so corruption can never
   * crash the renderer. That invariant is property-tested.
   */
  private corrupt(page: Page): Page {
    const d = this.degradation;
    const rows: Uint8Array[] = [];

    for (let r = 0; r < ROWS; r++) {
      const source = page.rows[r] ?? new Uint8Array(COLS).fill(0x20);
      // Row 0 is the header: the clock must keep ticking accurately through
      // everything, which is a large part of why the decay is unsettling.
      if (r === 0) { rows.push(source); continue; }

      const ghostRow = this.previous?.rows[r];
      if (d > GHOST_THRESHOLD && ghostRow && this.rand() < (d - GHOST_THRESHOLD) * 0.22) {
        rows.push(ghostRow);
        continue;
      }

      const copy = new Uint8Array(source);
      const flips = this.rand() < d * 0.5 ? Math.ceil(d * 2) : 0;
      for (let f = 0; f < flips; f++) {
        const col = Math.floor(this.rand() * COLS);
        const bit = 1 << Math.floor(this.rand() * 7);
        copy[col] = (copy[col]! ^ bit) & 0x7f;
      }
      rows.push(copy);
    }
    return { ...page, rows };
  }

  /** Jump straight to a page with no wait. Used by the autopilot. */
  cut(number: number, now: number): void {
    if (!this.pages.has(number)) return;
    this.requested = null;
    this.reveal = false;
    this.cursor.index = this.order.indexOf(number);
    this.cursor.subpage = 0;
    this.cursor.since = now;
    this.degradationTarget = (number >> 8) === 6 ? 0.78 : 0;
    this.promote(number, 0);
  }

  /** The FASTEXT target for a colour key on the displayed page. */
  fastextTarget(key: 0 | 1 | 2 | 3): number | null {
    const subs = this.pages.get(this.displayedNumber);
    if (!subs) return null;
    const page = subs[Math.min(this.displayedSub, subs.length - 1)]!;
    const target = page.fastext[key];
    return this.pages.has(target) ? target : null;
  }

  nextSubpage(): void {
    const subs = this.pages.get(this.displayedNumber);
    if (!subs || subs.length < 2) return;
    this.displayedSub = (this.displayedSub + 1) % subs.length;
    this.cursor.subpage = this.displayedSub;
  }
}
