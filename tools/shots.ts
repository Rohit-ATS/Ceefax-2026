/**
 * Render the real interface, headlessly, to PNG.
 * ----------------------------------------------------------------------------
 * The renderer in `src/ui/render.ts` is pure and draws through a `Blitter`, so
 * it needs no browser and no canvas. This tool gives it the software blitter
 * and writes the result out.
 *
 * It is the most useful tool in the repository. It produces the README
 * screenshots, and -- more importantly -- it was how the whole layout was
 * checked while being built: every sprite coordinate in `src/skin/sprites.ts`
 * was verified by rendering the window and looking at it.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { Painter } from '../src/core/paint.js';
import { PainterBlitter, Skin } from '../src/skin/skin.js';
import {
  renderEqualiser, renderMain, type EqualiserView, type PlayerView,
} from '../src/ui/render.js';
import { EQ_HEIGHT, EQ_WIDTH, MAIN_HEIGHT, MAIN_WIDTH, SHADE_HEIGHT } from '../src/skin/sprites.js';
import { encodePng, scaleBitmap } from './png.js';

const OUT = 'docs/shots';
mkdirSync(OUT, { recursive: true });

const skin = Skin.createDefault();

/** A plausible spectrum, so the visualiser is not empty in a still image. */
function fakeSpectrum(bars: number, seed = 1): Float32Array {
  const out = new Float32Array(bars);
  let s = seed;
  for (let i = 0; i < bars; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const noise = (s >>> 8) / 0x7fffff;
    // Falling with frequency, as real music is.
    out[i] = Math.max(0, Math.min(1, (1 - i / bars) * 0.85 * (0.55 + noise * 0.6)));
  }
  return out;
}

function fakeScope(points: number): Float32Array {
  const out = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const t = i / points;
    out[i] = Math.sin(t * Math.PI * 6) * 0.55 + Math.sin(t * Math.PI * 17) * 0.22;
  }
  return out;
}

const basePlayer: PlayerView = {
  transport: 'playing',
  title: 'NULLWAVE - RESURRECTION THEME',
  scroll: 0,
  kbps: 1411,
  khz: 44,
  stereo: true,
  position: 83,
  duration: 214,
  countdown: false,
  volume: 0.78,
  balance: 0,
  shuffle: false,
  repeat: true,
  equaliserOpen: true,
  playlistOpen: true,
  focused: true,
  shaded: false,
  pressed: null,
  visMode: 'spectrum',
  spectrum: fakeSpectrum(19),
  scope: fakeScope(76),
};

const baseEq: EqualiserView = {
  enabled: true,
  auto: false,
  preamp: 2,
  // A smiley curve, the only EQ setting anybody ever used.
  bands: [6, 4, 1, -1, -2, -2, 0, 3, 5, 6],
  focused: false,
  pressed: null,
};

function shot(name: string, width: number, height: number, draw: (b: PainterBlitter) => void): void {
  const painter = Painter.create(width, height);
  draw(new PainterBlitter(painter));
  // 3x so the 5x6 font is legible in a README on a high-density screen.
  writeFileSync(`${OUT}/${name}.png`, encodePng(scaleBitmap(painter.bitmap, 3)));
  console.log(`  ${OUT}/${name}.png`);
}

console.log('rendering the interface:');

shot('main', MAIN_WIDTH, MAIN_HEIGHT, (b) => renderMain(b, skin, basePlayer));

shot('main-scope', MAIN_WIDTH, MAIN_HEIGHT, (b) => renderMain(b, skin, {
  ...basePlayer, visMode: 'scope', title: 'LINE IN', countdown: true,
}));

shot('main-pressed', MAIN_WIDTH, MAIN_HEIGHT, (b) => renderMain(b, skin, {
  ...basePlayer, pressed: 'play', shuffle: true, focused: true,
}));

shot('main-unfocused', MAIN_WIDTH, MAIN_HEIGHT, (b) => renderMain(b, skin, {
  ...basePlayer, focused: false, transport: 'paused',
}));

shot('shade', MAIN_WIDTH, SHADE_HEIGHT, (b) => renderMain(b, skin, {
  ...basePlayer, shaded: true,
}));

shot('equaliser', EQ_WIDTH, EQ_HEIGHT, (b) => renderEqualiser(b, skin, baseEq));

/** The two windows stacked, which is how anybody actually ran it. */
shot('stacked', MAIN_WIDTH, MAIN_HEIGHT + EQ_HEIGHT, (b) => {
  renderMain(b, skin, basePlayer);
  const painter = b.painter;
  const eqPainter = new Painter({
    width: EQ_WIDTH, height: EQ_HEIGHT,
    data: new Uint8ClampedArray(EQ_WIDTH * EQ_HEIGHT * 4),
  });
  renderEqualiser(new PainterBlitter(eqPainter), skin, baseEq);
  painter.blit(eqPainter.bitmap, 0, MAIN_HEIGHT);
});

/* Every sheet of the generated skin, so the atlas can be inspected directly. */
import { buildBuiltinSheets } from '../src/skin/builtin.js';
mkdirSync(`${OUT}/sheets`, { recursive: true });
console.log('rendering the generated skin sheets:');
for (const [name, bitmap] of buildBuiltinSheets()) {
  const file = `${OUT}/sheets/${name.replace('.bmp', '')}.png`;
  writeFileSync(file, encodePng(scaleBitmap(bitmap, 2)));
  console.log(`  ${file}`);
}

console.log('done');
