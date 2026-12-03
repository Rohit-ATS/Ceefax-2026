/**
 * A tiny software rasteriser over `Bitmap`.
 * ----------------------------------------------------------------------------
 * This exists so the built-in skin can be DRAWN rather than shipped. Everything
 * here runs identically in a browser and in Node, with no canvas, which is what
 * lets `tools/make-skin.ts` emit a real `.wsz` file from the command line and
 * `tools/shots.ts` render the interface headlessly for the README.
 *
 * The primitive set is deliberately 1998: rectangles, one-pixel bevels, linear
 * gradients and blitted glyphs. No curves, no anti-aliasing, no alpha
 * compositing beyond a straight copy. A skin that needed more than this would
 * not be a skin.
 */

import { createBitmap, type Bitmap } from './bitmap.js';
import { GLYPH_HEIGHT, GLYPH_WIDTH, glyphFor } from '../skin/font5x6.js';

export type RGB = readonly [number, number, number];

export const rgb = (r: number, g: number, b: number): RGB => [r, g, b];

/** `#rrggbb` to a triple. Written for readability in the skin definition. */
export function hex(value: string): RGB {
  const v = value.replace('#', '');
  return [
    Number.parseInt(v.slice(0, 2), 16),
    Number.parseInt(v.slice(2, 4), 16),
    Number.parseInt(v.slice(4, 6), 16),
  ];
}

export class Painter {
  constructor(readonly bitmap: Bitmap) {}

  static create(width: number, height: number, fill?: RGB): Painter {
    const painter = new Painter(createBitmap(width, height));
    if (fill) painter.clear(fill);
    return painter;
  }

  get width(): number { return this.bitmap.width; }
  get height(): number { return this.bitmap.height; }

  pixel(x: number, y: number, colour: RGB, alpha = 255): void {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.bitmap.width || py >= this.bitmap.height) return;
    const o = (py * this.bitmap.width + px) * 4;
    this.bitmap.data[o] = colour[0];
    this.bitmap.data[o + 1] = colour[1];
    this.bitmap.data[o + 2] = colour[2];
    this.bitmap.data[o + 3] = alpha;
  }

  clear(colour: RGB): void {
    this.rect(0, 0, this.bitmap.width, this.bitmap.height, colour);
  }

  rect(x: number, y: number, w: number, h: number, colour: RGB): void {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) this.pixel(x + i, y + j, colour);
    }
  }

  /** One-pixel outline. */
  outline(x: number, y: number, w: number, h: number, colour: RGB): void {
    this.rect(x, y, w, 1, colour);
    this.rect(x, y + h - 1, w, 1, colour);
    this.rect(x, y, 1, h, colour);
    this.rect(x + w - 1, y, 1, h, colour);
  }

  /** Vertical linear gradient, the only shading the era allowed. */
  gradientV(x: number, y: number, w: number, h: number, top: RGB, bottom: RGB): void {
    for (let j = 0; j < h; j++) {
      const t = h <= 1 ? 0 : j / (h - 1);
      const colour: RGB = [
        Math.round(top[0] + (bottom[0] - top[0]) * t),
        Math.round(top[1] + (bottom[1] - top[1]) * t),
        Math.round(top[2] + (bottom[2] - top[2]) * t),
      ];
      this.rect(x, y + j, w, 1, colour);
    }
  }

  /**
   * The 1990s bevel: light on the top and left, dark on the bottom and right,
   * reversed when sunken. Two lines of code, and the entire visual language of
   * Windows 95 interfaces.
   */
  bevel(
    x: number, y: number, w: number, h: number,
    light: RGB, dark: RGB, sunken = false,
  ): void {
    const tl = sunken ? dark : light;
    const br = sunken ? light : dark;
    this.rect(x, y, w, 1, tl);
    this.rect(x, y, 1, h, tl);
    this.rect(x, y + h - 1, w, 1, br);
    this.rect(x + w - 1, y, 1, h, br);
  }

  /** A raised panel: fill, gradient, bevel. */
  panel(
    x: number, y: number, w: number, h: number,
    top: RGB, bottom: RGB, light: RGB, dark: RGB, sunken = false,
  ): void {
    this.gradientV(x, y, w, h, top, bottom);
    this.bevel(x, y, w, h, light, dark, sunken);
  }

  /** Draw text in the 5x6 font. Returns the width consumed. */
  text(x: number, y: number, value: string, colour: RGB, spacing = 1): number {
    let at = x;
    for (const ch of value) {
      const glyph = glyphFor(ch);
      for (let row = 0; row < GLYPH_HEIGHT; row++) {
        const line = glyph[row] ?? '.....';
        for (let col = 0; col < GLYPH_WIDTH; col++) {
          if (line[col] === '#') this.pixel(at + col, y + row, colour);
        }
      }
      at += GLYPH_WIDTH + spacing;
    }
    return at - x;
  }

  /** Width that `text` would consume, without drawing. */
  static textWidth(value: string, spacing = 1): number {
    if (value.length === 0) return 0;
    return value.length * (GLYPH_WIDTH + spacing) - spacing;
  }

  /** Copy another bitmap in. Fully transparent source pixels are skipped. */
  blit(src: Bitmap, x: number, y: number): void {
    for (let j = 0; j < src.height; j++) {
      for (let i = 0; i < src.width; i++) {
        const s = (j * src.width + i) * 4;
        if (src.data[s + 3]! === 0) continue;
        this.pixel(x + i, y + j, [src.data[s]!, src.data[s + 1]!, src.data[s + 2]!]);
      }
    }
  }

  /** A dithered 50% screen, used for disabled states and subtle shading. */
  stipple(x: number, y: number, w: number, h: number, colour: RGB): void {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if ((i + j) % 2 === 0) this.pixel(x + i, y + j, colour);
      }
    }
  }

  /** Horizontal line. */
  hline(x: number, y: number, w: number, colour: RGB): void {
    this.rect(x, y, w, 1, colour);
  }

  /** Vertical line. */
  vline(x: number, y: number, h: number, colour: RGB): void {
    this.rect(x, y, 1, h, colour);
  }
}
