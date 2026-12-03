/**
 * Write the built-in skin out as a real `.wsz` archive.
 * ----------------------------------------------------------------------------
 * This is the proof that the project reads and writes the actual format rather
 * than merely imitating it. The file this produces is a ZIP of Windows bitmaps
 * at the classic sprite coordinates; the original player could open it, and so
 * can we -- `npm test` loads it straight back through the same reader a
 * downloaded skin goes through.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { readZip, writeZip } from '../src/core/zip.js';
import { decodeBmp, encodeBmp } from '../src/core/bitmap.js';
import { Skin } from '../src/skin/skin.js';
import {
  buildBuiltinSheets, buildPleditText, buildReadmeText, buildViscolorText,
} from '../src/skin/builtin.js';

const OUT = 'docs/skins';
mkdirSync(OUT, { recursive: true });

const entries = new Map<string, Uint8Array>();
const encoder = new TextEncoder();

let bytes = 0;
for (const [name, bitmap] of buildBuiltinSheets()) {
  // 24-bit, bottom-up, uncompressed: what a skin from 1999 contains.
  const bmp = encodeBmp(bitmap);
  entries.set(name.toUpperCase(), bmp);
  bytes += bmp.length;
  console.log(`  ${name.padEnd(14)} ${bitmap.width}x${bitmap.height}  ${(bmp.length / 1024).toFixed(1)} kB`);
}

entries.set('VISCOLOR.TXT', encoder.encode(buildViscolorText()));
entries.set('PLEDIT.TXT', encoder.encode(buildPleditText()));
entries.set('README.TXT', encoder.encode(buildReadmeText()));

const archive = writeZip(entries, (b) => new Uint8Array(deflateRawSync(b, { level: 9 })));
const path = `${OUT}/nullwave-classic.wsz`;
writeFileSync(path, archive);

console.log('');
console.log(`${entries.size} files, ${(bytes / 1024).toFixed(1)} kB of bitmaps`);
console.log(`wrote ${path} (${(archive.length / 1024).toFixed(1)} kB)`);

/*
 * Read it straight back through the loader a downloaded skin goes through.
 *
 * This is the end-to-end check that matters: if the writer and the reader
 * disagree about the central directory, or about which size field describes
 * the compressed bytes, it fails here rather than on somebody's machine.
 */
console.log('');
console.log('verifying by reading it back through the skin loader:');
const inflate = async (b: Uint8Array): Promise<Uint8Array> =>
  new Uint8Array(inflateRawSync(b));

const files = await readZip(archive, inflate);
for (const [name, data] of files) {
  if (!name.endsWith('.bmp')) continue;
  const bitmap = decodeBmp(data);
  console.log(`  ${name.padEnd(14)} decoded ${bitmap.width}x${bitmap.height}`);
}

const loaded = await Skin.fromArchive(archive, 'nullwave-classic.wsz', inflate);
if (!loaded) throw new Error('the skin we just wrote could not be loaded');
if (loaded.warnings.length > 0) throw new Error(`loader warnings: ${loaded.warnings.join('; ')}`);
if (loaded.provided.length !== 13) {
  throw new Error(`expected 13 sheets, the loader found ${loaded.provided.length}`);
}
if (loaded.viscolor.length !== 24) {
  throw new Error(`expected 24 visualiser colours, got ${loaded.viscolor.length}`);
}
console.log('');
console.log(`round trip OK: ${loaded.provided.length} sheets, ${loaded.viscolor.length} colours, 0 warnings`);
