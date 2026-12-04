/**
 * The built-in skin, generated from source.
 * ----------------------------------------------------------------------------
 * This file DRAWS the default skin rather than loading it. Run
 * `npm run make:skin` and it writes `nullwave-classic.wsz` -- a real archive of
 * real bitmaps at the real coordinates, which the original player could open.
 *
 * Why go to the trouble:
 *
 *   1. **No borrowed artwork.** The historical skin corpus is other people's
 *      creative work. Generating ours means the repository contains no image
 *      files at all and no third-party art.
 *   2. **The loader is tested by the player itself.** The default skin goes
 *      through the same `Skin` object, the same sprite table and the same blit
 *      path as a downloaded one. There is no privileged "built-in" rendering
 *      path that could work while the real one is broken -- a class of bug that
 *      would otherwise only appear on somebody else's machine.
 *   3. It is the same argument as the bitmap font: the look is *constructed*,
 *      so it is honest about what it is.
 *
 * Everything is one-pixel bevels, vertical gradients and blitted glyphs,
 * because that is the entire vocabulary the format supports.
 */

import { Painter, hex, type RGB } from '../core/paint.js';
import type { Bitmap } from '../core/bitmap.js';
import {
  BALANCE, CBUTTONS, EQ, EQ_BANDS, MAIN_HEIGHT, MAIN_WIDTH, NUMBERS, TEXT, VOLUME,
} from './sprites.js';

/** The palette. One place, so the whole skin can be re-tinted in one edit. */
export const PALETTE = {
  chromeTop: hex('#3c3c48'),
  chromeBottom: hex('#20202a'),
  chromeMid: hex('#2e2e38'),
  light: hex('#6c6c80'),
  dark: hex('#0c0c12'),
  shadow: hex('#16161e'),
  displayBg: hex('#02060a'),
  displayGrid: hex('#0a1420'),
  green: hex('#2ae06a'),
  greenDim: hex('#0e6b34'),
  cyan: hex('#5ce0d0'),
  amber: hex('#e0b23a'),
  text: hex('#c8c8d8'),
  textDim: hex('#74748a'),
  titleActive: hex('#2ae06a'),
  titleInactive: hex('#5a5a6e'),
  accent: hex('#8a4ae0'),
} as const;

/** Default visualiser palette: 24 entries, dark to hot, as VISCOLOR.TXT. */
export const DEFAULT_VISCOLOR: readonly RGB[] = [
  hex('#000000'), hex('#0a2a14'), hex('#0e3a1c'), hex('#124a24'),
  hex('#165a2c'), hex('#1a6a34'), hex('#1e7a3c'), hex('#228a44'),
  hex('#269a4c'), hex('#2aaa54'), hex('#2eba5c'), hex('#32ca64'),
  hex('#4ad46e'), hex('#6ade78'), hex('#8ae882'), hex('#aaf28c'),
  hex('#e0b23a'), hex('#e09a30'), hex('#e08226'), hex('#e06a1c'),
  hex('#e05212'), hex('#d03a10'), hex('#c0280e'), hex('#ffffff'),
];

/* -------------------------------------------------------------------------- */
/* Shared pieces                                                              */
/* -------------------------------------------------------------------------- */

const P = PALETTE;

/** A raised chrome panel, the default look for anything clickable. */
function chromePanel(p: Painter, x: number, y: number, w: number, h: number, pressed = false): void {
  p.gradientV(x, y, w, h, pressed ? P.chromeBottom : P.chromeTop, pressed ? P.chromeMid : P.chromeBottom);
  p.bevel(x, y, w, h, P.light, P.dark, pressed);
}

/** A sunken well, for displays and slider troughs. */
function well(p: Painter, x: number, y: number, w: number, h: number, fill: RGB = P.displayBg): void {
  p.rect(x, y, w, h, fill);
  p.bevel(x, y, w, h, P.light, P.dark, true);
}

/**
 * A seven-segment digit in a 9x13 cell.
 *
 * The time readout was a seven-segment display, not a font, which is why 1 is
 * narrow and 7 has no serif. Drawing it as segments rather than as glyphs keeps
 * that property for free.
 */
const SEGMENTS: Readonly<Record<string, readonly string[]>> = {
  '0': ['top', 'tl', 'tr', 'bl', 'br', 'bottom'],
  '1': ['tr', 'br'],
  '2': ['top', 'tr', 'middle', 'bl', 'bottom'],
  '3': ['top', 'tr', 'middle', 'br', 'bottom'],
  '4': ['tl', 'tr', 'middle', 'br'],
  '5': ['top', 'tl', 'middle', 'br', 'bottom'],
  '6': ['top', 'tl', 'middle', 'bl', 'br', 'bottom'],
  '7': ['top', 'tr', 'br'],
  '8': ['top', 'tl', 'tr', 'middle', 'bl', 'br', 'bottom'],
  '9': ['top', 'tl', 'tr', 'middle', 'br', 'bottom'],
  '-': ['middle'],
  ' ': [],
};

function sevenSegment(p: Painter, x: number, y: number, ch: string, on: RGB, off: RGB): void {
  const lit = new Set(SEGMENTS[ch] ?? []);
  const w = 9;
  const h = 13;
  const colour = (name: string): RGB => (lit.has(name) ? on : off);

  // Horizontal bars, inset by one pixel at each end so the corners read.
  p.rect(x + 2, y, w - 4, 2, colour('top'));
  p.rect(x + 2, y + (h >> 1) - 1, w - 4, 2, colour('middle'));
  p.rect(x + 2, y + h - 2, w - 4, 2, colour('bottom'));
  // Verticals.
  p.rect(x, y + 1, 2, (h >> 1) - 1, colour('tl'));
  p.rect(x + w - 2, y + 1, 2, (h >> 1) - 1, colour('tr'));
  p.rect(x, y + (h >> 1) + 1, 2, (h >> 1) - 2, colour('bl'));
  p.rect(x + w - 2, y + (h >> 1) + 1, 2, (h >> 1) - 2, colour('br'));
}

/* -------------------------------------------------------------------------- */
/* Sheets                                                                     */
/* -------------------------------------------------------------------------- */

function makeMain(): Bitmap {
  const p = Painter.create(MAIN_WIDTH, MAIN_HEIGHT);

  // Body.
  p.gradientV(0, 0, MAIN_WIDTH, MAIN_HEIGHT, P.chromeTop, P.chromeBottom);
  p.bevel(0, 0, MAIN_WIDTH, MAIN_HEIGHT, P.light, P.dark);

  // The display is three wells, not one, and the split is dictated by what
  // sits between them: the volume slider starts at y=57 and the visualiser
  // occupies x=24..100, so a single full-width panel would be overdrawn by
  // both. Top: time and title. Bottom left: the visualiser. Bottom right: the
  // bitrate, sample rate and channel lamps.
  //
  // These wells are FLAT BLACK, with no scanline texture. An earlier version
  // drew a faint grid across them, which looked right in isolation and wrong
  // in use: text and digits are blitted as opaque cells carrying their own
  // background, so every glyph punched a dark rectangle through the grid and
  // the title sat in a visible box. The texture has to live in the sprites or
  // nowhere, and nowhere is what the original did.
  well(p, 23, 23, 243, 18);

  // Visualiser well.
  well(p, 23, 42, 78, 18);

  // Readout well, to the right of the visualiser.
  well(p, 104, 41, 162, 16);

  // Slider troughs. The filmstrip frames are drawn into volume.bmp, so these
  // are only the recesses they sit in.
  well(p, 106, 56, 70, 15, P.chromeBottom);
  well(p, 176, 56, 40, 15, P.chromeBottom);

  // Position bar recess.
  well(p, 15, 71, 251, 12, P.chromeBottom);

  // Transport button plate.
  chromePanel(p, 14, 86, 124, 22);
  chromePanel(p, 134, 87, 26, 20);

  // Units beside the readouts. The numbers themselves are drawn at run time,
  // so these sit clear of the widest value each can take: four digits of
  // kbps (lossless PCM reports 1411) and two of kHz.
  p.text(131, 43, 'KBPS', P.textDim);
  p.text(171, 43, 'KHZ', P.textDim);

  // Branding: a small llama silhouette, drawn as a sprite of pixels. It is a
  // nod, not a logo -- the trademark belongs to somebody else.
  const llama = [
    '..##.....',
    '.####....',
    '.####.##.',
    '..########',
    '...######.',
    '...##.##..',
    '...#...#..',
  ];
  llama.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') p.pixel(252 + i - 4, 88 + j, P.light);
    }
  });

  return p.bitmap;
}

function makeTitlebar(): Bitmap {
  // Width must cover x=27+275; height must cover the shade strips at y=42+14.
  const p = Painter.create(27 + MAIN_WIDTH, 60);

  /** One 9x9 window button with a glyph drawn into it. */
  const button = (x: number, y: number, glyph: readonly string[], pressed: boolean): void => {
    chromePanel(p, x, y, 9, 9, pressed);
    glyph.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === '#') p.pixel(x + 2 + i + (pressed ? 1 : 0), y + 2 + j + (pressed ? 1 : 0), P.text);
      }
    });
  };

  const MENU = ['#####', '.....', '#####', '.....', '#####'];
  const MIN = ['.....', '.....', '.....', '.....', '#####'];
  const SHADE = ['.....', '.....', '#####', '.....', '.....'];
  const CLOSE = ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'];
  const UNSHADE = ['..#..', '.###.', '#####', '.....', '.....'];

  button(0, 0, MENU, false);
  button(0, 9, MENU, true);
  button(9, 0, MIN, false);
  button(9, 9, MIN, true);
  button(18, 0, CLOSE, false);
  button(18, 9, CLOSE, true);
  button(0, 18, SHADE, false);
  button(9, 18, SHADE, true);
  button(0, 27, UNSHADE, false);
  button(9, 27, UNSHADE, true);

  /** A title strip. `active` picks the lit colour. */
  const strip = (y: number, active: boolean, label: string): void => {
    p.gradientV(27, y, MAIN_WIDTH, 14, P.chromeTop, P.chromeMid);
    p.bevel(27, y, MAIN_WIDTH, 14, P.light, P.dark);
    // The grab texture: two rows of dots either side of the caption, which is
    // how the era signalled "you may drag this".
    const colour = active ? P.titleActive : P.titleInactive;
    const textWidth = Painter.textWidth(label);
    const centre = 27 + Math.floor((MAIN_WIDTH - textWidth) / 2);
    for (let x = 27 + 10; x < centre - 6; x += 2) {
      p.pixel(x, y + 5, colour);
      p.pixel(x, y + 8, colour);
    }
    for (let x = centre + textWidth + 6; x < 27 + MAIN_WIDTH - 10; x += 2) {
      p.pixel(x, y + 5, colour);
      p.pixel(x, y + 8, colour);
    }
    p.text(centre, y + 4, label, colour);
  };

  strip(0, true, 'NULLWAVE');
  strip(15, false, 'NULLWAVE');
  strip(29, true, 'NULLWAVE');
  strip(43, false, 'NULLWAVE');

  return p.bitmap;
}

function makeCbuttons(): Bitmap {
  const p = Painter.create(136, 36);

  const ICONS: Readonly<Record<string, readonly string[]>> = {
    previous: ['#..#.#', '#.##.#', '####.#', '#.##.#', '#..#.#'],
    play: ['#....', '##...', '###..', '##...', '#....'],
    pause: ['##.##', '##.##', '##.##', '##.##', '##.##'],
    stop: ['#####', '#####', '#####', '#####', '#####'],
    next: ['#.#..#', '#.##.#', '#.####', '#.##.#', '#.#..#'],
  };

  const draw = (x: number, y: number, w: number, h: number, icon: readonly string[], pressed: boolean): void => {
    chromePanel(p, x, y, w, h, pressed);
    const iw = (icon[0] ?? '').length;
    const ox = x + Math.floor((w - iw) / 2) + (pressed ? 1 : 0);
    const oy = y + Math.floor((h - icon.length) / 2) + (pressed ? 1 : 0);
    icon.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === '#') p.pixel(ox + i, oy + j, P.text);
      }
    });
  };

  const order = [
    { icon: ICONS.previous!, sprite: CBUTTONS.previous },
    { icon: ICONS.play!, sprite: CBUTTONS.play },
    { icon: ICONS.pause!, sprite: CBUTTONS.pause },
    { icon: ICONS.stop!, sprite: CBUTTONS.stop },
    { icon: ICONS.next!, sprite: CBUTTONS.next },
  ];
  for (const { icon, sprite } of order) {
    draw(sprite.x, 0, sprite.w, sprite.h, icon, false);
    draw(sprite.x, 18, sprite.w, sprite.h, icon, true);
  }

  // Eject: an up arrow over a baseline.
  const EJECT = ['..#..', '.###.', '#####', '.....', '#####'];
  draw(CBUTTONS.eject.x, 0, CBUTTONS.eject.w, CBUTTONS.eject.h, EJECT, false);
  draw(CBUTTONS.eject.x, 16, CBUTTONS.eject.w, CBUTTONS.eject.h, EJECT, true);

  return p.bitmap;
}

function makeShufrep(): Bitmap {
  const p = Painter.create(92, 85);

  const toggle = (x: number, y: number, w: number, h: number, label: string, on: boolean, pressed: boolean): void => {
    chromePanel(p, x, y, w, h, pressed);
    const colour = on ? P.green : P.textDim;
    const tw = Painter.textWidth(label);
    p.text(
      x + Math.floor((w - tw) / 2) + (pressed ? 1 : 0),
      y + Math.floor((h - 6) / 2) + (pressed ? 1 : 0),
      label, colour,
    );
  };

  toggle(0, 0, 28, 15, 'REP', false, false);
  toggle(0, 15, 28, 15, 'REP', false, true);
  toggle(0, 30, 28, 15, 'REP', true, false);
  toggle(0, 45, 28, 15, 'REP', true, true);

  toggle(28, 0, 47, 15, 'SHUF', false, false);
  toggle(28, 15, 47, 15, 'SHUF', false, true);
  toggle(28, 30, 47, 15, 'SHUF', true, false);
  toggle(28, 45, 47, 15, 'SHUF', true, true);

  toggle(0, 61, 23, 12, 'EQ', false, false);
  toggle(0, 73, 23, 12, 'EQ', true, false);
  toggle(46, 61, 23, 12, 'EQ', false, true);
  toggle(46, 73, 23, 12, 'EQ', true, true);

  toggle(23, 61, 23, 12, 'PL', false, false);
  toggle(23, 73, 23, 12, 'PL', true, false);
  toggle(69, 61, 23, 12, 'PL', false, true);
  toggle(69, 73, 23, 12, 'PL', true, true);

  return p.bitmap;
}

function makeNumbers(): Bitmap {
  // Eleven cells: ten digits and a blank.
  const p = Painter.create(NUMBERS.cellWidth * 12, NUMBERS.cellHeight);
  p.clear(P.displayBg);
  const chars = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ' ', '-'];
  chars.forEach((ch, i) => {
    // Lit digits keep their unlit segments faintly visible, which is what a
    // real seven-segment display does. The BLANK cell must not: it is used for
    // the leading digit under ten minutes, and a ghost eight sitting there
    // reads as a fault rather than as an empty position.
    const off = ch === ' ' ? P.displayBg : P.displayGrid;
    sevenSegment(p, i * NUMBERS.cellWidth, 0, ch, P.green, off);
  });
  return p.bitmap;
}

function makeText(): Bitmap {
  const p = Painter.create(TEXT.charWidth * TEXT.columns, TEXT.charHeight * 3);
  p.clear(P.displayBg);
  // The character order is part of the format, so iterate the declared rows
  // rather than inventing a layout.
  TEXT.charset.forEach((row, rowIndex) => {
    for (let col = 0; col < TEXT.columns; col++) {
      const ch = row[col] ?? '\u0000';
      if (ch === '\u0000') continue;
      // Draw into the cell with no spacing: the cell IS the advance.
      const glyph = ch;
      const x = col * TEXT.charWidth;
      const y = rowIndex * TEXT.charHeight;
      p.text(x, y, glyph, P.cyan, 0);
    }
  });
  return p.bitmap;
}

/**
 * Volume and balance are 28-frame filmstrips: the frame index encodes the
 * level, and the artwork can therefore change colour as it rises. The original
 * went green to red, which is a VU meter habit.
 */
function makeFilmstrip(width: number, frames: number, withThumb: boolean): Bitmap {
  const height = withThumb ? frames * 13 + 69 : frames * 13;
  const p = Painter.create(width, height);

  for (let frame = 0; frame < frames; frame++) {
    const y = frame * 13;
    const t = frames <= 1 ? 0 : frame / (frames - 1);
    p.rect(0, y, width, 13, P.chromeBottom);
    // The lit portion, coloured by level.
    const lit = Math.round(t * (width - 4));
    const colour: RGB = t < 0.6
      ? [Math.round(42 + t * 120), 224, Math.round(106 - t * 60)]
      : [224, Math.round(224 - (t - 0.6) * 420), 48];
    for (let x = 0; x < lit; x++) {
      // Vertical ticks rather than a solid bar: a 1998 slider track.
      if (x % 2 === 0) p.vline(2 + x, y + 4, 5, colour);
    }
    p.hline(2, y + 10, width - 4, P.shadow);
  }

  if (withThumb) {
    // Thumbs live at a fixed y in the sheet, after the frames.
    const thumbY = 422;
    const thumb = (x: number, pressed: boolean): void => {
      chromePanel(p, x, thumbY, 14, 11, pressed);
      p.vline(x + 6, thumbY + 3, 5, pressed ? P.green : P.light);
    };
    thumb(0, true);
    thumb(15, false);
  }

  return p.bitmap;
}

function makePosbar(): Bitmap {
  const p = Painter.create(307, 10);
  // Background track.
  p.rect(0, 0, 248, 10, P.chromeBottom);
  p.bevel(0, 0, 248, 10, P.light, P.dark, true);
  for (let x = 4; x < 244; x += 4) p.vline(x, 4, 2, P.shadow);

  const thumb = (x: number, pressed: boolean): void => {
    chromePanel(p, x, 0, 29, 10, pressed);
    for (let i = 0; i < 3; i++) p.vline(x + 12 + i * 3, 2, 6, pressed ? P.green : P.light);
  };
  thumb(248, false);
  thumb(278, true);
  return p.bitmap;
}

/**
 * A condensed 4x5 alphabet, used only by the channel lamps.
 *
 * The format allots "STEREO" a 29-pixel cell. Six glyphs of the main 5x6 font
 * need 30 even with the tracking removed, and the one column that falls off
 * the end turns the final O into a C -- which is exactly how it rendered
 * before this existed. Four-pixel letters with a one-pixel gap come to 29 on
 * the nose. Skin artists hand-drew these words for the same reason.
 */
const CONDENSED: Readonly<Record<string, readonly string[]>> = {
  S: ['.###', '#...', '.##.', '...#', '###.'],
  T: ['####', '.#..', '.#..', '.#..', '.#..'],
  E: ['####', '#...', '###.', '#...', '####'],
  R: ['###.', '#..#', '###.', '#.#.', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
  M: ['#..#', '####', '####', '#..#', '#..#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
};

function makeMonoster(): Bitmap {
  const p = Painter.create(56, 24);
  const lamp = (x: number, y: number, w: number, label: string, on: boolean): void => {
    p.rect(x, y, w, 12, P.displayBg);
    const colour = on ? P.green : P.displayGrid;
    const tw = label.length * 5 - 1;
    let at = x + Math.max(0, Math.floor((w - tw) / 2));
    for (const ch of label) {
      const glyph = CONDENSED[ch];
      if (glyph) {
        glyph.forEach((row, j) => {
          for (let i = 0; i < row.length; i++) {
            if (row[i] === '#') p.pixel(at + i, y + 3 + j, colour);
          }
        });
      }
      at += 5;
    }
  };
  lamp(0, 0, 29, 'STEREO', true);
  lamp(0, 12, 29, 'STEREO', false);
  lamp(29, 0, 27, 'MONO', true);
  lamp(29, 12, 27, 'MONO', false);
  return p.bitmap;
}

function makePlaypaus(): Bitmap {
  const p = Painter.create(42, 9);
  p.clear(P.displayBg);
  const icons: ReadonlyArray<readonly string[]> = [
    ['#..', '##.', '###', '##.', '#..'],            // play
    ['#.#', '#.#', '#.#', '#.#', '#.#'],            // pause
    ['###', '###', '###', '###', '###'],            // stop
  ];
  icons.forEach((icon, i) => {
    icon.forEach((row, j) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '#') p.pixel(i * 9 + 3 + x, 2 + j, P.green);
      }
    });
  });
  // The two one-pixel-wide state flags at 36 and 39.
  p.vline(37, 2, 5, P.green);
  p.vline(40, 2, 5, P.displayGrid);
  return p.bitmap;
}

function makeEqmain(): Bitmap {
  // Tall enough for the background, both title strips and both thumb states.
  const p = Painter.create(EQ.background.w, 188);

  p.gradientV(0, 0, EQ.background.w, 116, P.chromeTop, P.chromeBottom);
  p.bevel(0, 0, EQ.background.w, 116, P.light, P.dark);

  // The curve well behind the sliders.
  well(p, 13, 16, 249, 76);
  for (let y = 20; y < 90; y += 3) p.hline(14, y, 247, P.displayGrid);
  // Zero line.
  p.hline(14, 54, 247, P.greenDim);

  // Band labels along the bottom, in the hand-cut font.
  EQ_BANDS.forEach((hz, i) => {
    const label = hz >= 1000 ? `${Math.round(hz / 1000)}K` : `${hz}`;
    const x = EQ.bandX + i * EQ.bandSpacing;
    // Centre on the SLIDER PITCH (18px), not on the thumb (11px), and drop the
    // tracking: "170" "310" "600" are 17px each at one pixel of tracking and
    // run into one another, which turns the scale into one long number.
    const tw = label.length * 5;
    p.text(x + Math.floor((EQ.bandSpacing - tw) / 2) - 3, 96, label, P.textDim, 0);
  });
  p.text(EQ.preampX - 8, 96, 'PRE', P.textDim, 0);

  // Buttons: ON / AUTO, and their pressed variants, at the documented spots.
  const button = (x: number, y: number, w: number, label: string, on: boolean, pressed: boolean): void => {
    chromePanel(p, x, y, w, 12, pressed);
    const tw = Painter.textWidth(label);
    p.text(x + Math.floor((w - tw) / 2), y + 3, label, on ? P.green : P.textDim);
  };
  button(10, 119, 28, 'OFF', false, false);
  button(128, 119, 28, 'OFF', false, true);
  button(69, 119, 28, 'ON', true, false);
  button(187, 119, 28, 'ON', true, true);
  button(42, 119, 32, 'AUTO', false, false);
  button(100, 119, 32, 'AUTO', true, false);

  // Title strips.
  const strip = (y: number, active: boolean): void => {
    p.gradientV(0, y, EQ.background.w, 14, P.chromeTop, P.chromeMid);
    p.bevel(0, y, EQ.background.w, 14, P.light, P.dark);
    const colour = active ? P.titleActive : P.titleInactive;
    const label = 'EQUALISER';
    const tw = Painter.textWidth(label);
    p.text(Math.floor((EQ.background.w - tw) / 2), y + 4, label, colour);
  };
  strip(134, true);
  strip(149, false);

  // Slider thumbs.
  const thumb = (y: number, pressed: boolean): void => {
    chromePanel(p, 0, y, 11, 11, pressed);
    p.hline(2, y + 5, 7, pressed ? P.green : P.light);
  };
  thumb(164, false);
  thumb(176, true);

  return p.bitmap;
}

function makePledit(): Bitmap {
  const p = Painter.create(280, 112);
  p.clear(P.chromeBottom);

  // Corner and tile pieces at the coordinates the sprite table declares.
  const chrome = (x: number, y: number, w: number, h: number): void => {
    p.gradientV(x, y, w, h, P.chromeTop, P.chromeMid);
    p.bevel(x, y, w, h, P.light, P.dark);
  };

  chrome(0, 0, 25, 20);        // top left
  chrome(26, 0, 100, 20);      // top tile
  chrome(153, 0, 25, 20);      // top right
  chrome(179, 0, 25, 38);      // bottom tile
  chrome(0, 42, 12, 29);       // left tile
  chrome(31, 42, 20, 29);      // right tile
  chrome(0, 72, 125, 38);      // bottom left
  chrome(126, 72, 150, 38);    // bottom right

  // The caption belongs on the TITLE piece at y=21, not on the top tile at
  // y=0. The top tile is repeated across the window to fill it, so a word
  // painted there is painted again every 100 pixels: the bar reads
  // "PLAYLIST PLAYLISTPLAYLIST PLAY". Real pledit.bmp sheets separate the
  // two for exactly this reason, which is why the sprite table has both.
  p.gradientV(26, 21, 100, 20, P.chromeTop, P.chromeBottom);
  p.bevel(26, 21, 100, 20, P.light, P.dark);
  const capW = Painter.textWidth('PLAYLIST');
  p.text(26 + Math.floor((100 - capW) / 2), 28, 'PLAYLIST', P.titleActive);

  // Scroll thumb.
  chrome(52, 53, 8, 18);

  // Buttons along the bottom edge, drawn into the bottom-left piece.
  ['ADD', 'REM', 'SEL', 'MISC'].forEach((label, i) => {
    const x = 6 + i * 29;
    chrome(x, 80, 26, 14);
    const tw = Painter.textWidth(label);
    p.text(x + Math.floor((26 - tw) / 2), 84, label, P.textDim);
  });

  return p.bitmap;
}

/* -------------------------------------------------------------------------- */
/* Assembly                                                                   */
/* -------------------------------------------------------------------------- */

/** Every sheet of the built-in skin, keyed by its archive filename. */
export function buildBuiltinSheets(): Map<string, Bitmap> {
  return new Map<string, Bitmap>([
    ['main.bmp', makeMain()],
    ['titlebar.bmp', makeTitlebar()],
    ['cbuttons.bmp', makeCbuttons()],
    ['shufrep.bmp', makeShufrep()],
    ['numbers.bmp', makeNumbers()],
    ['text.bmp', makeText()],
    ['volume.bmp', makeFilmstrip(VOLUME.frameWidth, VOLUME.frames, true)],
    ['balance.bmp', makeFilmstrip(BALANCE.frameWidth, BALANCE.frames, false)],
    ['posbar.bmp', makePosbar()],
    ['monoster.bmp', makeMonoster()],
    ['playpaus.bmp', makePlaypaus()],
    ['eqmain.bmp', makeEqmain()],
    ['pledit.bmp', makePledit()],
  ]);
}

/** `VISCOLOR.TXT` for the built-in skin, in the format the original parsed. */
export function buildViscolorText(): string {
  return `${DEFAULT_VISCOLOR
    .map((c, i) => `${c[0]},${c[1]},${c[2]} // ${i === 0 ? 'background' : i === 23 ? 'oscilloscope' : `band ${i}`}`)
    .join('\r\n')}\r\n`;
}

/** `PLEDIT.TXT`, which carried the playlist's colours and font. */
export function buildPleditText(): string {
  const toHex = (c: RGB): string =>
    `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return [
    '[Text]',
    `Normal=${toHex(PALETTE.text)}`,
    `Current=${toHex(PALETTE.green)}`,
    `NormalBG=${toHex(PALETTE.displayBg)}`,
    `SelectedBG=${toHex(PALETTE.accent)}`,
    'Font=Arial',
    '',
  ].join('\r\n');
}

/** Note shipped inside the archive, so the file explains itself. */
export function buildReadmeText(): string {
  return [
    'Nullwave Classic',
    '',
    'This skin was GENERATED from source code, not drawn in an image editor.',
    'See src/skin/builtin.ts in the Nullwave repository: every bevel, gradient',
    'and glyph in these bitmaps is a function call, and the 5x6 font in',
    'TEXT.BMP is cut by hand as binary literals in src/skin/font5x6.ts.',
    '',
    'It is laid out to the classic 2.x sprite coordinates, so it should load in',
    'any player that reads that format.',
    '',
    'MIT licensed, like the rest of the project.',
    '',
  ].join('\r\n');
}
