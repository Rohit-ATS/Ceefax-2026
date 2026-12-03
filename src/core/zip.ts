/**
 * A ZIP reader, because a .wsz skin is a ZIP file with a different extension.
 * ----------------------------------------------------------------------------
 * We read the central directory rather than scanning for local file headers,
 * which is the only correct way: the local headers of a streamed archive may
 * carry zero sizes, with the real values in a data descriptor afterwards.
 * Plenty of skins were produced by tools that did exactly that.
 *
 * Inflate is delegated. In a browser we use `DecompressionStream('deflate-raw')`,
 * which has been available for years and means this project ships no
 * decompression library at all. Node gets `zlib` injected by the tools.
 *
 * The one hard-won lesson encoded here: **skin archives are a casing
 * disaster.** The same skin may contain `MAIN.BMP`, `cbuttons.bmp` and
 * `Titlebar.BMP`, because they were assembled by hand on a case-insensitive
 * filesystem over several years by different people. Any lookup that respects
 * case will fail on a large fraction of the real corpus, so every name is
 * folded to lower case and stripped of its directory, which is also how Winamp
 * itself behaved.
 */

export class ZipError extends Error {}

export type InflateRaw = (bytes: Uint8Array) => Promise<Uint8Array>;

const u16 = (b: Uint8Array, o: number): number => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number): number =>
  (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;

const EOCD = 0x06054b50;
const CEN = 0x02014b50;

/** Inflate using the platform's own implementation. */
export const browserInflate: InflateRaw = async (bytes) => {
  if (typeof DecompressionStream === 'undefined') {
    throw new ZipError('no deflate implementation available');
  }
  // Copy into a fresh buffer: a view onto a larger ArrayBuffer confuses some
  // Blob implementations.
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const stream = new Blob([copy.buffer as ArrayBuffer])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = value as Uint8Array;
    chunks.push(chunk);
    total += chunk.length;
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
};

/**
 * Read an archive into a flat map of lower-cased base filenames to bytes.
 * Directory entries and empty files are skipped.
 */
export async function readZip(
  bytes: Uint8Array,
  inflate: InflateRaw = browserInflate,
): Promise<Map<string, Uint8Array>> {
  const eocd = findEocd(bytes);
  const count = u16(bytes, eocd + 10);
  let at = u32(bytes, eocd + 16);

  const files = new Map<string, Uint8Array>();
  const decoder = new TextDecoder('utf-8');

  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length) break;
    if (u32(bytes, at) !== CEN) break;

    const method = u16(bytes, at + 10);
    const compressedSize = u32(bytes, at + 20);
    const nameLength = u16(bytes, at + 28);
    const extraLength = u16(bytes, at + 30);
    const commentLength = u16(bytes, at + 32);
    const localOffset = u32(bytes, at + 42);
    const rawName = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;

    // Normalise: both separators appear in the wild, and we want the base name.
    const name = rawName.replace(/\\/g, '/').split('/').pop()?.toLowerCase() ?? '';
    if (name.length === 0) continue;

    // Re-read the name length from the LOCAL header: it is permitted to differ
    // from the central directory's, and the payload starts after it.
    if (localOffset + 30 > bytes.length) continue;
    const localNameLength = u16(bytes, localOffset + 26);
    const localExtraLength = u16(bytes, localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const payload = bytes.subarray(start, start + compressedSize);
    if (payload.length === 0) continue;

    try {
      if (method === 0) {
        files.set(name, payload.slice());
      } else if (method === 8) {
        files.set(name, await inflate(payload));
      }
      // Any other method (bzip2, lzma, ...) is skipped rather than fatal: one
      // unreadable member must not cost the whole skin.
    } catch {
      /* same reasoning: skip the member, keep the skin */
    }
  }

  if (files.size === 0) throw new ZipError('archive contained no readable files');
  return files;
}

function findEocd(bytes: Uint8Array): number {
  // The EOCD is at the end, but a trailing comment may push it back by up to
  // 64 kB, so scan backwards.
  const min = Math.max(0, bytes.length - 0x10000 - 22);
  for (let o = bytes.length - 22; o >= min; o--) {
    if (u32(bytes, o) === EOCD) return o;
  }
  throw new ZipError('not a ZIP archive: no end-of-central-directory record');
}

export type DeflateRaw = (bytes: Uint8Array) => Uint8Array;

/**
 * Minimal ZIP writer, used to emit the built-in skin as a real `.wsz` file
 * that the original player could open.
 *
 * Stored by default, so the writer needs no compressor and the output is
 * trivially verifiable by hand. Pass `deflate` to use method 8 instead: 24-bit
 * bitmaps of flat chrome compress by roughly twenty to one, which is the
 * difference between an archive worth committing and one that is not.
 */
export function writeZip(
  entries: ReadonlyMap<string, Uint8Array>,
  deflate?: DeflateRaw,
): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const [name, data] of entries) {
    const nameBytes = encoder.encode(name);
    // The CRC and the uncompressed size always describe the ORIGINAL bytes,
    // never the compressed ones. Getting that backwards produces an archive
    // that writes cleanly and fails in every unzip tool.
    const crc = crc32(data);
    const stored = deflate ? deflate(data) : data;
    const method = deflate ? 8 : 0;

    const local = new Uint8Array(30 + nameBytes.length + stored.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);        // version needed
    lv.setUint16(8, method, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, stored.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(stored, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, CEN, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, stored.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length;
  }

  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, EOCD, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let at = 0;
  for (const l of locals) { out.set(l, at); at += l.length; }
  for (const c of centrals) { out.set(c, at); at += c.length; }
  out.set(eocd, at);
  return out;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Backwards-compatible alias: the store-only form. */
export function writeZipStored(entries: ReadonlyMap<string, Uint8Array>): Uint8Array {
  return writeZip(entries);
}
