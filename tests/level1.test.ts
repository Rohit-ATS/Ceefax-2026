/**
 * The Level 1 attribute state machine.
 *
 * These tests exist because of a specific named risk in
 * .kiro/specs/mode7-renderer/design.md: inverting set-at and set-after shifts
 * every colour boundary by exactly one column, which looks *almost* right and
 * therefore ships. Each test below asserts the exact column at which a change
 * lands, not merely that it happened.
 */

import { describe, expect, it } from 'vitest';
import {
  COLS, Colour, Ctrl, blankPage, parsePageNumber, resolvePage, resolveRow,
} from '../src/mode7/level1.js';
import { row } from '../src/mode7/markup.js';

const bytes = (...v: number[]): Uint8Array => {
  const out = new Uint8Array(COLS).fill(0x20);
  v.forEach((b, i) => { out[i] = b; });
  return out;
};

describe('resolveRow geometry', () => {
  it('always returns exactly 40 cells', () => {
    expect(resolveRow(new Uint8Array(0))).toHaveLength(COLS);
    expect(resolveRow(new Uint8Array(5))).toHaveLength(COLS);
    expect(resolveRow(new Uint8Array(400))).toHaveLength(COLS);
  });

  it('starts every row white on black, alphanumeric and steady', () => {
    const cells = resolveRow(bytes(0x41));
    expect(cells[0]!.fg).toBe(Colour.White);
    expect(cells[0]!.bg).toBe(Colour.Black);
    expect(cells[0]!.mosaic).toBe(false);
    expect(cells[0]!.flash).toBe(false);
  });

  it('masks input to seven bits', () => {
    const cells = resolveRow(bytes(0xc1));
    expect(cells[0]!.code).toBe(0x41);
  });
});

describe('set-after attributes', () => {
  it('colour takes effect on the NEXT cell, not the one it occupies', () => {
    //  col0: alpha red   col1: 'A'
    const cells = resolveRow(bytes(Ctrl.AlphaRed, 0x41));
    expect(cells[0]!.fg).toBe(Colour.White);   // the attribute cell itself
    expect(cells[0]!.isControl).toBe(true);
    expect(cells[1]!.fg).toBe(Colour.Red);     // and from here on
  });

  it('flash takes effect on the next cell', () => {
    const cells = resolveRow(bytes(Ctrl.Flash, 0x41));
    expect(cells[0]!.flash).toBe(false);
    expect(cells[1]!.flash).toBe(true);
  });

  it('double height takes effect on the next cell', () => {
    const cells = resolveRow(bytes(Ctrl.DoubleHeight, 0x41));
    expect(cells[0]!.doubleHeight).toBe(false);
    expect(cells[1]!.doubleHeight).toBe(true);
  });
});

describe('set-at attributes', () => {
  it('new background applies to the cell the code occupies', () => {
    //  alpha red, then new background: the background cell is already red.
    const cells = resolveRow(bytes(Ctrl.AlphaRed, Ctrl.NewBackground, 0x41));
    expect(cells[1]!.bg).toBe(Colour.Red);
    expect(cells[2]!.bg).toBe(Colour.Red);
    expect(cells[2]!.fg).toBe(Colour.Red);
  });

  it('black background applies immediately', () => {
    const cells = resolveRow(
      bytes(Ctrl.AlphaRed, Ctrl.NewBackground, Ctrl.BlackBackground, 0x41),
    );
    expect(cells[2]!.bg).toBe(Colour.Black);
  });

  it('steady applies to the cell it occupies', () => {
    const cells = resolveRow(bytes(Ctrl.Flash, 0x41, Ctrl.Steady, 0x42));
    expect(cells[1]!.flash).toBe(true);
    expect(cells[2]!.flash).toBe(false);
  });

  it('separated mosaic applies immediately', () => {
    const cells = resolveRow(bytes(Ctrl.MosaicWhite, Ctrl.SeparatedMosaic, 0x3f));
    expect(cells[1]!.separated).toBe(true);
    expect(cells[2]!.separated).toBe(true);
  });
});

describe('mosaic mode', () => {
  it('treats 0x40..0x5f as alphanumeric even in mosaic mode', () => {
    const cells = resolveRow(bytes(Ctrl.MosaicRed, 0x41, 0x3f));
    expect(cells[1]!.mosaic).toBe(false); // 'A' stays a letter
    expect(cells[2]!.mosaic).toBe(true);  // 0x3f is a block
  });

  it('switching back to alpha clears the held character', () => {
    const cells = resolveRow(bytes(
      Ctrl.MosaicWhite, 0x7f, Ctrl.HoldMosaic,
      Ctrl.AlphaWhite,          // leaves mosaic mode, resets the held char
      Ctrl.MosaicWhite,         // back to mosaic, nothing held yet
      Ctrl.MosaicRed,           // a spacing code with hold still on
    ));
    expect(cells[5]!.code).toBe(0x20);
  });
});

describe('hold mosaic', () => {
  it('shows the held mosaic in a spacing attribute cell instead of a blank', () => {
    //  mosaic white, a block, hold, then a colour change.
    const cells = resolveRow(bytes(
      Ctrl.MosaicWhite, 0x7f, Ctrl.HoldMosaic, Ctrl.MosaicRed, 0x7f,
    ));
    const attributeCell = cells[3]!;
    expect(attributeCell.isControl).toBe(true);
    expect(attributeCell.code).toBe(0x7f);   // the held block, not a space
    expect(attributeCell.mosaic).toBe(true);
    // This is the whole point: no hole punched through the graphic.
    expect(attributeCell.code).not.toBe(0x20);
  });

  it('release mosaic stops holding from the next cell', () => {
    const cells = resolveRow(bytes(
      Ctrl.MosaicWhite, 0x7f, Ctrl.HoldMosaic, Ctrl.ReleaseMosaic, Ctrl.MosaicRed,
    ));
    expect(cells[3]!.code).toBe(0x7f);  // release is set-after: still held here
    expect(cells[4]!.code).toBe(0x20);  // and released from here
  });

  it('does not hold while in alphanumeric mode', () => {
    const cells = resolveRow(bytes(Ctrl.HoldMosaic, Ctrl.AlphaRed));
    expect(cells[1]!.code).toBe(0x20);
  });
});

describe('double height', () => {
  it('borrows the row below and suppresses what was there', () => {
    const page = blankPage(0x100);
    page.rows[1] = row('{dh}AB');
    page.rows[2] = row('XY');
    const { grid, lowerHalf } = resolvePage(page);

    expect(grid[1]![1]!.doubleHeight).toBe(true);
    expect(lowerHalf[2]![1]).toBe(true);
    // Row 2 cannot itself start a run.
    expect(grid[2]!.every((c) => !c.doubleHeight)).toBe(true);
  });

  it('a row consumed as a lower half cannot start a new run', () => {
    const page = blankPage(0x100);
    page.rows[1] = row('{dh}A');
    page.rows[2] = row('{dh}B');
    page.rows[3] = row('C');
    const { lowerHalf } = resolvePage(page);
    expect(lowerHalf[2]!.some(Boolean)).toBe(true);
    expect(lowerHalf[3]!.some(Boolean)).toBe(false);
  });
});

describe('page numbers', () => {
  it('round-trips magazine and page', () => {
    expect(parsePageNumber('101')).toBe(0x101);
    expect(parsePageNumber('888')).toBe(0x888);
  });

  it('rejects magazine 0 and 9', () => {
    expect(parsePageNumber('012')).toBeNull();
    expect(parsePageNumber('912')).toBeNull();
    expect(parsePageNumber('12')).toBeNull();
    expect(parsePageNumber('zzz')).toBeNull();
  });
});
