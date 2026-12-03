/**
 * Teletext authoring markup -> exact 40-byte rows.
 * ----------------------------------------------------------------------------
 * Writing teletext by hand means emitting control bytes in the range 0x00-0x1f
 * inline with your text, which is unreadable in source and impossible for a
 * language model to produce reliably. So the whole page library -- and every
 * page our agents generate -- is written in this markup instead, and compiled
 * to bytes here.
 *
 *   {r} {g} {y} {b} {m} {c} {w} {k}   alpha colour (set-after)
 *   {R} {G} {Y} {B} {M} {C} {W} {K}   mosaic colour (set-after)
 *   {dh} {sh}      double height / normal size
 *   {fl} {st}      flash / steady
 *   {cn}           conceal up to the end of the row
 *   {bg} {bk}      new background (takes current fg) / black background
 *   {sp} {cg}      separated / contiguous mosaics
 *   {hd} {rl}      hold / release mosaic
 *   {[} {]}        start / end box (subtitles and newsflash)
 *   {~N}           N spaces
 *   {xHH}          one raw byte, for when you really mean it
 *
 * Crucially, every control token occupies a column, exactly as it does on
 * air. The compiler therefore reports the true remaining width, which is what
 * the sub-editor agent uses to fit copy into the grid.
 */

import { COLS, Ctrl } from './level1.js';

const TOKENS: Record<string, number> = {
  k: Ctrl.AlphaBlack, r: Ctrl.AlphaRed, g: Ctrl.AlphaGreen, y: Ctrl.AlphaYellow,
  b: Ctrl.AlphaBlue, m: Ctrl.AlphaMagenta, c: Ctrl.AlphaCyan, w: Ctrl.AlphaWhite,
  K: Ctrl.MosaicBlack, R: Ctrl.MosaicRed, G: Ctrl.MosaicGreen, Y: Ctrl.MosaicYellow,
  B: Ctrl.MosaicBlue, M: Ctrl.MosaicMagenta, C: Ctrl.MosaicCyan, W: Ctrl.MosaicWhite,
  dh: Ctrl.DoubleHeight, sh: Ctrl.NormalSize,
  fl: Ctrl.Flash, st: Ctrl.Steady,
  cn: Ctrl.Conceal,
  bg: Ctrl.NewBackground, bk: Ctrl.BlackBackground,
  sp: Ctrl.SeparatedMosaic, cg: Ctrl.ContiguousMosaic,
  hd: Ctrl.HoldMosaic, rl: Ctrl.ReleaseMosaic,
  '[': Ctrl.StartBox, ']': Ctrl.EndBox,
};

/** Unicode in, UK teletext G0 code points out. */
const CHAR_MAP: Record<string, number> = {
  '£': 0x23, '#': 0x5f, '←': 0x5b, '½': 0x5c, '→': 0x5d, '↑': 0x5e,
  '‾': 0x60, '¼': 0x7b, '‖': 0x7c, '¾': 0x7d, '÷': 0x7e, '█': 0x7f,
  '—': 0x2d, '–': 0x2d, '’': 0x27, '‘': 0x27, '“': 0x22, '”': 0x22,
  '·': 0x2e, '•': 0x2e, '…': 0x2e,
};

export class MarkupError extends Error {}

/**
 * Compile markup to a 40-byte teletext row.
 *
 * Over-long rows are an authoring bug, not something to silently truncate, so
 * they throw -- except in `lenient` mode, which the agent pipeline uses so a
 * model's overrun degrades to a clipped line rather than a blank page.
 */
export function row(markup: string, lenient = false): Uint8Array {
  const out = new Uint8Array(COLS).fill(0x20);
  let col = 0;
  let i = 0;

  const put = (byte: number) => {
    if (col >= COLS) {
      if (lenient) return;
      throw new MarkupError(
        `row overflows 40 columns at "${markup.slice(0, 48)}..."`,
      );
    }
    out[col++] = byte;
  };

  /**
   * Malformed markup.
   *
   * In strict mode this is an authoring bug and throws. In lenient mode it
   * must not: lenient mode exists so that a language model's output degrades
   * to a slightly worse row instead of taking the page off air, and a model
   * will eventually emit a stray brace. A property test shrank exactly that
   * case to the single character "{".
   */
  const malformed = (message: string, fallback: () => void): void => {
    if (!lenient) throw new MarkupError(message);
    fallback();
  };

  while (i < markup.length) {
    const ch = markup[i]!;
    if (ch === '{') {
      const end = markup.indexOf('}', i);
      if (end < 0) {
        // No closing brace: treat it as the literal character it looks like.
        malformed(`unterminated token in "${markup}"`, () => put(0x7b));
        i++;
        continue;
      }
      const tok = markup.slice(i + 1, end);
      i = end + 1;

      if (tok in TOKENS) { put(TOKENS[tok]!); continue; }
      if (tok.startsWith('~')) {
        const n = Number.parseInt(tok.slice(1), 10);
        if (!Number.isFinite(n) || n < 0) {
          malformed(`bad {~n}: ${tok}`, () => {});
          continue;
        }
        for (let s = 0; s < n; s++) put(0x20);
        continue;
      }
      if (tok.startsWith('x')) {
        const v = Number.parseInt(tok.slice(1), 16);
        if (!Number.isFinite(v)) {
          malformed(`bad {xHH}: ${tok}`, () => {});
          continue;
        }
        put(v & 0x7f);
        continue;
      }
      // An unknown token was meant to be a control code, so drop it rather
      // than spelling its name across six columns of the page.
      malformed(`unknown token {${tok}}`, () => {});
      continue;
    }

    i++;
    const mapped = CHAR_MAP[ch];
    if (mapped !== undefined) { put(mapped); continue; }
    const code = ch.codePointAt(0)!;
    // Anything outside the G0 set becomes a space: teletext has no fallback
    // font and a stray byte would render as garbage.
    put(code >= 0x20 && code <= 0x7f ? code : 0x20);
  }
  return out;
}

/** Visible width consumed by markup, control codes included. */
export function widthOf(markup: string): number {
  let w = 0;
  const bytes = row(markup, true);
  for (let i = COLS - 1; i >= 0; i--) {
    if (bytes[i] !== 0x20) { w = i + 1; break; }
  }
  return w;
}

/** Centre plain text in the 40-column grid, optionally behind a prefix. */
export function centre(text: string, prefix = '', width = COLS): string {
  const used = widthOf(prefix);
  const pad = Math.max(0, Math.floor((width - used - text.length) / 2));
  return `${prefix}{~${pad}}${text}`;
}

/**
 * Compile an ASCII bitmap into rows of block mosaics.
 *
 * Teletext graphics are 2x3 sixels per cell, so a 40-column row of mosaics is
 * an 80x3 pixel bitmap. Pass any number of 3-line groups and get one teletext
 * row back per group. '.' and ' ' are off, everything else is on.
 *
 * This is how the title cards and the bar charts in this project are drawn --
 * the same way a BBC graphic designer would have done it in 1983, except the
 * bitmap is checked into git.
 */
export function art(lines: readonly string[], colourToken = '{W}'): Uint8Array[] {
  if (lines.length % 3 !== 0) {
    throw new MarkupError(`art needs a multiple of 3 lines, got ${lines.length}`);
  }
  const rows: Uint8Array[] = [];
  const prefix = row(colourToken, true);
  // How many columns the colour prefix ate.
  let offset = 0;
  for (let i = 0; i < COLS; i++) {
    if (prefix[i] !== 0x20) offset = i + 1;
  }

  for (let group = 0; group < lines.length / 3; group++) {
    const out = new Uint8Array(COLS).fill(0x20);
    for (let i = 0; i < offset; i++) out[i] = prefix[i]!;

    const a = lines[group * 3]!;
    const b = lines[group * 3 + 1]!;
    const c = lines[group * 3 + 2]!;
    const on = (line: string, x: number): boolean => {
      const ch = line[x];
      return ch !== undefined && ch !== '.' && ch !== ' ';
    };

    for (let col = offset; col < COLS; col++) {
      const x = (col - offset) * 2;
      let code = 0x20; // mosaic base: bit 5 set, no sixels
      if (on(a, x)) code |= 0x01;
      if (on(a, x + 1)) code |= 0x02;
      if (on(b, x)) code |= 0x04;
      if (on(b, x + 1)) code |= 0x08;
      if (on(c, x)) code |= 0x10;
      if (on(c, x + 1)) code |= 0x40;
      out[col] = code;
    }
    rows.push(out);
  }
  return rows;
}

/**
 * Draw a horizontal bar as separated mosaics -- the classic teletext chart.
 * `fraction` is 0..1 of `cells` columns; each cell is two sixels wide, so the
 * effective resolution is twice the column count.
 */
export function bar(fraction: number, cells: number, colourToken = '{Y}'): Uint8Array {
  const total = cells * 2;
  const filled = Math.max(0, Math.min(total, Math.round(fraction * total)));
  const line = '#'.repeat(filled).padEnd(total, '.');
  return art([line, line, line], colourToken)[0]!;
}
