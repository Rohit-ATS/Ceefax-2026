/**
 * The browser blitter.
 * ----------------------------------------------------------------------------
 * Each skin sheet is uploaded once to its own offscreen canvas, and drawing a
 * sprite is then a single `drawImage` of a sub-rectangle. That is the whole
 * trick, and it is why the interface can repaint at 60fps while the visualiser
 * is also running: no per-frame pixel work happens on the CPU.
 *
 * `imageSmoothingEnabled` is off everywhere. A skin is pixel art at a fixed
 * size; interpolating it when the window is scaled turns a crisp 1998
 * interface into a blurry photograph of one, which is the single most common
 * way these tributes get the look wrong.
 */

import type { Bitmap } from '../core/bitmap.js';
import type { RGB } from '../core/paint.js';
import type { Blitter } from '../skin/skin.js';

export class CanvasBlitter implements Blitter {
  private readonly cache = new WeakMap<Bitmap, HTMLCanvasElement>();

  constructor(private ctx: CanvasRenderingContext2D) {
    ctx.imageSmoothingEnabled = false;
  }

  /** Point the blitter at a different context without rebuilding the cache. */
  retarget(ctx: CanvasRenderingContext2D): void {
    this.ctx = ctx;
    ctx.imageSmoothingEnabled = false;
  }

  private canvasFor(sheet: Bitmap): HTMLCanvasElement {
    const existing = this.cache.get(sheet);
    if (existing) return existing;
    const canvas = document.createElement('canvas');
    canvas.width = sheet.width;
    canvas.height = sheet.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // `Uint8ClampedArray` is exactly what ImageData wants, so this is a
      // straight handover with no conversion.
      const image = new ImageData(sheet.data, sheet.width, sheet.height);
      ctx.putImageData(image, 0, 0);
    }
    this.cache.set(sheet, canvas);
    return canvas;
  }

  blit(sheet: Bitmap, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
    if (w <= 0 || h <= 0) return;
    this.ctx.drawImage(this.canvasFor(sheet), sx, sy, w, h, dx, dy, w, h);
  }

  fill(x: number, y: number, w: number, h: number, colour: RGB): void {
    this.ctx.fillStyle = `rgb(${colour[0]},${colour[1]},${colour[2]})`;
    this.ctx.fillRect(x, y, w, h);
  }
}
