/**
 * Broadcast transport: .tti page files and T42 teletext packets.
 * ----------------------------------------------------------------------------
 * This is the part that makes the resurrection literal rather than decorative.
 *
 * A teletext page was never a document fetched on request. It was 25 rows
 * chopped into 42-byte packets, Hamming-protected, and squirted into lines
 * 7-22 of the vertical blanking interval of a PAL field, 50 fields a second,
 * round and round forever. Your decoder sat there waiting for the page you had
 * asked for to come past again.
 *
 * We encode to that exact wire format. The .t42 files this module exports are
 * byte-compatible with the inserters people still use to push teletext into
 * real analogue signals, and the .tti files are the MRG Systems format that
 * the surviving teletext tooling reads and writes. So a page composed by a
 * language model in 2026 can be broadcast by 1980s hardware without a shim.
 */

import { COLS, blankPage, type Page } from './level1.js';

// ---------------------------------------------------------------------------
// Hamming 8/4 and odd parity
// ---------------------------------------------------------------------------

/** ETS 300 706 Hamming 8/4 encode table: 4 data bits -> 8 protected bits. */
export const HAMMING_84: readonly number[] = [
  0x15, 0x02, 0x49, 0x5e, 0x64, 0x73, 0x38, 0x2f,
  0xd0, 0xc7, 0x8c, 0x9b, 0xa1, 0xb6, 0xfd, 0xea,
];

export function ham84(nibble: number): number {
  return HAMMING_84[nibble & 0x0f]!;
}

/** Decode a Hamming 8/4 byte. Returns -1 if it is uncorrectably corrupt. */
export function unham84(byte: number): number {
  const exact = HAMMING_84.indexOf(byte & 0xff);
  if (exact >= 0) return exact;
  // Single-bit errors are correctable: find the codeword at distance 1.
  for (let i = 0; i < 16; i++) {
    const diff = (HAMMING_84[i]! ^ byte) & 0xff;
    if (diff !== 0 && (diff & (diff - 1)) === 0) return i;
  }
  return -1;
}

/** Odd parity, as used for every text byte on air. */
export function oddParity(byte: number): number {
  let v = byte & 0x7f;
  let bits = 0;
  for (let i = 0; i < 7; i++) bits += (v >> i) & 1;
  if (bits % 2 === 0) v |= 0x80;
  return v;
}

export function stripParity(byte: number): number {
  return byte & 0x7f;
}

// ---------------------------------------------------------------------------
// T42 packets
// ---------------------------------------------------------------------------

export const PACKET_LEN = 42;

/**
 * Magazine and Row Address Group: the two Hamming-protected bytes that open
 * every packet. Magazine 8 travels as 0, which is why page 800 is "magazine
 * eight, page zero zero".
 */
export function mrag(magazine: number, packet: number): [number, number] {
  const mag = magazine === 8 ? 0 : magazine & 0x07;
  const a = (mag & 0x07) | ((packet & 0x01) << 3);
  const b = (packet >> 1) & 0x0f;
  return [ham84(a), ham84(b)];
}

/**
 * Packet 0, the page header: page identity, control bits, then 32 columns of
 * header text (the clock and channel name you saw at the top of every page).
 */
export function encodeHeader(page: Page): Uint8Array {
  const out = new Uint8Array(PACKET_LEN);
  const magazine = (page.number >> 8) & 0x0f;
  const pageNo = page.number & 0xff;
  const [m0, m1] = mrag(magazine, 0);
  out[0] = m0; out[1] = m1;

  const units = pageNo & 0x0f;
  const tens = (pageNo >> 4) & 0x0f;
  const s = page.subpage & 0x3f7f;

  const c4 = 0; // erase page
  const c5 = page.flags.newsflash ? 1 : 0;
  const c6 = page.flags.subtitle ? 1 : 0;
  const c7 = page.flags.suppressHeader ? 1 : 0;
  const c8 = 0; // update indicator
  const c9 = 0; // interrupted sequence
  const c10 = page.flags.inhibitDisplay ? 1 : 0;
  const c11 = page.flags.magazineSerial ? 1 : 0;

  out[2] = ham84(units);
  out[3] = ham84(tens);
  out[4] = ham84(s & 0x0f);
  out[5] = ham84(((s >> 4) & 0x07) | (c4 << 3));
  out[6] = ham84((s >> 8) & 0x0f);
  out[7] = ham84(((s >> 12) & 0x03) | (c5 << 2) | (c6 << 3));
  out[8] = ham84(c7 | (c8 << 1) | (c9 << 2) | (c10 << 3));
  out[9] = ham84(c11); // C12..C14 language bits left at zero (English)

  // Header text occupies columns 8..39 of row 0.
  const header = page.rows[0] ?? new Uint8Array(COLS).fill(0x20);
  for (let i = 0; i < 32; i++) {
    out[10 + i] = oddParity(header[8 + i] ?? 0x20);
  }
  return out;
}

/** Packets 1..24: 40 text bytes with odd parity. */
export function encodeRow(magazine: number, rowNo: number, bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(PACKET_LEN);
  const [m0, m1] = mrag(magazine, rowNo);
  out[0] = m0; out[1] = m1;
  for (let i = 0; i < COLS; i++) out[2 + i] = oddParity(bytes[i] ?? 0x20);
  return out;
}

/**
 * Serialise a page to a T42 packet stream, skipping rows that are entirely
 * blank -- real services never wasted VBI bandwidth on empty rows, and the
 * decoder leaves them as they were.
 */
export function encodePageT42(page: Page): Uint8Array {
  const magazine = (page.number >> 8) & 0x0f;
  const packets: Uint8Array[] = [encodeHeader(page)];
  for (let r = 1; r < page.rows.length; r++) {
    const bytes = page.rows[r]!;
    if (bytes.every((b) => b === 0x20)) continue;
    packets.push(encodeRow(magazine, r, bytes));
  }
  const out = new Uint8Array(packets.length * PACKET_LEN);
  packets.forEach((p, i) => out.set(p, i * PACKET_LEN));
  return out;
}

/** Decode a T42 stream back into pages. Inverse of encodePageT42. */
export function decodeT42(stream: Uint8Array): Page[] {
  const pages: Page[] = [];
  let current: Page | null = null;

  for (let off = 0; off + PACKET_LEN <= stream.length; off += PACKET_LEN) {
    const a = unham84(stream[off]!);
    const b = unham84(stream[off + 1]!);
    if (a < 0 || b < 0) continue; // unrecoverable packet address
    let magazine = a & 0x07;
    if (magazine === 0) magazine = 8;
    const packet = ((a >> 3) & 0x01) | (b << 1);

    if (packet === 0) {
      const units = unham84(stream[off + 2]!);
      const tens = unham84(stream[off + 3]!);
      if (units < 0 || tens < 0) continue;
      const number = (magazine << 8) | (tens << 4) | units;
      current = blankPage(number);
      const ctrl1 = unham84(stream[off + 7]!);
      if (ctrl1 >= 0) {
        current.flags.newsflash = ((ctrl1 >> 2) & 1) === 1;
        current.flags.subtitle = ((ctrl1 >> 3) & 1) === 1;
      }
      for (let i = 0; i < 32; i++) {
        current.rows[0]![8 + i] = stripParity(stream[off + 10 + i]!);
      }
      pages.push(current);
    } else if (packet >= 1 && packet <= 24 && current) {
      for (let i = 0; i < COLS; i++) {
        current.rows[packet]![i] = stripParity(stream[off + 2 + i]!);
      }
    }
  }
  return pages;
}

// ---------------------------------------------------------------------------
// .tti page files (MRG Systems format)
// ---------------------------------------------------------------------------

const ESC = 0x1b;

/** Escape a row for .tti: control bytes travel as ESC + (byte + 0x40). */
export function ttiEscape(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) {
    const v = b & 0x7f;
    if (v < 0x20) s += String.fromCharCode(ESC, v + 0x40);
    else s += String.fromCharCode(v);
  }
  return s.replace(/\s+$/, '');
}

export function ttiUnescape(text: string): Uint8Array {
  const out = new Uint8Array(COLS).fill(0x20);
  let col = 0;
  for (let i = 0; i < text.length && col < COLS; i++) {
    const code = text.charCodeAt(i);
    if (code === ESC) {
      const next = text.charCodeAt(++i);
      if (Number.isNaN(next)) break;
      out[col++] = (next - 0x40) & 0x7f;
    } else if (code >= 0x80) {
      out[col++] = code & 0x7f;
    } else {
      out[col++] = code;
    }
  }
  return out;
}

export function toTti(page: Page): string {
  const lines: string[] = [];
  if (page.description) lines.push(`DE,${page.description}`);
  lines.push(`PN,${page.number.toString(16).toUpperCase().padStart(3, '0')}${
    page.subpage.toString(16).toUpperCase().padStart(2, '0')}`);
  lines.push(`SC,${page.subpage.toString(16).toUpperCase().padStart(4, '0')}`);
  const ps = 0x8000
    | (page.flags.newsflash ? 0x4000 : 0)
    | (page.flags.subtitle ? 0x2000 : 0);
  lines.push(`PS,${ps.toString(16).toUpperCase()}`);
  lines.push(`CT,${Math.max(1, Math.round(page.dwellMs / 1000))},T`);
  const [r, g, y, c] = page.fastext;
  lines.push(`FL,${hex3(r)},${hex3(g)},${hex3(y)},${hex3(c)}`);
  for (let i = 0; i < page.rows.length; i++) {
    const bytes = page.rows[i]!;
    if (bytes.every((b) => b === 0x20)) continue;
    lines.push(`OL,${i},${ttiEscape(bytes)}`);
  }
  return `${lines.join('\n')}\n`;
}

export function fromTti(text: string): Page[] {
  const pages: Page[] = [];
  let current: Page | null = null;
  let description = '';

  for (const raw of text.split(/\r?\n/)) {
    const comma = raw.indexOf(',');
    if (comma < 0) continue;
    const cmd = raw.slice(0, comma);
    const arg = raw.slice(comma + 1);

    switch (cmd) {
      case 'DE':
        description = arg;
        if (current) current.description = arg;
        break;
      case 'PN': {
        const number = parseInt(arg.slice(0, 3), 16);
        const sub = arg.length > 3 ? parseInt(arg.slice(3), 16) : 0;
        current = blankPage(number, Number.isFinite(sub) ? sub : 0);
        current.description = description;
        pages.push(current);
        break;
      }
      case 'PS': {
        if (!current) break;
        const ps = parseInt(arg, 16);
        current.flags.newsflash = (ps & 0x4000) !== 0;
        current.flags.subtitle = (ps & 0x2000) !== 0;
        break;
      }
      case 'CT': {
        if (!current) break;
        const secs = Number.parseInt(arg.split(',')[0] ?? '7', 10);
        if (Number.isFinite(secs)) current.dwellMs = secs * 1000;
        break;
      }
      case 'FL': {
        if (!current) break;
        const parts = arg.split(',').map((p) => parseInt(p.trim(), 16));
        current.fastext = [
          parts[0] ?? 0x100, parts[1] ?? 0x100,
          parts[2] ?? 0x100, parts[3] ?? 0x100,
        ];
        break;
      }
      case 'OL': {
        if (!current) break;
        const split = arg.indexOf(',');
        const rowNo = Number.parseInt(arg.slice(0, split), 10);
        if (!Number.isFinite(rowNo) || rowNo < 0 || rowNo > 24) break;
        current.rows[rowNo] = ttiUnescape(arg.slice(split + 1));
        break;
      }
      default:
        break;
    }
  }
  return pages;
}

function hex3(n: number): string {
  return n.toString(16).toUpperCase().padStart(3, '0');
}
