/**
 * Headless page preview.
 *
 * The Mode 7 rasteriser only ever calls `fillStyle` and `fillRect`, which
 * means it does not actually need a browser: a thirty-line stub context is
 * enough to render a page to a buffer, and a small PNG writer turns that into
 * a file you can look at.
 *
 * This exists so pages can be proofed without a browser, so the README
 * screenshots are generated from the real renderer rather than screen-grabbed,
 * and so a CI job can diff the engineering test page and fail if a glyph
 * changes shape.
 *
 *   npm run preview
 */

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolvePage, type Page } from '../src/mode7/level1.js';
import { RASTER_H, RASTER_W, renderPage, pageToText } from '../src/mode7/render.js';
import { setStrict, takeOverflows, compiledWidth } from '../src/pages/common.js';
import { aboutPages, hauntedPages, indexPage, testPage } from '../src/pages/static.js';
import { BUNDLED } from '../src/broadcast/client.js';
import {
  cryptoPage, headlinesPage, marketsPage, oraclePage,
  spacePage, techPages, weatherPage, worldPage, type ServiceData,
} from '../src/pages/live.js';

// --- a canvas that is just a byte buffer -----------------------------------

class BufferContext {
  readonly rgb: Uint8Array;
  private colour: [number, number, number] = [0, 0, 0];

  constructor(readonly width: number, readonly height: number) {
    this.rgb = new Uint8Array(width * height * 3);
  }

  set fillStyle(value: string) {
    const hex = value.replace('#', '');
    this.colour = [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16),
    ];
  }

  get fillStyle(): string {
    const [r, g, b] = this.colour;
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w));
    const y1 = Math.min(this.height, Math.round(y + h));
    const [r, g, b] = this.colour;
    for (let py = y0; py < y1; py++) {
      let i = (py * this.width + x0) * 3;
      for (let px = x0; px < x1; px++) {
        this.rgb[i++] = r;
        this.rgb[i++] = g;
        this.rgb[i++] = b;
      }
    }
  }
}

// --- the smallest PNG writer that is still a real PNG ----------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(body.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  const forCrc = out.subarray(4, 8 + body.length);
  view.setUint32(8 + body.length, crc32(forCrc));
  return out;
}

function encodePng(rgb: Uint8Array, width: number, height: number, scale = 1): Uint8Array {
  const w = width * scale;
  const h = height * scale;
  // One filter byte (0 = none) per scanline, then RGB triples.
  const raw = new Uint8Array(h * (w * 3 + 1));
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0;
    const sy = Math.floor(y / scale);
    for (let x = 0; x < w; x++) {
      const si = (sy * width + Math.floor(x / scale)) * 3;
      raw[o++] = rgb[si]!;
      raw[o++] = rgb[si + 1]!;
      raw[o++] = rgb[si + 2]!;
    }
  }

  const ihdr = new Uint8Array(13);
  const hv = new DataView(ihdr.buffer);
  hv.setUint32(0, w);
  hv.setUint32(4, h);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // truecolour
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // no interlace

  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', new Uint8Array(deflateSync(raw, { level: 9 }))),
    chunk('IEND', new Uint8Array(0)),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

// --- render ----------------------------------------------------------------

/**
 * Sample data for proofing the live pages. Clearly fictional values on
 * clearly real page furniture: the point is to check typesetting and the
 * mosaic charts, not to pretend this is a feed.
 */
const SAMPLE: ServiceData = {
  ...BUNDLED,
  generated: new Date().toISOString(),
  markets: [
    { name: 'FTSE 100', value: 8241.33, changePct: 0.62 },
    { name: 'S&P 500', value: 5918.04, changePct: -1.21 },
    { name: 'NIKKEI', value: 39122.5, changePct: 0.18 },
    { name: 'GBP/USD', value: 1.2684, changePct: -0.34 },
    { name: 'GOLD', value: 2654.9, changePct: 1.95 },
  ],
  crypto: [
    { name: 'BITCOIN', value: 94230, changePct: 2.41 },
    { name: 'ETHEREUM', value: 3281.4, changePct: -0.88 },
    { name: 'SOLANA', value: 214.7, changePct: 4.12 },
  ],
  weather: [
    { place: 'LONDON', tempC: 7, code: 61, windKph: 18 },
    { place: 'EDINBURGH', tempC: 4, code: 71, windKph: 32 },
    { place: 'CARDIFF', tempC: 9, code: 3, windKph: 21 },
    { place: 'BELFAST', tempC: 6, code: 80, windKph: 26 },
    { place: 'NEW YORK', tempC: -2, code: 71, windKph: 14 },
    { place: 'TOKYO', tempC: 12, code: 0, windKph: 9 },
    { place: 'NAIROBI', tempC: 24, code: 95, windKph: 11 },
    { place: 'SYDNEY', tempC: 26, code: 1, windKph: 23 },
  ],
  quakes: [
    { mag: 6.4, place: 'off the coast of Honshu', lat: 38.2, lon: 142.1, age: 42 },
    { mag: 5.1, place: 'Vanuatu', lat: -17.6, lon: 168.3, age: 190 },
    { mag: 4.8, place: 'southern Peru', lat: -16.4, lon: -72.1, age: 310 },
    { mag: 4.2, place: 'Iceland region', lat: 63.9, lon: -22.1, age: 500 },
    { mag: 3.9, place: 'central California', lat: 36.6, lon: -121.2, age: 620 },
    { mag: 3.4, place: 'Crete, Greece', lat: 35.2, lon: 25.1, age: 880 },
  ],
  iss: { lat: 24.6, lon: -58.3, crew: 7 },
};

let failures = 0;

function render(page: Page, name: string, degradation = 0): void {
  const ctx = new BufferContext(RASTER_W, RASTER_H);
  const resolved = resolvePage(page);
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed >>> 8) / 0x7fffff;
  };
  renderPage(ctx as unknown as CanvasRenderingContext2D, resolved, {
    now: 0, reveal: true, degradation, rand,
  });
  mkdirSync('docs/preview', { recursive: true });
  writeFileSync(`docs/preview/${name}.png`, encodePng(ctx.rgb, RASTER_W, RASTER_H, 2));
  writeFileSync(`docs/preview/${name}.txt`, `${pageToText(resolved).join('\n')}\n`);
  process.stdout.write(`  docs/preview/${name}.png\n`);
}

// Over-long rows are recorded here rather than silently clipped.
setStrict(true);

const now = new Date();

/** Build a page, report any row that went over budget, then render it. */
function safe(name: string, build: () => Page, degradation = 0): void {
  takeOverflows();
  try {
    const page = build();
    for (const o of takeOverflows()) {
      failures++;
      process.stdout.write(
        `  OVER ${name} row ${o.rowIndex}: ${compiledWidth(o.markup)} cols\n`
        + `       ${o.markup}\n`,
      );
    }
    render(page, name, degradation);
  } catch (err) {
    failures++;
    process.stdout.write(`  FAIL ${name}: ${(err as Error).message}\n`);
  }
}

process.stdout.write('rendering pages\n');
safe('100-index', () => indexPage(now, { pages: 24, agents: 4 }));
safe('101-news', () => headlinesPage(SAMPLE, now));
safe('102-tech', () => techPages(SAMPLE, now)[0]!);
safe('201-markets', () => marketsPage(SAMPLE, now));
safe('202-crypto', () => cryptoPage(SAMPLE, now));
safe('301-weather', () => weatherPage(SAMPLE, now));
safe('302-world', () => worldPage(SAMPLE, now));
safe('401-oracle', () => oraclePage(now, {}));
safe('501-space', () => spacePage(SAMPLE, now));
safe('700-about', () => aboutPages(now)[0]!);
safe('701-why', () => aboutPages(now)[1]!);
safe('702-kiro', () => aboutPages(now)[2]!);
safe('666-dead', () => hauntedPages(now)[0]!, 0.55);
safe('666-ghost', () => hauntedPages(now)[1]!, 0.5);
safe('666-goodbye', () => hauntedPages(now)[2]!, 0.3);
safe('900-test', () => testPage(now));
process.stdout.write('done\n');
