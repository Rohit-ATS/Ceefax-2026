import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';

mkdirSync('cards', { recursive: true });
const NL = String.fromCharCode(10);
const esc = (s) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

const SHELL = (title, sub, body) => `<!doctype html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:1280px;height:720px;background:#07090c;color:#8fe3a8;
       font:16px/1.65 "Cascadia Mono","Consolas","DejaVu Sans Mono",monospace;
       padding:60px 72px;display:flex;flex-direction:column}
  h1{font-size:15px;letter-spacing:.28em;text-transform:uppercase;color:#4a6a57;
     font-weight:400;margin-bottom:6px}
  h2{font-size:30px;color:#d8ffe6;font-weight:400;margin-bottom:32px}
  pre{font:15px/1.78 inherit;white-space:pre;color:#8fe3a8}
  .dim{color:#4a6a57} .hi{color:#e8fff1} .ok{color:#5ee88a}
  .cm{color:#5d7f6b;font-style:italic}
  .cols{display:grid;grid-template-columns:1fr 1fr;gap:34px 56px;
        font:15px/1.76 inherit;white-space:pre}
  footer{margin-top:auto;font-size:13px;color:#3c5a49;letter-spacing:.16em;
         text-transform:uppercase}
</style></head><body><h1>${title}</h1><h2>${sub}</h2>${body}
<footer>nullwave 2.91 &nbsp;&middot;&nbsp; kiroween 2026</footer></body></html>`;

/* ---- card 1: the real test run ---------------------------------------- */
// Vitest's RUN banner prints the absolute working directory, which on most
// machines carries the user's name. This card goes into a published video,
// so the banner is dropped here rather than by remembering to do it by hand
// -- it has come back once already.
const raw = readFileSync('out-test.txt', 'utf8').trimEnd().split(NL)
  .filter((l) => !/\sRUN\s/.test(l));
if (raw.some((l) => /[A-Za-z]:[\\/]|\/home\/|\/Users\//.test(l))) {
  throw new Error('a local filesystem path survived into the test card');
}
const test = raw
  .map((l) => esc(l)
    .replace(/\u2713/g, '<span class="ok">\u2713</span>')
    .replace(/(71 passed|4 passed)/g, '<span class="hi">$1</span>')
    .replace(/(\(\d+ tests?\)|\d+ms|\d+\.\d+s)/g, '<span class="dim">$1</span>'))
  .join(NL);

/* ---- card 2: the property that found the bug -------------------------- */
const codeLines = [
  "it('returns a finite double for any source and any register values', () => {",
  '  fc.assert(fc.property(',
  '    anySource,',
  '    fc.array(anyDouble, { maxLength: 24 }),',
  '    (src, seeds) => {',
  '      const regs = new Registers();',
  '      const { program } = tryCompile(src, regs);',
  '      if (!program) return;',
  '      // Poison the register file, including with NaN and infinities.',
  '      for (let i = 0; i < seeds.length && i < regs.values.length; i++) {',
  '        regs.values[i] = seeds[i]!;',
  '      }',
  '      const out = program.run(regs.values, () => 0.5);',
  '      expect(Number.isFinite(out)).toBe(true);',
  '    },',
  '  ), { numRuns: 500 });',
  '});',
];
const code = codeLines.map((l) => esc(l)
  .replace(/(\/\/ .*)$/, '<span class="cm">$1</span>')
  .replace(/\b(NaN|500)\b/g, '<span class="hi">$1</span>')).join(NL);

/* ---- card 3: the .kiro directory -------------------------------------- */
/* 27 files will not fit legibly, and a card that overflows reads as a
   mistake. Group them, name them, let the counts carry the scale. */
const files = readFileSync('out-kiro.txt', 'utf8').trim().split(NL);
const inDir = (d) => files.filter((f) => f.startsWith('.kiro/' + d + '/'))
                          .map((f) => f.slice(d.length + 7));
const strip = (f) => f.replace(/\.(md|json)$/, '').replace(/\.kiro\.hook$/, '');
const specs = [...new Set(inDir('specs').map((f) => f.split('/')[0]))];

const col = (head, count, unit, items) =>
  '<div><span class="hi">' + head + '</span> <span class="dim">' + count + ' ' + unit +
  '</span>' + NL + items.map((i) => i ? '  <span class="dim">\u00b7</span> ' + esc(i) : '').join(NL) +
  '</div>';

const kiro = '<div class="cols">' + [
  col('.kiro/steering/', inDir('steering').length, 'documents', inDir('steering').map(strip)),
  col('.kiro/specs/', specs.length, 'specs \u00d7 3 documents', specs),
  col('.kiro/hooks/', inDir('hooks').length, 'agent hooks', inDir('hooks').map(strip)),
  col('.kiro/agents/', inDir('agents').length, 'custom agents',
      inDir('agents').map(strip).concat(['', 'settings/mcp.json'])),
].join('') + '</div>';

const cards = [
  ['01-tests',    'Verification', '71 tests, all passing', '<pre>' + test + '</pre>'],
  ['02-property', 'The property that found the bug',
                  'Poison the registers, then demand a finite result', '<pre>' + code + '</pre>'],
  ['03-kiro',     'Spec-driven', 'The .kiro record, in the repository', kiro],
];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const [name, title, sub, body] of cards) {
  await page.setContent(SHELL(title, sub, body));
  const overflow = await page.evaluate(() => document.body.scrollHeight > 720);
  await page.screenshot({ path: 'cards/' + name + '.png' });
  console.log('card', name, overflow ? '** OVERFLOWS **' : 'fits');
}
await browser.close();
