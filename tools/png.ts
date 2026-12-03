/**
 * A minimal PNG writer, for the headless screenshot tool.
 *
 * Node only: it uses `zlib` for the IDAT stream. Writing this rather than
 * taking a dependency keeps the project's own build free of image libraries,
 * and a PNG is four chunks and a CRC.
 */

import { deflateSync } from 'node:zlib';
import { crc32 } from '../src/core/zip.js';
import type { Bitmap } from '../src/core/bitmap.js';

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  // The CRC covers the type and the data, but not the length.
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

export function encodePng(bitmap: Bitmap): Uint8Array {
  const { width, height, data } = bitmap;

  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width, false);
  header.setUint32(4, height, false);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // colour type: RGBA
  ihdr[10] = 0;  // deflate
  ihdr[11] = 0;  // no filter
  ihdr[12] = 0;  // no interlace

  // Each scanline is prefixed with its filter type, which is why this is not
  // just the pixel array.
  const raw = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }

  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const idat = new Uint8Array(deflateSync(raw, { level: 9 }));
  const parts = [
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', new Uint8Array(0)),
  ];

  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** Scale up by an integer factor with nearest-neighbour, for legible shots. */
export function scaleBitmap(bitmap: Bitmap, factor: number): Bitmap {
  const w = bitmap.width * factor;
  const h = bitmap.height * factor;
  const out: Bitmap = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  for (let y = 0; y < h; y++) {
    const sy = Math.floor(y / factor);
    for (let x = 0; x < w; x++) {
      const sx = Math.floor(x / factor);
      const s = (sy * bitmap.width + sx) * 4;
      const d = (y * w + x) * 4;
      out.data[d] = bitmap.data[s]!;
      out.data[d + 1] = bitmap.data[s + 1]!;
      out.data[d + 2] = bitmap.data[s + 2]!;
      out.data[d + 3] = bitmap.data[s + 3]!;
    }
  }
  return out;
}
