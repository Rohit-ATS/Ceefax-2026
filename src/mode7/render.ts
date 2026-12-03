/**
 * Mode 7 rasteriser: resolved cells -> pixels.
 *
 * We draw at the native teletext raster of 480 x 500 (40 cols x 12px,
 * 25 rows x 20px, i.e. the SAA5050's 6x10 cell with rounding applied, so
 * every source pixel becomes a 2x2 block). Nothing here knows about CRTs or
 * scaling -- the display stage in crt.ts owns all of that.
 */

import { CELL_H, CELL_W, g0Glyph, roundGlyph } from './charset.js';
import { PALETTE, type Cell, type ResolvedPage, COLS, ROWS } from './level1.js';

/** Doubled cell size, after character rounding. */
export const PX_W = CELL_W * 2; // 12
export const PX_H = CELL_H * 2; // 20
export const RASTER_W = COLS * PX_W; // 480
export const RASTER_H = ROWS * PX_H; // 500

/** Vertical extent of each mosaic sixel band inside a 20px cell: 6 / 6 / 8. */
const MOSAIC_BANDS: ReadonlyArray<readonly [number, number]> = [
  [0, 6], [6, 6], [12, 8],
];

/** Rounded 10x18 bitmaps, cached per code point. */
const roundedCache = new Map<number, Uint8Array>();

function rounded(code: number): Uint8Array {
  let bmp = roundedCache.get(code);
  if (!bmp) {
    bmp = roundGlyph(g0Glyph(code));
    roundedCache.set(code, bmp);
  }
  return bmp;
}

export interface RenderOptions {
  /** Monotonic time in ms, used for the flash phase. */
  now: number;
  /** True once the viewer has pressed REVEAL on a page with concealed text. */
  reveal: boolean;
  /** 0 = perfect signal, 1 = the dead channel. Drives dropout and jitter. */
  degradation: number;
  /** Deterministic noise source so renders stay reproducible in tests. */
  rand?: () => number;
}

/** Teletext flash is roughly a one-third-on duty cycle a bit under 1 Hz. */
function flashOn(now: number): boolean {
  return (now % 1000) < 340;
}

export function renderPage(
  ctx: CanvasRenderingContext2D,
  page: ResolvedPage,
  opts: RenderOptions,
): void {
  const rand = opts.rand ?? Math.random;
  const flashVisible = flashOn(opts.now);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, RASTER_W, RASTER_H);

  for (let r = 0; r < ROWS; r++) {
    const row = page.grid[r];
    if (!row) continue;

    // Analog horizontal jitter: whole scanline rows slide as the signal rots.
    const jitter = opts.degradation > 0.25 && rand() < opts.degradation * 0.08
      ? Math.round((rand() - 0.5) * 12 * opts.degradation)
      : 0;

    for (let c = 0; c < COLS; c++) {
      const lower = page.lowerHalf[r]?.[c] === true;
      const cell = lower ? page.grid[r - 1]?.[c] : row[c];
      if (!cell) continue;

      const x = c * PX_W + jitter;
      const y = r * PX_H;

      // Background always paints, even for dropped cells -- a teletext
      // decoder that loses a packet shows the background, not black.
      ctx.fillStyle = PALETTE[cell.bg]!;
      ctx.fillRect(x, y, PX_W, PX_H);

      if (cell.conceal && !opts.reveal) continue;
      if (cell.flash && !flashVisible) continue;
      if (cell.bg === cell.fg && !cell.mosaic) continue;

      // Packet dropout: individual cells go missing on a dying signal.
      if (opts.degradation > 0 && rand() < opts.degradation * 0.012) continue;

      ctx.fillStyle = PALETTE[cell.fg]!;
      if (cell.mosaic) {
        drawMosaic(ctx, cell, x, y);
      } else {
        drawGlyph(ctx, cell, x, y, lower);
      }
    }
  }
}

function drawMosaic(
  ctx: CanvasRenderingContext2D, cell: Cell, x: number, y: number,
): void {
  const code = cell.code;
  const sixels = [
    (code & 0x01) !== 0, (code & 0x02) !== 0,
    (code & 0x04) !== 0, (code & 0x08) !== 0,
    (code & 0x10) !== 0, (code & 0x40) !== 0,
  ];
  const half = PX_W / 2;
  for (let band = 0; band < 3; band++) {
    const [by, bh] = MOSAIC_BANDS[band]!;
    for (let side = 0; side < 2; side++) {
      if (!sixels[band * 2 + side]) continue;
      let px = x + side * half;
      let py = y + by;
      let w = half;
      let h = bh;
      if (cell.separated) {
        // Separated mosaics inset by one source pixel left and top, which is
        // two pixels once rounding has doubled the raster.
        px += 2; w -= 2;
        py += 2; h -= 2;
      }
      ctx.fillRect(px, py, w, h);
    }
  }
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  cell: Cell,
  x: number,
  y: number,
  lowerHalf: boolean,
): void {
  const bmp = rounded(cell.code);
  const doubled = cell.doubleHeight || lowerHalf;

  for (let gy = 0; gy < 18; gy++) {
    // In double height each glyph row covers two raster rows; the lower cell
    // shows the second half of the stretched glyph.
    let ry = gy;
    let rh = 1;
    if (doubled) {
      ry = gy * 2 - (lowerHalf ? PX_H : 0);
      rh = 2;
      if (ry + rh <= 0 || ry >= PX_H) continue;
    }
    // Run-length the row so we issue one fillRect per horizontal run.
    let runStart = -1;
    for (let gx = 0; gx <= 10; gx++) {
      const on = gx < 10 && bmp[gy * 10 + gx] === 1;
      if (on && runStart < 0) runStart = gx;
      if (!on && runStart >= 0) {
        ctx.fillRect(x + runStart, y + ry, gx - runStart, rh);
        runStart = -1;
      }
    }
  }
}

/**
 * Parallel text extraction for the accessibility layer and for search.
 *
 * Teletext is the most screen-reader-friendly medium ever broadcast -- it is
 * literally a text grid -- but only if you expose the text rather than just
 * the pixels. Control codes become spaces and mosaics are dropped, which
 * yields the page as a human would read it aloud.
 */
export function pageToText(page: ResolvedPage): string[] {
  return page.grid.map((row) =>
    row.map((cell) => {
      if (cell.isControl || cell.mosaic) return ' ';
      return String.fromCharCode(cell.code);
    }).join('').replace(/\s+$/, ''),
  );
}
