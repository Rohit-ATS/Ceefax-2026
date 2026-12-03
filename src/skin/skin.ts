/**
 * A loaded skin, and the drawing surface it paints onto.
 * ----------------------------------------------------------------------------
 * Two things live here.
 *
 * **`Skin`** holds the sheets and knows how to cut sprites and text out of
 * them. It implements the one compatibility behaviour that matters most: the
 * fallback is PER SHEET, not per skin. A skin that ships only `MAIN.BMP` and
 * `CBUTTONS.BMP` inherits everything else from the built-in, which is exactly
 * what the original did and the reason half-finished skins from 2001 are still
 * usable.
 *
 * **`Blitter`** is the surface abstraction, and it earns its keep. The browser
 * implementation draws with `drawImage` from per-sheet canvases, which is fast.
 * The headless implementation draws into a `Bitmap` with the software
 * rasteriser. The entire interface renders through whichever is supplied, so:
 *
 *   - `tools/shots.ts` can render the real player to a PNG with no browser,
 *     which is how the screenshots in the README are made and how the layout
 *     was checked while building it;
 *   - there is no separate "preview" renderer that could drift from the real
 *     one.
 */

import { crop, type Bitmap } from '../core/bitmap.js';
import { Painter, type RGB } from '../core/paint.js';
import { readZip, type InflateRaw } from '../core/zip.js';
import { decodeBmp } from '../core/bitmap.js';
import { buildBuiltinSheets, DEFAULT_VISCOLOR, PALETTE } from './builtin.js';
import { NUMBERS, TEXT, type Sprite } from './sprites.js';

/** Where a skin draws to. */
export interface Blitter {
  /** Copy a rectangle of a sheet to a destination point. */
  blit(sheet: Bitmap, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void;
  /** Fill a rectangle, for the parts a skin does not cover. */
  fill(x: number, y: number, w: number, h: number, colour: RGB): void;
}

/** Headless blitter: draws into a Bitmap via the software rasteriser. */
export class PainterBlitter implements Blitter {
  constructor(readonly painter: Painter) {}

  blit(sheet: Bitmap, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
    // Cropping allocates, which is fine headlessly and never happens in the
    // browser path.
    this.painter.blit(crop(sheet, sx, sy, w, h), dx, dy);
  }

  fill(x: number, y: number, w: number, h: number, colour: RGB): void {
    this.painter.rect(x, y, w, h, colour);
  }
}

/** Playlist colours, from PLEDIT.TXT. */
export interface PleditColours {
  normal: RGB;
  current: RGB;
  normalBg: RGB;
  selectedBg: RGB;
  font: string;
}

const DEFAULT_PLEDIT: PleditColours = {
  normal: PALETTE.text,
  current: PALETTE.green,
  normalBg: PALETTE.displayBg,
  selectedBg: PALETTE.accent,
  font: 'Arial',
};

export class Skin {
  /** Sheets this skin actually provided. */
  private readonly own = new Map<string, Bitmap>();
  /** The built-in sheets, used for anything missing. */
  private static builtin: Map<string, Bitmap> | null = null;

  viscolor: readonly RGB[] = DEFAULT_VISCOLOR;
  pledit: PleditColours = DEFAULT_PLEDIT;
  name = 'Nullwave Classic';
  /** Sheets that came from the archive, for the "about this skin" panel. */
  readonly provided: string[] = [];
  /** Non-fatal problems, shown in the UI rather than swallowed. */
  readonly warnings: string[] = [];

  private constructor() {}

  private static builtinSheets(): Map<string, Bitmap> {
    // Generating the default skin costs a few milliseconds, so do it once.
    Skin.builtin ??= buildBuiltinSheets();
    return Skin.builtin;
  }

  /** The default skin: every sheet generated from source. */
  static createDefault(): Skin {
    const skin = new Skin();
    skin.name = 'Nullwave Classic';
    return skin;
  }

  /**
   * Load a `.wsz` (or `.zip`) archive.
   *
   * Never throws for a merely imperfect skin: a sheet that fails to decode is
   * recorded as a warning and inherited from the built-in. The only failure
   * that returns null is an archive we cannot read at all.
   */
  static async fromArchive(
    bytes: Uint8Array,
    name: string,
    inflate?: InflateRaw,
  ): Promise<Skin | null> {
    let files: Map<string, Uint8Array>;
    try {
      files = inflate ? await readZip(bytes, inflate) : await readZip(bytes);
    } catch {
      return null;
    }

    const skin = new Skin();
    skin.name = name.replace(/\.(wsz|zip)$/i, '');

    for (const [filename, data] of files) {
      if (filename.endsWith('.bmp')) {
        try {
          skin.own.set(filename, decodeBmp(data));
          skin.provided.push(filename);
        } catch (e) {
          skin.warnings.push(`${filename}: ${e instanceof Error ? e.message : 'unreadable'}`);
        }
      } else if (filename === 'viscolor.txt') {
        const parsed = parseViscolor(decodeText(data));
        if (parsed) skin.viscolor = parsed;
        else skin.warnings.push('viscolor.txt: could not parse, using defaults');
      } else if (filename === 'pledit.txt') {
        skin.pledit = parsePledit(decodeText(data));
      }
    }

    if (skin.provided.length === 0) {
      skin.warnings.push('archive contained no readable bitmaps');
      // Still return the skin: it will render as the default, and the warning
      // tells the user why, which beats silently doing nothing.
    }
    return skin;
  }

  /** A sheet, falling back to the built-in one. Never null for a known name. */
  sheet(name: string): Bitmap | null {
    const mine = this.own.get(name);
    if (mine) return mine;
    // `numbers.bmp` and `nums_ex.bmp` are the same thing under two names; a
    // skin may ship either.
    if (name === NUMBERS.sheet) {
      const ex = this.own.get(NUMBERS.altSheet);
      if (ex) return ex;
    }
    return Skin.builtinSheets().get(name) ?? null;
  }

  /** True when this sheet came from the archive rather than the fallback. */
  isOwn(name: string): boolean {
    return this.own.has(name);
  }

  /** Draw one sprite from the table. */
  draw(to: Blitter, sprite: Sprite, x: number, y: number): void {
    const sheet = this.sheet(sprite.sheet);
    if (!sheet) return;
    to.blit(sheet, sprite.x, sprite.y, sprite.w, sprite.h, x, y);
  }

  /**
   * Draw a string in the skin's bitmap font.
   *
   * Characters outside the format's charset become spaces. There is no
   * fallback font, which is a property of the medium rather than a limitation
   * of the code.
   */
  drawText(to: Blitter, x: number, y: number, value: string, maxChars = Infinity): number {
    const sheet = this.sheet(TEXT.sheet);
    if (!sheet) return 0;
    const upper = value.toUpperCase();
    let drawn = 0;
    for (const ch of upper) {
      if (drawn >= maxChars) break;
      const cell = textCell(ch);
      if (cell) {
        to.blit(
          sheet,
          cell.col * TEXT.charWidth, cell.row * TEXT.charHeight,
          TEXT.charWidth, TEXT.charHeight,
          x + drawn * TEXT.charWidth, y,
        );
      }
      drawn++;
    }
    return drawn * TEXT.charWidth;
  }

  /** How many characters fit in a pixel width. */
  static charsFor(width: number): number {
    return Math.max(0, Math.floor(width / TEXT.charWidth));
  }

  /** Draw one digit cell from numbers.bmp. `digit` may be -1 for blank. */
  drawDigit(to: Blitter, x: number, y: number, digit: number): void {
    const sheet = this.sheet(NUMBERS.sheet);
    if (!sheet) return;
    const index = digit >= 0 && digit <= 9 ? digit : NUMBERS.blank;
    const cells = Math.floor(sheet.width / NUMBERS.cellWidth);
    const safe = Math.min(index, Math.max(0, cells - 1));
    to.blit(
      sheet,
      safe * NUMBERS.cellWidth, 0,
      NUMBERS.cellWidth, NUMBERS.cellHeight,
      x, y,
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Text helpers                                                              */
/* -------------------------------------------------------------------------- */

/** Character to cell position in TEXT.BMP, built once from the declared order. */
const CELL_INDEX: Map<string, { row: number; col: number }> = (() => {
  const map = new Map<string, { row: number; col: number }>();
  TEXT.charset.forEach((row, rowIndex) => {
    for (let col = 0; col < row.length; col++) {
      const ch = row[col]!;
      if (ch === '\u0000') continue;
      if (!map.has(ch)) map.set(ch, { row: rowIndex, col });
    }
  });
  // A space is cell 30 of row 0 in the format's layout.
  map.set(' ', { row: 0, col: 30 });
  return map;
})();

function textCell(ch: string): { row: number; col: number } | null {
  return CELL_INDEX.get(ch) ?? CELL_INDEX.get(' ') ?? null;
}

function decodeText(bytes: Uint8Array): string {
  // Skin text files are Windows-era: latin-1 is a safer guess than utf-8, and
  // a stray high byte must not abort the parse.
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
}

/**
 * VISCOLOR.TXT: 24 lines of `r,g,b`, with anything after the numbers treated as
 * a comment. Entries 0-15 are the spectrum ramp, 16-22 the oscilloscope, 23 the
 * peak marker.
 */
export function parseViscolor(text: string): RGB[] | null {
  const colours: RGB[] = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    const match = /^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(line);
    if (!match) continue;
    colours.push([
      Math.min(255, Number.parseInt(match[1]!, 10)),
      Math.min(255, Number.parseInt(match[2]!, 10)),
      Math.min(255, Number.parseInt(match[3]!, 10)),
    ]);
  }
  if (colours.length === 0) return null;
  // Pad a short file by repeating the last entry rather than rejecting it.
  while (colours.length < 24) colours.push(colours[colours.length - 1]!);
  return colours.slice(0, 24);
}

/** PLEDIT.TXT: an INI of hex colours and a font name. */
export function parsePledit(text: string): PleditColours {
  const out: PleditColours = { ...DEFAULT_PLEDIT };
  const hexTriple = (value: string): RGB | null => {
    const m = /#?([0-9a-fA-F]{6})/.exec(value.trim());
    if (!m) return null;
    const v = m[1]!;
    return [
      Number.parseInt(v.slice(0, 2), 16),
      Number.parseInt(v.slice(2, 4), 16),
      Number.parseInt(v.slice(4, 6), 16),
    ];
  };
  for (const line of text.split(/\r\n|\r|\n/)) {
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1);
    const colour = hexTriple(value);
    switch (key) {
      case 'normal': if (colour) out.normal = colour; break;
      case 'current': if (colour) out.current = colour; break;
      case 'normalbg': if (colour) out.normalBg = colour; break;
      case 'selectedbg': if (colour) out.selectedBg = colour; break;
      case 'font': out.font = value.trim() || out.font; break;
      default: break;
    }
  }
  return out;
}
