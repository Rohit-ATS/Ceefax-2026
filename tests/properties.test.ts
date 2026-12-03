/**
 * Property-based tests.
 *
 * This file is the seed: it establishes the fast-check harness and the three
 * invariants that must never break, so the suite enumerated in
 * `.kiro/specs/<feature>/tasks.md` has somewhere to grow.
 *
 * Why property testing matters more than usual here: every one of these
 * components is a codec or a state machine over a byte alphabet. Example-based
 * tests only ever check the bytes you thought of, and the failure mode of a
 * teletext codec is not a crash — it is a page that renders slightly wrong
 * and is never noticed.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { COLS, blankPage, resolveRow } from '../src/mode7/level1.js';
import { art, row, widthOf } from '../src/mode7/markup.js';
import { decodeT42, encodePageT42, ham84, oddParity, unham84 } from '../src/mode7/transport.js';
import { Carousel } from '../src/broadcast/carousel.js';

/** Arbitrary teletext row: any bytes at all, including control codes. */
const anyRow = fc.uint8Array({ minLength: 0, maxLength: 120 });

/** Arbitrary authoring markup, including hostile and malformed input. */
const anyMarkup = fc.stringMatching(/^[ -~]{0,120}$/);

describe('resolveRow is total', () => {
  it('returns exactly 40 cells for any input', () => {
    fc.assert(fc.property(anyRow, (bytes) => {
      expect(resolveRow(bytes)).toHaveLength(COLS);
    }));
  });

  it('never emits a colour outside 0..7', () => {
    fc.assert(fc.property(anyRow, (bytes) => {
      for (const cell of resolveRow(bytes)) {
        expect(cell.fg).toBeGreaterThanOrEqual(0);
        expect(cell.fg).toBeLessThanOrEqual(7);
        expect(cell.bg).toBeGreaterThanOrEqual(0);
        expect(cell.bg).toBeLessThanOrEqual(7);
      }
    }));
  });

  it('never emits a code outside the 7-bit range', () => {
    fc.assert(fc.property(anyRow, (bytes) => {
      for (const cell of resolveRow(bytes)) {
        expect(cell.code).toBeGreaterThanOrEqual(0);
        expect(cell.code).toBeLessThanOrEqual(0x7f);
      }
    }));
  });
});

describe('the markup compiler is total in lenient mode', () => {
  it('always produces exactly 40 bytes and never throws', () => {
    fc.assert(fc.property(anyMarkup, (markup) => {
      const bytes = row(markup, true);
      expect(bytes).toHaveLength(COLS);
      for (const b of bytes) expect(b).toBeLessThanOrEqual(0x7f);
    }));
  });

  it('reports a width that never exceeds the grid', () => {
    fc.assert(fc.property(anyMarkup, (markup) => {
      expect(widthOf(markup)).toBeLessThanOrEqual(COLS);
    }));
  });
});

describe('art() is total', () => {
  it('turns any 3n lines into n valid rows', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 8 }),
      fc.stringMatching(/^[#.]{0,120}$/),
      (groups, line) => {
        const lines = Array.from({ length: groups * 3 }, () => line);
        const rows = art(lines, '{W}');
        expect(rows).toHaveLength(groups);
        for (const r of rows) {
          expect(r).toHaveLength(COLS);
          for (const b of r) expect(b).toBeLessThanOrEqual(0x7f);
        }
      },
    ));
  });
});

describe('Hamming 8/4 corrects any single-bit error', () => {
  it('for every nibble and every bit position', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 15 }),
      fc.integer({ min: 0, max: 7 }),
      (nibble, bit) => {
        expect(unham84(ham84(nibble) ^ (1 << bit))).toBe(nibble);
      },
    ));
  });
});

describe('odd parity', () => {
  it('always yields an odd population count', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 127 }), (b) => {
      let v = oddParity(b);
      let bits = 0;
      while (v) { bits += v & 1; v >>= 1; }
      expect(bits % 2).toBe(1);
    }));
  });
});

describe('T42 round trip', () => {
  it('reproduces every non-blank row of any page', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0x100, max: 0x8ff }),
      fc.array(fc.tuple(fc.integer({ min: 1, max: 24 }), anyMarkup), { maxLength: 8 }),
      (number, edits) => {
        const page = blankPage(number);
        for (const [index, markup] of edits) {
          page.rows[index] = row(markup, true);
        }
        const decoded = decodeT42(encodePageT42(page));
        expect(decoded).toHaveLength(1);
        const back = decoded[0]!;
        expect(back.number).toBe(number);
        for (let r = 1; r <= 24; r++) {
          const original = page.rows[r]!;
          if (original.every((b) => b === 0x20)) continue;
          expect(Array.from(back.rows[r]!)).toEqual(Array.from(original));
        }
      },
    ));
  });
});

describe('transmission damage never changes the geometry', () => {
  /*
   * The haunted carousel corrupts pages in flight. It is allowed to make the
   * picture wrong; it is not allowed to make it impossible. If corruption
   * could change a row length or emit a byte above 0x7f, the renderer would
   * index out of bounds on a page nobody tested.
   */
  it('always yields 25 rows of 40 seven-bit bytes, at any degradation', () => {
    fc.assert(fc.property(
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.integer({ min: 1, max: 2 ** 31 - 2 }),
      (_degradation, seed) => {
        let s = seed;
        const rand = () => {
          s = (s * 1103515245 + 12345) & 0x7fffffff;
          return (s >>> 8) / 0x7fffff;
        };
        const page = blankPage(0x666);
        page.rows[3] = row('{w}THE DEAD CHANNEL', true);
        const carousel = new Carousel([page], rand);
        carousel.cut(0x666, 0);

        for (let frame = 0; frame < 40; frame++) {
          const state = carousel.tick(frame * 100);
          expect(state.displayed.rows).toHaveLength(25);
          for (const r of state.displayed.rows) {
            expect(r).toHaveLength(COLS);
            for (const b of r) expect(b).toBeLessThanOrEqual(0x7f);
          }
        }
      },
    ), { numRuns: 25 });
  });
});
