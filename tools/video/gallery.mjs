/**
 * Devpost gallery stills, captured from the live deployment.
 *
 * 1200x800 is 3:2, which is the ratio Devpost asks for; anything else is
 * letterboxed by their gallery and the player chrome ends up small.
 *
 * These are screenshots, not composites. If a panel is in the picture it is
 * because the real page drew it.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL = 'https://nullwave.rohitmaruriats.workers.dev/';
const OUT = 'gallery';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--autoplay-policy=no-user-gesture-required',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--hide-scrollbars', '--force-device-scale-factor=1',
  ],
});
const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
const page = await context.newPage();

const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
await page.click('#start-button');
await page.waitForTimeout(3000);

const key = (k) => page.keyboard.press(k);
const shot = async (n, name) => {
  await page.screenshot({ path: `${OUT}/${String(n).padStart(2, '0')}-${name}.png` });
  process.stdout.write(`  ${String(n).padStart(2, '0')}-${name}.png\n`);
};

// Hide the help panel: it is onboarding copy, not the product, and
// `collapsed` leaves a sliver of half-cut paragraph down the right edge.
const hideHelp = (on) => page.evaluate((v) => {
  const el = document.querySelector('#help');
  if (el) el.style.display = v ? 'none' : '';
}, on);
await hideHelp(true);
await page.waitForTimeout(1200);

await shot(1, 'player-and-visualiser');

await key('n'); await page.waitForTimeout(2500);
await shot(2, 'preset-warp-mesh');

// The page already renders the 275x116 canvases at 2x, which is what makes
// the sprite work legible in a 1200px frame. `d` toggles DOWN to 1x, so
// there is nothing to press here -- pressing it shrinks the chrome.
await shot(3, 'player-chrome-2x');

await key('g'); await page.waitForTimeout(1500);
await shot(4, 'equaliser-2x');

await key('g'); await page.waitForTimeout(800);
await key('l'); await page.waitForTimeout(1500);
await shot(5, 'playlist-2x');

await key('l'); await page.waitForTimeout(800);

// The composer lives in the help panel, so it has to be open for these two.
// Scroll it into frame rather than clicking a button that is off-viewport:
// Playwright scrolls for .click() but the submit button still lands outside
// a 800px-tall frame, and a screenshot of a scrolled page is what we want
// anyway -- the prompt and the result have to be in the same picture.
await hideHelp(false);
await page.waitForTimeout(600);
await page.click('#compose-input');
await page.fill('#compose-input', '');
await page.type('#compose-input', 'a slow underwater drift, deep and cold', { delay: 30 });
await page.evaluate(() => document.querySelector('#compose-form')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(600);
await shot(6, 'composer-prompt');

// Enter submits the form; the button is reachable but can sit below the fold.
await page.press('#compose-input', 'Enter');
await page.waitForTimeout(7000);
await page.evaluate(() => document.querySelector('#compose-form')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(400);
await shot(7, 'composer-result');

await page.evaluate(() => window.scrollTo(0, 0));
await hideHelp(true);
await page.waitForTimeout(800);
await page.keyboard.press('n'); await page.waitForTimeout(2500);
await shot(8, 'preset-feedback');

console.log('page errors:', errors.length ? errors.slice(0, 3) : 'none');
await context.close();
await browser.close();
