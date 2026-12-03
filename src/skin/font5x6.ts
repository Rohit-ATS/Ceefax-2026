/**
 * The 5x6 bitmap font, cut by hand.
 * ----------------------------------------------------------------------------
 * The original had no font file. Text in the player was a BITMAP -- a grid of
 * 5x6 cells in `TEXT.BMP`, in a fixed character order -- and that is why the
 * song title looks the way it looks. A web font at 11px is a different object
 * wearing the same colours.
 *
 * So the glyphs live here, as readable binary, and the built-in skin's
 * `TEXT.BMP` is generated from them. Two consequences worth having:
 *
 *   - the player renders text through exactly the same path for its own skin as
 *     for a downloaded one: cut a 5x6 cell out of a bitmap and blit it;
 *   - a character outside the set cannot be displayed at all, which is honest.
 *     It becomes a space. There is no fallback font, because in 1998 there was
 *     no fallback font.
 *
 * '#' is ink, anything else is transparent. Five rows of glyph plus one row of
 * leading, which is where a descender goes if a glyph needs one.
 */

export const GLYPH_WIDTH = 5;
export const GLYPH_HEIGHT = 6;

type Glyph = readonly [string, string, string, string, string, string];

const G = (a: string, b: string, c: string, d: string, e: string, f = '.....'): Glyph =>
  [a, b, c, d, e, f];

export const FONT: Readonly<Record<string, Glyph>> = {
  ' ': G('.....', '.....', '.....', '.....', '.....'),

  A: G('.###.', '#...#', '#####', '#...#', '#...#'),
  B: G('####.', '#...#', '####.', '#...#', '####.'),
  C: G('.####', '#....', '#....', '#....', '.####'),
  D: G('####.', '#...#', '#...#', '#...#', '####.'),
  E: G('#####', '#....', '####.', '#....', '#####'),
  F: G('#####', '#....', '####.', '#....', '#....'),
  G: G('.####', '#....', '#..##', '#...#', '.###.'),
  H: G('#...#', '#...#', '#####', '#...#', '#...#'),
  I: G('#####', '..#..', '..#..', '..#..', '#####'),
  J: G('...##', '....#', '....#', '#...#', '.###.'),
  K: G('#...#', '#..#.', '###..', '#..#.', '#...#'),
  L: G('#....', '#....', '#....', '#....', '#####'),
  M: G('#...#', '##.##', '#.#.#', '#...#', '#...#'),
  N: G('#...#', '##..#', '#.#.#', '#..##', '#...#'),
  O: G('.###.', '#...#', '#...#', '#...#', '.###.'),
  P: G('####.', '#...#', '####.', '#....', '#....'),
  Q: G('.###.', '#...#', '#.#.#', '#..#.', '.##.#'),
  R: G('####.', '#...#', '####.', '#..#.', '#...#'),
  S: G('.####', '#....', '.###.', '....#', '####.'),
  T: G('#####', '..#..', '..#..', '..#..', '..#..'),
  U: G('#...#', '#...#', '#...#', '#...#', '.###.'),
  V: G('#...#', '#...#', '#...#', '.#.#.', '..#..'),
  W: G('#...#', '#...#', '#.#.#', '##.##', '#...#'),
  X: G('#...#', '.#.#.', '..#..', '.#.#.', '#...#'),
  Y: G('#...#', '.#.#.', '..#..', '..#..', '..#..'),
  Z: G('#####', '...#.', '..#..', '.#...', '#####'),

  '0': G('.###.', '#..##', '#.#.#', '##..#', '.###.'),
  '1': G('..#..', '.##..', '..#..', '..#..', '.###.'),
  '2': G('.###.', '#...#', '...#.', '.#...', '#####'),
  '3': G('####.', '....#', '.###.', '....#', '####.'),
  '4': G('#..#.', '#..#.', '#####', '...#.', '...#.'),
  '5': G('#####', '#....', '####.', '....#', '####.'),
  '6': G('.###.', '#....', '####.', '#...#', '.###.'),
  '7': G('#####', '....#', '...#.', '..#..', '..#..'),
  '8': G('.###.', '#...#', '.###.', '#...#', '.###.'),
  '9': G('.###.', '#...#', '.####', '....#', '.###.'),

  '.': G('.....', '.....', '.....', '.....', '..#..'),
  ',': G('.....', '.....', '.....', '..#..', '..#..', '.#...'),
  ':': G('.....', '..#..', '.....', '..#..', '.....'),
  ';': G('.....', '..#..', '.....', '..#..', '.#...'),
  '-': G('.....', '.....', '.###.', '.....', '.....'),
  '_': G('.....', '.....', '.....', '.....', '#####'),
  "'": G('..#..', '..#..', '.....', '.....', '.....'),
  '"': G('.#.#.', '.#.#.', '.....', '.....', '.....'),
  '!': G('..#..', '..#..', '..#..', '.....', '..#..'),
  '?': G('.###.', '#...#', '...#.', '..#..', '..#..'),
  '(': G('...#.', '..#..', '..#..', '..#..', '...#.'),
  ')': G('.#...', '..#..', '..#..', '..#..', '.#...'),
  '[': G('.###.', '.#...', '.#...', '.#...', '.###.'),
  ']': G('.###.', '...#.', '...#.', '...#.', '.###.'),
  '/': G('....#', '...#.', '..#..', '.#...', '#....'),
  '\\': G('#....', '.#...', '..#..', '...#.', '....#'),
  '+': G('.....', '..#..', '#####', '..#..', '.....'),
  '=': G('.....', '#####', '.....', '#####', '.....'),
  '*': G('.....', '.#.#.', '..#..', '.#.#.', '.....'),
  '^': G('..#..', '.#.#.', '.....', '.....', '.....'),
  '&': G('.##..', '#..#.', '.##..', '#..#.', '.##.#'),
  '%': G('#...#', '...#.', '..#..', '.#...', '#...#'),
  '$': G('.####', '##...', '.###.', '...##', '####.'),
  '#': G('.#.#.', '#####', '.#.#.', '#####', '.#.#.'),
  '@': G('.###.', '#..##', '#.#.#', '#..#.', '.###.'),
  '<': G('...#.', '..#..', '.#...', '..#..', '...#.'),
  '>': G('.#...', '..#..', '...#.', '..#..', '.#...'),
  // Nordic characters, which the format reserves cells for because the
  // original's author and much of its early community were Scandinavian.
  '\u00c5': G('..#..', '.###.', '#...#', '#####', '#...#'),
  '\u00d6': G('.#.#.', '.###.', '#...#', '#...#', '.###.'),
  '\u00c4': G('.#.#.', '.###.', '#...#', '#####', '#...#'),
};

/** Is this character in the set at all? */
export function hasGlyph(ch: string): boolean {
  return Object.prototype.hasOwnProperty.call(FONT, ch.toUpperCase());
}

/**
 * The glyph for a character, or the space glyph.
 *
 * Case is folded up: the format has no lower case, which is why every title in
 * every screenshot of the original is in capitals.
 */
export function glyphFor(ch: string): Glyph {
  return FONT[ch.toUpperCase()] ?? FONT[' ']!;
}

/** Characters the font can render, for tests and for the skin generator. */
export const CHARSET = Object.keys(FONT);
