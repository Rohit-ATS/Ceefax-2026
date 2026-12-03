/**
 * Codecs: Hamming 8/4, odd parity, T42 packets, .tti page files.
 *
 * Codecs are where silent corruption lives, so these go further than "it
 * round-trips": the Hamming tests assert that every single-bit error in every
 * codeword is corrected, which is the entire reason the code is in the
 * standard.
 */

import { describe, expect, it } from 'vitest';
import { COLS, blankPage } from '../src/mode7/level1.js';
import { row } from '../src/mode7/markup.js';
import {
  HAMMING_84, decodeT42, encodeHeader, encodePageT42, encodeRow, fromTti,
  ham84, mrag, oddParity, toTti, ttiEscape, ttiUnescape, unham84,
} from '../src/mode7/transport.js';

describe('Hamming 8/4', () => {
  it('round-trips every nibble', () => {
    for (let n = 0; n < 16; n++) {
      expect(unham84(ham84(n))).toBe(n);
    }
  });

  it('corrects every single-bit error in every codeword', () => {
    for (let n = 0; n < 16; n++) {
      const codeword = ham84(n);
      for (let bit = 0; bit < 8; bit++) {
        const corrupted = codeword ^ (1 << bit);
        expect(unham84(corrupted)).toBe(n);
      }
    }
  });

  it('has 16 distinct codewords', () => {
    expect(new Set(HAMMING_84).size).toBe(16);
  });

  it('every pair of codewords differs in at least 3 bits', () => {
    // Minimum distance 3 is what makes single-bit correction possible.
    for (let a = 0; a < 16; a++) {
      for (let b = a + 1; b < 16; b++) {
        let diff = HAMMING_84[a]! ^ HAMMING_84[b]!;
        let weight = 0;
        while (diff) { weight += diff & 1; diff >>= 1; }
        expect(weight).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('odd parity', () => {
  it('gives every encoded byte an odd population count', () => {
    for (let b = 0; b < 128; b++) {
      let v = oddParity(b);
      let bits = 0;
      while (v) { bits += v & 1; v >>= 1; }
      expect(bits % 2).toBe(1);
    }
  });

  it('preserves the low seven bits', () => {
    for (let b = 0; b < 128; b++) {
      expect(oddParity(b) & 0x7f).toBe(b);
    }
  });
});

describe('MRAG', () => {
  it('sends magazine 8 as zero on the wire', () => {
    const [a] = mrag(8, 0);
    expect(unham84(a) & 0x07).toBe(0);
  });

  it('round-trips magazine and packet number', () => {
    for (const magazine of [1, 2, 3, 4, 5, 6, 7, 8]) {
      for (const packet of [0, 1, 2, 11, 23, 24]) {
        const [a, b] = mrag(magazine, packet);
        const da = unham84(a);
        const db = unham84(b);
        const decodedMag = (da & 0x07) === 0 ? 8 : da & 0x07;
        const decodedPacket = ((da >> 3) & 0x01) | (db << 1);
        expect(decodedMag).toBe(magazine);
        expect(decodedPacket).toBe(packet);
      }
    }
  });
});

describe('T42 packets', () => {
  it('produces 42-byte packets', () => {
    const page = blankPage(0x101);
    expect(encodeHeader(page)).toHaveLength(42);
    expect(encodeRow(1, 3, new Uint8Array(COLS))).toHaveLength(42);
  });

  it('round-trips a page through the packet stream', () => {
    const page = blankPage(0x234);
    page.rows[0] = row('{w}P234{~1}{c}CEEFAX');
    page.rows[1] = row('{y}{dh}HEADLINE');
    page.rows[7] = row('{w}Body copy with {c}figures{w}.');
    page.rows[24] = row('{r}RED{~7}{g}GREEN');

    const decoded = decodeT42(encodePageT42(page));
    expect(decoded).toHaveLength(1);
    const back = decoded[0]!;
    expect(back.number).toBe(0x234);
    for (const r of [1, 7, 24]) {
      expect(Array.from(back.rows[r]!)).toEqual(Array.from(page.rows[r]!));
    }
  });

  it('carries the header text in columns 8..39 of row 0', () => {
    const page = blankPage(0x101);
    page.rows[0] = row('{w}P101{~1}{c}CEEFAX{~1}{w}101');
    const decoded = decodeT42(encodePageT42(page))[0]!;
    // Columns 0..7 are the decoder's to overwrite and are not transmitted.
    for (let c = 8; c < COLS; c++) {
      expect(decoded.rows[0]![c]).toBe(page.rows[0]![c]);
    }
  });

  it('does not transmit blank rows', () => {
    const page = blankPage(0x101);
    page.rows[5] = row('{w}only this row');
    // header + one row
    expect(encodePageT42(page).length).toBe(42 * 2);
  });

  it('preserves the newsflash and subtitle control bits', () => {
    const page = blankPage(0x888);
    page.flags.subtitle = true;
    const back = decodeT42(encodePageT42(page))[0]!;
    expect(back.flags.subtitle).toBe(true);
    expect(back.flags.newsflash).toBe(false);
  });
});

describe('.tti page files', () => {
  it('escapes control bytes as ESC + (byte + 0x40)', () => {
    const bytes = row('{r}AB');
    const text = ttiEscape(bytes);
    expect(text.charCodeAt(0)).toBe(0x1b);
    expect(text.charCodeAt(1)).toBe(0x41); // 0x01 + 0x40
    expect(text.slice(2)).toBe('AB');
  });

  it('round-trips escape and unescape', () => {
    const bytes = row('{m}{dh}TITLE{~2}{c}0123{fl}{r}!');
    expect(Array.from(ttiUnescape(ttiEscape(bytes)))).toEqual(Array.from(bytes));
  });

  it('round-trips a whole page', () => {
    const page = blankPage(0x302, 2);
    page.description = 'World monitor';
    page.dwellMs = 13000;
    page.fastext = [0x301, 0x501, 0x101, 0x100];
    page.rows[1] = row('{y}{dh}WORLD MONITOR');
    page.rows[12] = row('{c}SEISMIC EVENTS{~4}{w}18');
    page.rows[24] = row('{r}WEATHER{~3}{g}SPACE');

    const back = fromTti(toTti(page))[0]!;
    expect(back.number).toBe(0x302);
    expect(back.description).toBe('World monitor');
    expect(back.fastext).toEqual([0x301, 0x501, 0x101, 0x100]);
    expect(back.dwellMs).toBe(13000);
    for (const r of [1, 12, 24]) {
      expect(Array.from(back.rows[r]!)).toEqual(Array.from(page.rows[r]!));
    }
  });

  it('reads multiple pages from one file', () => {
    const a = blankPage(0x100);
    a.rows[1] = row('{w}INDEX');
    const b = blankPage(0x101);
    b.rows[1] = row('{w}NEWS');
    const parsed = fromTti(`${toTti(a)}${toTti(b)}`);
    expect(parsed.map((p) => p.number)).toEqual([0x100, 0x101]);
  });
});
