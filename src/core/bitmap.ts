/**
 * BMP: decode and encode, no dependencies.
 * ----------------------------------------------------------------------------
 * Classic skins are ZIP archives of Windows bitmaps. To open one you must read
 * the format the way Windows 95 wrote it, which means handling the parts modern
 * image libraries have quietly forgotten:
 *
 *   - rows are stored BOTTOM-UP unless the height is negative;
 *   - each row is padded to a 4-byte boundary;
 *   - the palette is BGRA, not RGBA, and the fourth byte is usually garbage;
 *   - 1-, 4- and 8-bit paletted bitmaps are common in skins from 1998, because
 *     a 24-bit skin was a big download on a modem.
 *
 * Getting any of those wrong produces an image that is recognisably the right
 * picture, upside down or with the colours rotated -- which is the failure mode
 * this project cares about, because it looks like a bug in the player rather
 * than a bug in the decoder.
 *
 * We also ENCODE, because the built-in skin is generated from source rather
 * than shipped as an asset (see `src/skin/builtin.ts`). The skin this program
 * draws for itself is a real, valid, loadable skin file.
 */

export interface Bitmap {
  width: number;
  height: number;
  /**
   * RGBA, top-down, 4 bytes per pixel.
   *
   * Explicitly ArrayBuffer-backed so it can be handed straight to `ImageData`
   * with no copy; the shared-buffer variant is rejected there.
   */
  data: Uint8ClampedArray<ArrayBuffer>;
}

export class BitmapError extends Error {}

const u16 = (b: Uint8Array, o: number): number => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number): number =>
  (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;
const i32 = (b: Uint8Array, o: number): number =>
  b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24);

export function createBitmap(width: number, height: number): Bitmap {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/**
 * Decode a BMP. Supports 1/4/8/24/32 bits per pixel, uncompressed, plus
 * BI_BITFIELDS at 32bpp (which some skin editors emit).
 */
export function decodeBmp(bytes: Uint8Array): Bitmap {
  if (bytes.length < 54) throw new BitmapError('too short to be a BMP');
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) throw new BitmapError('missing BM signature');

  const dataOffset = u32(bytes, 10);
  const headerSize = u32(bytes, 14);
  if (headerSize < 12) throw new BitmapError(`unsupported DIB header size ${headerSize}`);

  // BITMAPCOREHEADER (12 bytes) uses 16-bit dimensions. Rare but legal.
  const core = headerSize === 12;
  const width = core ? u16(bytes, 18) : i32(bytes, 18);
  const rawHeight = core ? u16(bytes, 20) : i32(bytes, 22);
  const bpp = core ? u16(bytes, 24) : u16(bytes, 28);
  const compression = core ? 0 : u32(bytes, 30);

  if (width <= 0 || rawHeight === 0) throw new BitmapError(`bad dimensions ${width}x${rawHeight}`);
  // A negative height means the rows are stored top-down.
  const topDown = rawHeight < 0;
  const height = Math.abs(rawHeight);

  if (compression !== 0 && compression !== 3) {
    throw new BitmapError(`unsupported BMP compression ${compression}`);
  }
  if (![1, 4, 8, 24, 32].includes(bpp)) {
    throw new BitmapError(`unsupported bit depth ${bpp}`);
  }

  // Palette, for the paletted depths. Entries are BGR(A).
  const palette: number[][] = [];
  if (bpp <= 8) {
    const entrySize = core ? 3 : 4;
    const declared = core ? 0 : u32(bytes, 46);
    const count = declared > 0 ? declared : 1 << bpp;
    const base = 14 + headerSize;
    for (let i = 0; i < count; i++) {
      const o = base + i * entrySize;
      if (o + 2 >= bytes.length) break;
      palette.push([bytes[o + 2]!, bytes[o + 1]!, bytes[o]!]);
    }
    if (palette.length === 0) throw new BitmapError('paletted BMP with no palette');
  }

  const out = createBitmap(width, height);
  // Rows are padded to a multiple of four bytes.
  const stride = Math.floor((bpp * width + 31) / 32) * 4;

  for (let y = 0; y < height; y++) {
    const srcRow = topDown ? y : height - 1 - y;
    const rowStart = dataOffset + srcRow * stride;
    if (rowStart + stride > bytes.length + stride) break;

    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0, a = 255;

      if (bpp === 24 || bpp === 32) {
        const o = rowStart + x * (bpp >> 3);
        if (o + 2 >= bytes.length) continue;
        b = bytes[o]!; g = bytes[o + 1]!; r = bytes[o + 2]!;
        // A 32bpp skin bitmap usually has a zeroed fourth byte rather than a
        // real alpha channel. Treating it as alpha makes the whole skin
        // invisible, which is a spectacular and very common bug.
        if (bpp === 32) {
          const v = bytes[o + 3]!;
          a = v === 0 ? 255 : v;
        }
      } else {
        const bitPos = x * bpp;
        const o = rowStart + (bitPos >> 3);
        if (o >= bytes.length) continue;
        const byte = bytes[o]!;
        const shift = 8 - bpp - (bitPos & 7);
        const index = (byte >> shift) & ((1 << bpp) - 1);
        const entry = palette[index] ?? palette[0]!;
        r = entry[0]!; g = entry[1]!; b = entry[2]!;
      }

      const d = (y * width + x) * 4;
      out.data[d] = r; out.data[d + 1] = g; out.data[d + 2] = b; out.data[d + 3] = a;
    }
  }
  return out;
}

/**
 * Encode a 24-bit uncompressed BMP, bottom-up -- i.e. exactly what a skin
 * archive from 1999 contains. Alpha is discarded against `background`, because
 * BMP has no alpha and a skin is opaque.
 */
export function encodeBmp(bmp: Bitmap, background: [number, number, number] = [0, 0, 0]): Uint8Array {
  const { width, height, data } = bmp;
  const stride = Math.floor((24 * width + 31) / 32) * 4;
  const pixelBytes = stride * height;
  const size = 54 + pixelBytes;
  const out = new Uint8Array(size);

  const setU32 = (o: number, v: number): void => {
    out[o] = v & 0xff; out[o + 1] = (v >>> 8) & 0xff;
    out[o + 2] = (v >>> 16) & 0xff; out[o + 3] = (v >>> 24) & 0xff;
  };
  const setU16 = (o: number, v: number): void => {
    out[o] = v & 0xff; out[o + 1] = (v >>> 8) & 0xff;
  };

  out[0] = 0x42; out[1] = 0x4d;         // 'BM'
  setU32(2, size);
  setU32(10, 54);                        // pixel data offset
  setU32(14, 40);                        // BITMAPINFOHEADER
  setU32(18, width);
  setU32(22, height);                    // positive: bottom-up
  setU16(26, 1);                         // planes
  setU16(28, 24);                        // bpp
  setU32(34, pixelBytes);
  setU32(38, 2835); setU32(42, 2835);    // 72 DPI

  for (let y = 0; y < height; y++) {
    const dstRow = 54 + (height - 1 - y) * stride;
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      const a = data[s + 3]! / 255;
      const blend = (c: number, bg: number): number => Math.round(c * a + bg * (1 - a));
      const o = dstRow + x * 3;
      out[o] = blend(data[s + 2]!, background[2]);
      out[o + 1] = blend(data[s + 1]!, background[1]);
      out[o + 2] = blend(data[s]!, background[0]);
    }
  }
  return out;
}

/** Copy a rectangle out of a bitmap. Used to cut sprites from a sheet. */
export function crop(src: Bitmap, x: number, y: number, w: number, h: number): Bitmap {
  const out = createBitmap(w, h);
  for (let row = 0; row < h; row++) {
    const sy = y + row;
    if (sy < 0 || sy >= src.height) continue;
    for (let col = 0; col < w; col++) {
      const sx = x + col;
      if (sx < 0 || sx >= src.width) continue;
      const s = (sy * src.width + sx) * 4;
      const d = (row * w + col) * 4;
      out.data[d] = src.data[s]!;
      out.data[d + 1] = src.data[s + 1]!;
      out.data[d + 2] = src.data[s + 2]!;
      out.data[d + 3] = src.data[s + 3]!;
    }
  }
  return out;
}
