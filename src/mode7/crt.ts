/**
 * The glass.
 * ----------------------------------------------------------------------------
 * Teletext never looked like sharp pixels. It arrived in the vertical blanking
 * interval of an analogue PAL broadcast and was painted by an electron gun
 * onto curved phosphor behind thick glass in a dark living room. The signal
 * path is as much a part of the medium as the character set, so we model it:
 *
 *   - 4:3 geometry with a slight barrel, drawn as horizontal strips
 *   - phosphor persistence (the previous field decays rather than clearing)
 *   - bloom, which is why bright teletext white glows into its neighbours
 *   - PAL chroma bleed, a one-sample horizontal smear of colour
 *   - scanlines and interlace shimmer
 *   - vignette and a faint reflection on the glass
 *
 * All of it is a function of a single `degradation` dial, so the haunted
 * carousel on page 666 can let the picture rot in real time.
 */

import { RASTER_H, RASTER_W } from './render.js';

export interface CrtOptions {
  /** 0 = pristine studio feed, 1 = a signal that should have died in 2012. */
  degradation: number;
  /** Scanline darkness, 0..1. */
  scanlines: number;
  /** Phosphor glow strength, 0..1. */
  bloom: number;
  /** Barrel distortion amount, 0..1 (0.06 is about right for a 14" set). */
  curvature: number;
  /** Phosphor persistence, 0..1. Higher smears motion. */
  persistence: number;
  now: number;
}

export const DEFAULT_CRT: CrtOptions = {
  degradation: 0,
  scanlines: 0.34,
  bloom: 0.5,
  curvature: 0.055,
  persistence: 0.35,
  now: 0,
};

/** Strip height in source pixels for the barrel approximation. */
const STRIP = 4;

export class CrtDisplay {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  /** Where the Mode 7 rasteriser draws, at 480x500. */
  readonly raster: HTMLCanvasElement;
  readonly rasterCtx: CanvasRenderingContext2D;
  /** Persistence buffer, holding the decaying previous field. */
  private readonly phosphor: HTMLCanvasElement;
  private readonly phosphorCtx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;

    this.raster = makeCanvas(RASTER_W, RASTER_H);
    this.rasterCtx = must2d(this.raster);
    this.phosphor = makeCanvas(RASTER_W, RASTER_H);
    this.phosphorCtx = must2d(this.phosphor);
  }

  /** Size the output buffer to the element, respecting device pixel ratio. */
  resize(): void {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.canvas.width = w;
    this.canvas.height = h;
  }

  /**
   * Composite the current raster onto the screen.
   * Call once per animation frame, after renderPage has filled the raster.
   */
  present(o: CrtOptions): void {
    this.resize();
    const { ctx, w, h } = this;
    const deg = clamp01(o.degradation);

    // --- phosphor persistence ---------------------------------------------
    // Decay what was there, then lay the new field on top. A dying signal
    // holds longer, which is what makes ghost pages linger.
    const decay = 1 - (o.persistence * 0.55 + deg * 0.25);
    this.phosphorCtx.globalCompositeOperation = 'source-over';
    this.phosphorCtx.fillStyle = `rgba(0,0,0,${decay.toFixed(3)})`;
    this.phosphorCtx.fillRect(0, 0, RASTER_W, RASTER_H);
    this.phosphorCtx.globalCompositeOperation = 'lighter';
    this.phosphorCtx.drawImage(this.raster, 0, 0);
    this.phosphorCtx.globalCompositeOperation = 'source-over';

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, w, h);

    // --- 4:3 picture area, letterboxed into whatever the page gives us ----
    const targetAspect = 4 / 3;
    let pw = w, ph = Math.round(w / targetAspect);
    if (ph > h) { ph = h; pw = Math.round(h * targetAspect); }
    const ox = Math.round((w - pw) / 2);
    const oy = Math.round((h - ph) / 2);

    // Vertical roll on a badly degraded signal.
    const roll = deg > 0.6 ? Math.round(Math.sin(o.now / 900) * deg * 10) : 0;

    // --- barrel distortion, by strips -------------------------------------
    const curve = o.curvature;
    for (let sy = 0; sy < RASTER_H; sy += STRIP) {
      const sh = Math.min(STRIP, RASTER_H - sy);
      // Normalised -1..1 position of this strip's centre.
      const v = ((sy + sh / 2) / RASTER_H) * 2 - 1;
      // Horizontal widening towards the middle of the tube.
      const k = 1 + curve * (1 - v * v) * 0.5;
      const dw = pw * k;
      const dx = ox - (dw - pw) / 2;
      // Vertical pincushion: strips near the edge are pulled inwards.
      const vy = v * (1 - curve * 0.35 * (1 - v * v));
      const dy = oy + ((vy + 1) / 2) * ph + roll;
      const dh = (sh / RASTER_H) * ph * (1 + curve * 0.12 * (1 - v * v));
      ctx.drawImage(this.phosphor, 0, sy, RASTER_W, sh, dx, dy, dw, dh + 0.6);
    }

    // --- PAL chroma bleed --------------------------------------------------
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16 + deg * 0.1;
    ctx.drawImage(this.canvas, ox, oy, pw, ph, ox + 2, oy, pw, ph);
    ctx.globalAlpha = 0.1;
    ctx.drawImage(this.canvas, ox, oy, pw, ph, ox - 2, oy, pw, ph);

    // --- bloom -------------------------------------------------------------
    if (o.bloom > 0) {
      ctx.globalAlpha = o.bloom * 0.42;
      ctx.filter = `blur(${(ph / 90).toFixed(2)}px)`;
      ctx.drawImage(this.canvas, ox, oy, pw, ph, ox, oy, pw, ph);
      ctx.filter = 'none';
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // --- scanlines and interlace ------------------------------------------
    const lineH = ph / (RASTER_H / 2);
    if (o.scanlines > 0 && lineH >= 1.6) {
      ctx.fillStyle = `rgba(0,0,0,${(o.scanlines * 0.55).toFixed(3)})`;
      const phase = Math.floor(o.now / 16) % 2;
      for (let y = phase; y < ph; y += 2) {
        ctx.fillRect(ox, oy + y, pw, 1);
      }
    }

    // --- noise -------------------------------------------------------------
    if (deg > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      const count = Math.round(deg * 260);
      ctx.fillStyle = `rgba(190,205,255,${(0.05 + deg * 0.1).toFixed(3)})`;
      for (let i = 0; i < count; i++) {
        const nx = ox + Math.random() * pw;
        const ny = oy + Math.random() * ph;
        ctx.fillRect(nx, ny, Math.random() * 26 * deg + 1, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // --- glass -------------------------------------------------------------
    const vig = ctx.createRadialGradient(
      ox + pw / 2, oy + ph / 2, Math.min(pw, ph) * 0.28,
      ox + pw / 2, oy + ph / 2, Math.max(pw, ph) * 0.72,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(ox, oy, pw, ph);

    const sheen = ctx.createLinearGradient(ox, oy, ox + pw * 0.6, oy + ph);
    sheen.addColorStop(0, 'rgba(255,255,255,0.045)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0.012)');
    sheen.addColorStop(0.36, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(ox, oy, pw, ph);
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function must2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return ctx;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}
