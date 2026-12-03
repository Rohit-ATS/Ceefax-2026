/**
 * The pages that do not depend on live data: the index, the engineering test
 * page, the colophon, and the dead channel.
 */

import { COLS, type Page } from '../mode7/level1.js';
import { art, bar } from '../mode7/markup.js';
import { buildPage, centred, cols2, heading, rule } from './common.js';

// ---------------------------------------------------------------------------
// A 7x9 bold alphabet, drawn as a bitmap and compiled to block mosaics.
// Only the letters the title card needs exist -- this is a logo, not a font.
// ---------------------------------------------------------------------------

const BIG: Record<string, readonly string[]> = {
  C: ['.#####.', '##...##', '##.....', '##.....', '##.....', '##.....', '##.....', '##...##', '.#####.'],
  E: ['#######', '##.....', '##.....', '######.', '##.....', '##.....', '##.....', '##.....', '#######'],
  F: ['#######', '##.....', '##.....', '######.', '##.....', '##.....', '##.....', '##.....', '##.....'],
  A: ['..###..', '.##.##.', '##...##', '##...##', '#######', '##...##', '##...##', '##...##', '##...##'],
  X: ['##...##', '##...##', '.##.##.', '..###..', '..###..', '..###..', '.##.##.', '##...##', '##...##'],
  D: ['######.', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '######.'],
  O: ['.#####.', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.#####.'],
  R: ['######.', '##...##', '##...##', '######.', '##.##..', '##..##.', '##...##', '##...##', '##...##'],
  L: ['##.....', '##.....', '##.....', '##.....', '##.....', '##.....', '##.....', '##.....', '#######'],
  I: ['#######', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '#######'],
  V: ['##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.##.##.', '.##.##.', '..###..'],
  N: ['##...##', '###..##', '####.##', '##.####', '##..###', '##...##', '##...##', '##...##', '##...##'],
  S: ['.#####.', '##...##', '##.....', '.#####.', '.....##', '.....##', '.....##', '##...##', '.#####.'],
  G: ['.#####.', '##...##', '##.....', '##.....', '##.####', '##...##', '##...##', '##...##', '.#####.'],
  T: ['#######', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..'],
  H: ['##...##', '##...##', '##...##', '#######', '##...##', '##...##', '##...##', '##...##', '##...##'],
  ' ': ['.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......'],
};

/**
 * Render a word as a 9-pixel-tall bitmap, centred in the 80-pixel mosaic
 * raster, then compile it to three rows of teletext block graphics.
 */
export function bigWord(word: string, colourToken: string): Uint8Array[] {
  const glyphs = [...word.toUpperCase()].map((ch) => BIG[ch] ?? BIG[' ']!);
  const lines: string[] = [];
  for (let y = 0; y < 9; y++) {
    const joined = glyphs.map((g) => g[y]!).join('.');
    const pad = Math.max(0, Math.floor((80 - joined.length) / 2));
    lines.push(('.'.repeat(pad) + joined).padEnd(80, '.').slice(0, 80));
  }
  return art(lines, colourToken);
}

// ---------------------------------------------------------------------------
// P100 -- the index
// ---------------------------------------------------------------------------

export function indexPage(now: Date, stats: { pages: number; agents: number }): Page {
  const logo = bigWord('CEEFAX', '{C}');
  return buildPage({
    number: 0x100,
    now,
    description: 'Index',
    dwellMs: 11000,
    body: [
      ...logo,
      '',
      centred('2026', '{y}'),
      centred('THE SIGNAL NEVER DIED', '{w}'),
      rule('{B}'),
      cols2('{g}101 {w}NEWS HEADLINES', '{g}301 {w}WEATHER'),
      cols2('{g}102 {w}TECHNOLOGY', '{g}302 {w}WORLD MONITOR'),
      cols2('{g}201 {w}MARKETS', '{g}401 {y}THE ORACLE'),
      cols2('{g}202 {w}CRYPTO', '{g}501 {w}SPACE'),
      cols2('{g}700 {w}HOW THIS WORKS', '{g}900 {w}TEST PAGE'),
      cols2('{g}888 {w}SUBTITLES', '{r}666 {fl}{r}?{st}{r}?{fl}{r}?'),
      rule('{B}'),
      '{c}A page is under 1 kilobyte. It works on',
      '{c}any bandwidth, and reads aloud whole.',
      '',
      cols2(
        `{g}${String(stats.pages).padStart(3, '0')} PAGES`,
        `{g}${stats.agents} AGENTS ON SHIFT`,
      ),
      '{w}TYPE A PAGE NUMBER, OR PRESS A COLOUR',
    ],
    fastext: [0x101, 0x301, 0x401, 0x700],
    fastextLabels: ['NEWS', 'WEATHER', 'ORACLE', 'ABOUT'],
  });
}

// ---------------------------------------------------------------------------
// P900 -- engineering test page
// ---------------------------------------------------------------------------

/** The full G0 set and every one of the 64 block mosaics, on one page. */
export function testPage(now: Date): Page {
  const body: Array<string | Uint8Array> = [];
  body.push('{y}{dh}ENGINEERING TEST', '');

  // Colour bars, drawn as mosaics.
  const barRow = art(
    ['#'.repeat(80), '#'.repeat(80), '#'.repeat(80)],
    '{W}',
  )[0]!;
  const coloured = new Uint8Array(COLS).fill(0x20);
  const order = [0x17, 0x13, 0x16, 0x12, 0x15, 0x11, 0x14];
  for (let i = 0; i < 7; i++) {
    coloured[i * 5] = order[i]!;
    for (let j = 1; j < 5; j++) coloured[i * 5 + j] = barRow[i * 5 + j]!;
  }
  body.push(coloured);

  body.push('{c}G0 ALPHANUMERICS  SAA5050 ENGLISH');
  // 0x20..0x7f in four rows of 32.
  for (let line = 0; line < 3; line++) {
    const bytes = new Uint8Array(COLS).fill(0x20);
    bytes[0] = 0x07; // alpha white
    for (let i = 0; i < 32; i++) {
      bytes[i + 2] = 0x20 + line * 32 + i;
    }
    body.push(bytes);
  }

  body.push('{c}G1 MOSAICS: CONTIGUOUS / SEPARATED');
  for (const sep of [false, true]) {
    const bytes = new Uint8Array(COLS).fill(0x20);
    bytes[0] = sep ? 0x1a : 0x19;
    bytes[1] = 0x13; // mosaic yellow
    let col = 2;
    for (let v = 0; v < 64 && col < COLS; v++) {
      // Pack the 6 sixel bits around the mode bit at 0x20.
      const code = 0x20 | (v & 0x1f) | ((v & 0x20) << 1);
      bytes[col++] = code;
    }
    body.push(bytes);
  }

  body.push('{c}CHARACTER ROUNDING  ON');
  body.push('{w}Oo Ss Cc 08 WMmw AVXKR aevxkr 2358');
  body.push('{c}DOUBLE HEIGHT');
  body.push('{m}{dh}Quick brown fox 0123', '');
  body.push(cols2('{c}FLASH {w}{fl}FLASHING{st}', '{c}CONCEAL {w}{cn}HID'));
  body.push(bar(0.72, 18, '{G}'));

  return buildPage({
    number: 0x900,
    now,
    description: 'Engineering test page',
    dwellMs: 14000,
    body,
    fastext: [0x100, 0x700, 0x901, 0x666],
    fastextLabels: ['INDEX', 'ABOUT', 'SIGNAL', '666'],
  });
}

// ---------------------------------------------------------------------------
// P700 -- colophon / how it is built
// ---------------------------------------------------------------------------

export function aboutPages(now: Date): Page[] {
  const p1 = buildPage({
    number: 0x700,
    subpage: 1,
    now,
    description: 'About this service',
    dwellMs: 13000,
    body: [
      ...heading('WHAT THIS IS', '{c}'),
      '{w}Broadcast teletext died with the',
      '{w}analogue signal. Ceefax ended on 23',
      '{w}October 2012, after 38 years.',
      '',
      '{w}It was the fastest, cheapest and most',
      '{w}accessible information service ever',
      '{w}built, and we switched it off.',
      '',
      '{g}CEEFAX 2026 brings the medium back, not',
      '{g}as a skin, but as the real thing:',
      '',
      '{y}* SAA5050 character ROM, re-cut by hand',
      '{y}* Level 1 attributes, hold mosaic',
      '{y}* Hamming 8/4 T42 packets on a carousel',
      '{y}* .tti and .t42 export, inserter-ready',
      '{y}* AI agents on the sub-editor desk',
      '',
      '{m}A page is under 1 kilobyte. The whole',
      '{m}service fits in a text message.',
      rule('{B}'),
      '{c}1/3{~2}{w}NEXT: WHY IT STILL MATTERS',
    ],
    fastext: [0x100, 0x701, 0x702, 0x900],
    fastextLabels: ['INDEX', 'WHY', 'KIRO', 'TEST'],
  });

  const p2 = buildPage({
    number: 0x700,
    subpage: 2,
    now,
    description: 'Why it matters',
    dwellMs: 13000,
    body: [
      ...heading('WHY IT MATTERS', '{c}'),
      '{w}A modern news homepage costs 3-6 MB and',
      '{w}needs a browser from the last 4 years.',
      '',
      '{y}A teletext page costs 1,000 bytes.',
      '',
      '{w}That difference is not nostalgia, it is',
      '{w}reach. Teletext is:',
      '',
      '{g}LOW BANDWIDTH{~2}{w}1kB per page, no images',
      '{g}BROADCAST{~6}{w}one signal, any number',
      '{~15}{w}of receivers, no uplink',
      '{g}OFFLINE{~8}{w}the carousel keeps',
      '{~15}{w}cycling with no network',
      '{g}ACCESSIBLE{~5}{w}a literal text grid,',
      '{~15}{w}read aloud losslessly',
      '{g}UNBLOCKABLE{~4}{w}no DNS, no TLS, no',
      '{~15}{w}account, nothing to take',
      '',
      '{m}Blackouts. Disasters. Censorship.',
      rule('{B}'),
      '{c}2/3{~2}{w}NEXT: HOW IT WAS BUILT',
    ],
    fastext: [0x100, 0x702, 0x701, 0x900],
    fastextLabels: ['INDEX', 'KIRO', 'BACK', 'TEST'],
  });

  const p3 = buildPage({
    number: 0x700,
    subpage: 3,
    now,
    description: 'How it was built',
    dwellMs: 13000,
    body: [
      ...heading('BUILT WITH KIRO', '{c}'),
      '{w}Four specs, written before any code:',
      '',
      '{y}mode7-renderer{~2}{w}charset, attributes,',
      '{~16}{w}rounding, CRT stage',
      '{y}broadcast-carousel{w} packets, magazines,',
      '{~16}{w}page wait, subpages',
      '{y}newsroom-agents{~1}{w}fetch, sub-edit,',
      '{~16}{w}typeset into 40x24',
      '{y}haunted-signal{~2}{w}decay model, ghosts',
      '',
      '{g}Steering docs held the hard line: no',
      '{g}webfonts, no HTML text, 40 columns, and',
      '{g}never fake a packet we cannot encode.',
      '',
      '{g}Hooks ran the property tests on every',
      '{g}save: tti round-trip, Hamming, widths.',
      '',
      '{m}See /.kiro in the repository.',
      rule('{B}'),
      '{c}3/3{~2}{w}PRESS 1 0 0 FOR INDEX',
    ],
    fastext: [0x100, 0x700, 0x701, 0x900],
    fastextLabels: ['INDEX', 'START', 'WHY', 'TEST'],
  });

  return [p1, p2, p3];
}

// ---------------------------------------------------------------------------
// P666 -- the dead channel
// ---------------------------------------------------------------------------

/**
 * The haunted carousel. These pages are deliberately built with concealed
 * rows, flashing attributes and mosaic noise, and the display stage runs them
 * at high degradation so packets drop and rows jitter.
 *
 * Everything here is literally true, which is what makes it unsettling: the
 * dates are real, the service really was switched off, and the final page of
 * Ceefax really did say goodbye.
 */
export function hauntedPages(now: Date): Page[] {
  const noise = (seed: number): Uint8Array => {
    const lines: string[] = [];
    let s = seed;
    for (let i = 0; i < 3; i++) {
      let line = '';
      for (let x = 0; x < 80; x++) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        line += (s >> 16) % 5 === 0 ? '#' : '.';
      }
      lines.push(line);
    }
    return art(lines, '{R}')[0]!;
  };

  const p1 = buildPage({
    number: 0x666,
    subpage: 1,
    now,
    headerLabel: 'CEEF\u007fX',
    description: 'The dead channel',
    dwellMs: 9000,
    body: [
      noise(7),
      ...heading('THE DEAD CHANNEL', '{r}'),
      '{r}THIS PAGE IS STILL BEING TRANSMITTED',
      '',
      '{w}Ceefax ended at 2330 on 23 Oct 2012,',
      '{w}in Northern Ireland, the last region to',
      '{w}lose its analogue signal.',
      '',
      '{y}The final page read:',
      '{m}  "Goodbye, and thanks for watching."',
      '',
      '{w}But the carrier is still warm. Every',
      '{w}night the carousel comes round, and',
      '{w}something answers on page 666.',
      '',
      '{r}{fl}SIGNAL DEGRADED{st}{~2}{c}PRESS REVEAL',
      '{m}{cn}IT IS STILL CYCLING. SO ARE WE.',
      noise(9001),
      rule('{R}'),
      '{r}1/3{~2}{w}HOLD FOR GHOST PACKETS',
    ],
    fastext: [0x100, 0x666, 0x900, 0x700],
    fastextLabels: ['ESCAPE', 'DEEPER', 'TEST', 'ABOUT'],
  });

  const p2 = buildPage({
    number: 0x666,
    subpage: 2,
    now,
    headerLabel: '\u007f\u007fEFAX',
    description: 'Ghost packets',
    dwellMs: 9000,
    body: [
      noise(31),
      ...heading('GHOST PACKETS', '{m}'),
      '{w}A decoder keeps what it last received',
      '{w}until a new packet overwrites it. Lose the',
      '{w}signal mid-page and the ghost of the',
      '{w}page stays on the glass, half-replaced.',
      '',
      '{c}That is what you are watching now.',
      '',
      '{y}ROW 3{~4}{r}DROPPED',
      '{y}ROW 7{~4}{r}DROPPED',
      '{y}PARITY{~3}{r}FAILING',
      '{y}HAMMING{~2}{m}UNCORRECTABLE',
      '',
      '{w}The rot you see is modelled, not drawn:',
      '{w}cells are discarded before rasterising,',
      '{w}as a failing decoder really loses them.',
      '',
      '{m}{cn}WE NEVER LEFT. YOU STOPPED WATCHING.',
      noise(555),
      rule('{M}'),
      '{m}2/3{~2}{w}PRESS REVEAL FOR THE HIDDEN ROW',
    ],
    fastext: [0x100, 0x666, 0x900, 0x700],
    fastextLabels: ['ESCAPE', 'BACK', 'TEST', 'ABOUT'],
  });

  const p3 = buildPage({
    number: 0x666,
    subpage: 3,
    now,
    headerLabel: 'CEEFAX',
    description: 'Still transmitting',
    dwellMs: 9000,
    body: [
      ...heading('LAST PAGE', '{w}'),
      '',
      centred('GOODBYE', '{c}{dh}'),
      '',
      centred('AND THANKS FOR WATCHING', '{w}'),
      '',
      '',
      centred('23 OCTOBER 2012', '{y}'),
      centred('2330', '{y}'),
      '',
      '',
      '{g}Except it is 2026 and the page you are',
      '{g}reading was composed four seconds ago.',
      '',
      '{c}Press 100 to go back to the living.',
      '',
      '{m}{cn}OR STAY. THE CAROUSEL DOES NOT MIND.',
      '',
      rule('{B}'),
      '{w}3/3{~2}{c}THE SIGNAL NEVER DIED',
    ],
    fastext: [0x100, 0x666, 0x101, 0x700],
    fastextLabels: ['ESCAPE', 'AGAIN', 'NEWS', 'ABOUT'],
  });

  return [p1, p2, p3];
}

// ---------------------------------------------------------------------------
// P888 -- subtitles
// ---------------------------------------------------------------------------

/**
 * Subtitle pages are boxed: the decoder shows only the boxed region and keys
 * the rest of the screen out to video. We render them as an overlay, which is
 * the same thing minus the television behind it.
 */
export function subtitlePage(now: Date, lines: readonly string[]): Page {
  const body: Array<string | Uint8Array> = new Array(18).fill('');
  const start = 18 - lines.length;
  lines.forEach((text, i) => {
    const clipped = text.slice(0, 36);
    body[start + i] = `{[}{w}${clipped}{]}`;
  });
  return buildPage({
    number: 0x888,
    now,
    description: 'Subtitles',
    dwellMs: 4000,
    body,
    flags: { subtitle: true },
    fastext: [0x100, 0x101, 0x401, 0x700],
    fastextLabels: ['INDEX', 'NEWS', 'ORACLE', 'ABOUT'],
  });
}
