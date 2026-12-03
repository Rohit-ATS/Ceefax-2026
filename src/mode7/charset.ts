/**
 * SAA5050 character ROM, re-cut by hand.
 * ----------------------------------------------------------------------------
 * The Mullard SAA5050 was the teletext character generator in the BBC Micro,
 * every UK set-top decoder, and the Ceefax/ORACLE era of broadcast television.
 * It stored 96 displayable glyphs as 5x9 bitmaps inside a 6x10 character cell,
 * then applied "character rounding" on output to smooth diagonals -- which is
 * why teletext letterforms look curved despite being drawn on a 5-pixel grid.
 *
 * We deliberately do NOT use a webfont. A font would be an impression of
 * teletext; this is the data path. Every glyph below is a 5-bit-per-row bitmap,
 * bit 4 = leftmost pixel, 9 rows top to bottom. Rows 7 and 8 exist so that
 * lowercase descenders (g j p q y) and the comma can drop below the baseline,
 * exactly as the original ROM did.
 *
 * G0 set is the UK/English national option: 0x23 is a pound sign, 0x5F is a
 * hash, and the arrows, fractions and the solid block live in the upper range.
 */

export const GLYPH_W = 5;
export const GLYPH_H = 9;

/** Character cell, in source pixels, before rounding doubles it. */
export const CELL_W = 6;
export const CELL_H = 10;

type Glyph = readonly [
  number, number, number, number, number, number, number, number, number,
];

const G = (
  r0: number, r1: number, r2: number, r3: number,
  r4: number, r5: number, r6: number, r7 = 0, r8 = 0,
): Glyph => [r0, r1, r2, r3, r4, r5, r6, r7, r8];

/**
 * G0 alphanumerics, 0x20..0x7F. Index = code point - 0x20.
 */
export const G0_ENGLISH: readonly Glyph[] = [
  // 0x20 space
  G(0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000),
  // 0x21 !
  G(0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00000, 0b00100),
  // 0x22 "
  G(0b01010, 0b01010, 0b01010, 0b00000, 0b00000, 0b00000, 0b00000),
  // 0x23 GBP
  G(0b00110, 0b01001, 0b01000, 0b11100, 0b01000, 0b01000, 0b11111),
  // 0x24 $
  G(0b00100, 0b01111, 0b10100, 0b01110, 0b00101, 0b11110, 0b00100),
  // 0x25 %
  G(0b11000, 0b11001, 0b00010, 0b00100, 0b01000, 0b10011, 0b00011),
  // 0x26 &
  G(0b01100, 0b10010, 0b10100, 0b01000, 0b10101, 0b10010, 0b01101),
  // 0x27 '
  G(0b00100, 0b00100, 0b00100, 0b00000, 0b00000, 0b00000, 0b00000),
  // 0x28 (
  G(0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010),
  // 0x29 )
  G(0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000),
  // 0x2A *
  G(0b00000, 0b00100, 0b10101, 0b01110, 0b10101, 0b00100, 0b00000),
  // 0x2B +
  G(0b00000, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000),
  // 0x2C ,
  G(0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100, 0b01000),
  // 0x2D -
  G(0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000),
  // 0x2E .
  G(0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100),
  // 0x2F /
  G(0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000),
  // 0x30 0
  G(0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110),
  // 0x31 1
  G(0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110),
  // 0x32 2
  G(0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111),
  // 0x33 3
  G(0b11111, 0b00010, 0b00100, 0b00010, 0b00001, 0b10001, 0b01110),
  // 0x34 4
  G(0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010),
  // 0x35 5
  G(0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110),
  // 0x36 6
  G(0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110),
  // 0x37 7
  G(0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000),
  // 0x38 8
  G(0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110),
  // 0x39 9
  G(0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100),
  // 0x3A :
  G(0b00000, 0b00000, 0b00100, 0b00000, 0b00000, 0b00100, 0b00000),
  // 0x3B ;
  G(0b00000, 0b00000, 0b00100, 0b00000, 0b00000, 0b00100, 0b00100, 0b01000),
  // 0x3C <
  G(0b00010, 0b00100, 0b01000, 0b10000, 0b01000, 0b00100, 0b00010),
  // 0x3D =
  G(0b00000, 0b00000, 0b11111, 0b00000, 0b11111, 0b00000, 0b00000),
  // 0x3E >
  G(0b01000, 0b00100, 0b00010, 0b00001, 0b00010, 0b00100, 0b01000),
  // 0x3F ?
  G(0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b00000, 0b00100),
  // 0x40 @
  G(0b01110, 0b10001, 0b00001, 0b01101, 0b10101, 0b10101, 0b01110),
  // 0x41 A
  G(0b00100, 0b01010, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001),
  // 0x42 B
  G(0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110),
  // 0x43 C
  G(0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110),
  // 0x44 D
  G(0b11100, 0b10010, 0b10001, 0b10001, 0b10001, 0b10010, 0b11100),
  // 0x45 E
  G(0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111),
  // 0x46 F
  G(0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000),
  // 0x47 G
  G(0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111),
  // 0x48 H
  G(0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001),
  // 0x49 I
  G(0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110),
  // 0x4A J
  G(0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100),
  // 0x4B K
  G(0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001),
  // 0x4C L
  G(0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111),
  // 0x4D M
  G(0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001),
  // 0x4E N
  G(0b10001, 0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001),
  // 0x4F O
  G(0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110),
  // 0x50 P
  G(0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000),
  // 0x51 Q
  G(0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b01010, 0b00101),
  // 0x52 R
  G(0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001),
  // 0x53 S
  G(0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110),
  // 0x54 T
  G(0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100),
  // 0x55 U
  G(0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110),
  // 0x56 V
  G(0b10001, 0b10001, 0b10001, 0b01010, 0b01010, 0b00100, 0b00100),
  // 0x57 W
  G(0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001),
  // 0x58 X
  G(0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001),
  // 0x59 Y
  G(0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100),
  // 0x5A Z
  G(0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111),
  // 0x5B left arrow
  G(0b00000, 0b00100, 0b01000, 0b11111, 0b01000, 0b00100, 0b00000),
  // 0x5C one half
  G(0b01000, 0b11000, 0b01001, 0b01010, 0b00100, 0b01011, 0b10001),
  // 0x5D right arrow
  G(0b00000, 0b00100, 0b00010, 0b11111, 0b00010, 0b00100, 0b00000),
  // 0x5E up arrow
  G(0b00100, 0b01110, 0b10101, 0b00100, 0b00100, 0b00100, 0b00100),
  // 0x5F #
  G(0b01010, 0b01010, 0b11111, 0b01010, 0b11111, 0b01010, 0b01010),
  // 0x60 overbar
  G(0b11111, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000),
  // 0x61 a
  G(0b00000, 0b00000, 0b01110, 0b00001, 0b01111, 0b10001, 0b01111),
  // 0x62 b
  G(0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b11110),
  // 0x63 c
  G(0b00000, 0b00000, 0b01111, 0b10000, 0b10000, 0b10000, 0b01111),
  // 0x64 d
  G(0b00001, 0b00001, 0b01111, 0b10001, 0b10001, 0b10001, 0b01111),
  // 0x65 e
  G(0b00000, 0b00000, 0b01110, 0b10001, 0b11111, 0b10000, 0b01110),
  // 0x66 f
  G(0b00110, 0b01001, 0b01000, 0b11100, 0b01000, 0b01000, 0b01000),
  // 0x67 g
  G(0b00000, 0b00000, 0b01111, 0b10001, 0b10001, 0b01111, 0b00001, 0b01110),
  // 0x68 h
  G(0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b10001),
  // 0x69 i
  G(0b00100, 0b00000, 0b01100, 0b00100, 0b00100, 0b00100, 0b01110),
  // 0x6A j
  G(0b00010, 0b00000, 0b00110, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100),
  // 0x6B k
  G(0b10000, 0b10000, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010),
  // 0x6C l
  G(0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110),
  // 0x6D m
  G(0b00000, 0b00000, 0b11110, 0b10101, 0b10101, 0b10101, 0b10101),
  // 0x6E n
  G(0b00000, 0b00000, 0b11110, 0b10001, 0b10001, 0b10001, 0b10001),
  // 0x6F o
  G(0b00000, 0b00000, 0b01110, 0b10001, 0b10001, 0b10001, 0b01110),
  // 0x70 p
  G(0b00000, 0b00000, 0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000),
  // 0x71 q
  G(0b00000, 0b00000, 0b01111, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001),
  // 0x72 r
  G(0b00000, 0b00000, 0b01111, 0b10000, 0b10000, 0b10000, 0b10000),
  // 0x73 s
  G(0b00000, 0b00000, 0b01111, 0b10000, 0b01110, 0b00001, 0b11110),
  // 0x74 t
  G(0b01000, 0b01000, 0b11110, 0b01000, 0b01000, 0b01001, 0b00110),
  // 0x75 u
  G(0b00000, 0b00000, 0b10001, 0b10001, 0b10001, 0b10001, 0b01111),
  // 0x76 v
  G(0b00000, 0b00000, 0b10001, 0b10001, 0b01010, 0b01010, 0b00100),
  // 0x77 w
  G(0b00000, 0b00000, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010),
  // 0x78 x
  G(0b00000, 0b00000, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001),
  // 0x79 y
  G(0b00000, 0b00000, 0b10001, 0b10001, 0b10001, 0b01111, 0b00001, 0b01110),
  // 0x7A z
  G(0b00000, 0b00000, 0b11111, 0b00010, 0b00100, 0b01000, 0b11111),
  // 0x7B one quarter
  G(0b01000, 0b11000, 0b01001, 0b01010, 0b00100, 0b01110, 0b00010),
  // 0x7C double bar
  G(0b01010, 0b01010, 0b01010, 0b01010, 0b01010, 0b01010, 0b01010),
  // 0x7D three quarters
  G(0b11000, 0b00100, 0b11001, 0b00010, 0b10100, 0b01110, 0b00010),
  // 0x7E divide
  G(0b00000, 0b00100, 0b00000, 0b11111, 0b00000, 0b00100, 0b00000),
  // 0x7F solid block
  G(0b11111, 0b11111, 0b11111, 0b11111, 0b11111, 0b11111, 0b11111, 0b11111, 0b11111),
];

/**
 * Look up a G0 glyph bitmap. Codes outside 0x20..0x7F render as a space, which
 * is what a real decoder does with an unmapped byte.
 */
export function g0Glyph(code: number): Glyph {
  const i = code - 0x20;
  if (i < 0 || i >= G0_ENGLISH.length) return G0_ENGLISH[0]!;
  return G0_ENGLISH[i]!;
}

/**
 * G1 block mosaics, generated rather than stored -- as the SAA5050 did.
 *
 * A mosaic character divides the cell into a 2 wide x 3 tall grid of
 * "sixels". The six bits live in the character code with a hole in the middle
 * (bit 5, 0x20, is the mosaic/alpha selector and is not a pixel):
 *
 *      bit0 bit1      top     left=0x01  right=0x02
 *      bit2 bit3      middle  left=0x04  right=0x08
 *      bit4 bit6      bottom  left=0x10  right=0x40
 *
 * Separated mosaics inset each sixel, leaving a one-pixel gap on the left and
 * top -- the "dotted" look used for graphs and borders.
 */
export function mosaicBitmap(code: number, separated: boolean): Glyph {
  const sixels = [
    (code & 0x01) !== 0, (code & 0x02) !== 0,
    (code & 0x04) !== 0, (code & 0x08) !== 0,
    (code & 0x10) !== 0, (code & 0x40) !== 0,
  ];
  // Row bands inside a 9-row glyph: 3 / 3 / 3.
  const bands: ReadonlyArray<readonly number[]> = [[0, 1, 2], [3, 4, 5], [6, 7, 8]];
  const rows = new Array<number>(9).fill(0);

  for (let band = 0; band < 3; band++) {
    const left = sixels[band * 2]!;
    const right = sixels[band * 2 + 1]!;
    let pattern = 0;
    // Left sixel covers columns 0..2 (bits 4,3,2), right covers 3..4 (bits 1,0).
    if (left) pattern |= 0b11100;
    if (right) pattern |= 0b00011;
    for (const r of bands[band]!) {
      let v = pattern;
      if (separated) {
        // Drop the leading column of each sixel and the first row of each band.
        v &= 0b01101;
        if (r === bands[band]![0]) v = 0;
      }
      rows[r] = v;
    }
  }
  return rows as unknown as Glyph;
}

/**
 * Character rounding ("diagonal smoothing"). The SAA5050 doubled each 5x9
 * bitmap to 10x18, then for every EMPTY source pixel filled the quadrant
 * facing a pair of orthogonally-adjacent set pixels -- provided the diagonal
 * pixel beyond them was clear, so that interior corners of solid shapes were
 * left alone. This single trick is why teletext capitals look like they have
 * curves despite living on a 5-pixel grid.
 *
 * Returns a 10-wide x 18-tall boolean grid, row-major.
 */
export function roundGlyph(glyph: Glyph): Uint8Array {
  const out = new Uint8Array(10 * 18);
  const px = (x: number, y: number): boolean => {
    if (x < 0 || x >= GLYPH_W || y < 0 || y >= GLYPH_H) return false;
    return ((glyph[y]! >> (GLYPH_W - 1 - x)) & 1) === 1;
  };
  const set = (x: number, y: number) => { out[y * 10 + x] = 1; };

  for (let y = 0; y < GLYPH_H; y++) {
    for (let x = 0; x < GLYPH_W; x++) {
      const here = px(x, y);
      const X = x * 2;
      const Y = y * 2;
      if (here) {
        set(X, Y); set(X + 1, Y); set(X, Y + 1); set(X + 1, Y + 1);
        continue;
      }
      // Empty source pixel: round off the notch between two set neighbours.
      const up = px(x, y - 1), down = px(x, y + 1);
      const left = px(x - 1, y), right = px(x + 1, y);
      if (up && left && !px(x - 1, y - 1)) set(X, Y);
      if (up && right && !px(x + 1, y - 1)) set(X + 1, Y);
      if (down && left && !px(x - 1, y + 1)) set(X, Y + 1);
      if (down && right && !px(x + 1, y + 1)) set(X + 1, Y + 1);
    }
  }
  return out;
}
