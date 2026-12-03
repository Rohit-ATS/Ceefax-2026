/**
 * The receiver.
 *
 * One animation frame does everything: advance the transmission, regenerate
 * the header so the clock ticks, resolve the page, rasterise it, composite the
 * tube, and mirror the text. There are no other timers in the client, which is
 * why the whole thing pauses cleanly when the tab is hidden and why the
 * carousel is deterministic under test.
 */

import './ui/style.css';

import { CrtDisplay, DEFAULT_CRT } from './mode7/crt.js';
import { pageLabel, resolvePage, type Page } from './mode7/level1.js';
import { renderPage } from './mode7/render.js';
import { encodePageT42 } from './mode7/transport.js';
import { headerRow } from './pages/common.js';
import { Carousel } from './broadcast/carousel.js';
import {
  BUNDLED, askOracle, buildService, fetchService, type OracleState,
} from './broadcast/client.js';
import { oraclePage } from './pages/live.js';
import type { ServiceData } from './pages/live.js';
import { Keypad, type KeypadEvent } from './ui/keypad.js';
import { TextLayer } from './ui/a11y.js';
import { Soundstage } from './ui/audio.js';
import { Autopilot, type AutopilotAction } from './ui/autopilot.js';

const el = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing element #${id}`);
  return found as T;
};

// --- wiring ----------------------------------------------------------------

const canvas = el<HTMLCanvasElement>('tube');
const display = new CrtDisplay(canvas);
const textLayer = new TextLayer(el('text-layer'));
const sound = new Soundstage();

let data: ServiceData = BUNDLED;
let oracle: OracleState = {};
let liveSource = 'bundled';

const carousel = new Carousel(buildService(data, new Date(), oracle));

const autopilot = new Autopilot((action) => performAction(action));

const keypad = new Keypad((event) => {
  if (event.type !== 'partial') autopilot.interrupt();
  handleKeypad(event);
});
keypad.attach();

// --- behaviour -------------------------------------------------------------

function rebuild(): void {
  carousel.load(buildService(data, new Date(), oracle));
  el('st-pages').textContent = String(carousel.pageCount);
  el('st-source').textContent = liveSource;
}

function handleKeypad(event: KeypadEvent): void {
  const now = performance.now();
  switch (event.type) {
    case 'request':
      sound.click();
      carousel.request(event.page, now);
      break;
    case 'partial':
      el('entry').textContent = event.text || 'Type three digits';
      if (event.text) sound.click();
      break;
    case 'colour': {
      const target = carousel.fastextTarget(event.key);
      sound.click();
      if (target !== null) carousel.request(target, now);
      break;
    }
    case 'hold':
      carousel.held = !carousel.held;
      el('btn-hold').setAttribute('aria-pressed', String(carousel.held));
      sound.click();
      break;
    case 'reveal':
      carousel.reveal = !carousel.reveal;
      el('btn-reveal').setAttribute('aria-pressed', String(carousel.reveal));
      sound.click();
      break;
    case 'subpage':
      carousel.nextSubpage();
      sound.click();
      break;
    case 'ask':
      openAsk();
      break;
    case 'index':
      carousel.request(0x100, now);
      sound.click();
      break;
    case 'mute':
      void toggleSound();
      break;
  }
}

function performAction(action: AutopilotAction): void {
  const now = performance.now();
  switch (action.kind) {
    case 'page':
      carousel.request(action.page, now);
      break;
    case 'reveal':
      carousel.reveal = true;
      el('btn-reveal').setAttribute('aria-pressed', 'true');
      break;
    case 'hold':
      carousel.held = true;
      el('btn-hold').setAttribute('aria-pressed', 'true');
      break;
    case 'subpage':
      carousel.nextSubpage();
      break;
    case 'ask':
      void transmitQuestion(action.question);
      break;
    case 'end':
      break;
  }
}

function openAsk(): void {
  const panel = el('asking');
  panel.hidden = false;
  el<HTMLInputElement>('question').focus();
}

async function transmitQuestion(question: string): Promise<void> {
  oracle = { question, thinking: true };
  carousel.load([oraclePage(new Date(), oracle)]);
  carousel.request(0x401, performance.now());

  const rows = await askOracle(question);
  oracle = { question, answerRows: rows ?? undefined, thinking: false };
  carousel.load([oraclePage(new Date(), oracle)]);
  sound.burst();
}

async function toggleSound(): Promise<void> {
  const on = await sound.toggle();
  const btn = el('btn-sound');
  btn.textContent = on ? 'Sound on' : 'Sound off';
  btn.setAttribute('aria-pressed', String(on));
}

/**
 * Export the page on screen as a T42 packet stream.
 *
 * This is the button that settles the argument about whether this is a
 * resurrection or a costume: the file it produces is the real wire format,
 * and the inserters people still use to push teletext into analogue signals
 * will take it unmodified.
 */
function exportT42(page: Page): void {
  const bytes = encodePageT42(page);
  // Copy into a plain ArrayBuffer: a Uint8Array may be backed by a
  // SharedArrayBuffer, which is not a valid BlobPart.
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `P${pageLabel(page.number)}.t42`;
  a.click();
  URL.revokeObjectURL(url);
}

// --- buttons ---------------------------------------------------------------

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-digit]')) {
  button.addEventListener('click', () => {
    autopilot.interrupt();
    keypad.digit(button.dataset.digit ?? '', performance.now());
  });
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-colour]')) {
  button.addEventListener('click', () => {
    autopilot.interrupt();
    const key = Number(button.dataset.colour) as 0 | 1 | 2 | 3;
    handleKeypad({ type: 'colour', key });
  });
}

el('btn-play').addEventListener('click', () => {
  if (autopilot.running) {
    autopilot.stop();
    el('btn-play').textContent = 'Play the tour';
  } else {
    autopilot.start(performance.now());
    el('btn-play').textContent = 'Stop the tour';
  }
});
el('btn-reveal').addEventListener('click', () => { autopilot.interrupt(); handleKeypad({ type: 'reveal' }); });
el('btn-hold').addEventListener('click', () => { autopilot.interrupt(); handleKeypad({ type: 'hold' }); });
el('btn-sub').addEventListener('click', () => { autopilot.interrupt(); handleKeypad({ type: 'subpage' }); });
el('btn-ask').addEventListener('click', () => { autopilot.interrupt(); openAsk(); });
el('btn-sound').addEventListener('click', () => { void toggleSound(); });
el('btn-t42').addEventListener('click', () => { if (lastPage) exportT42(lastPage); });

el('ask-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const input = el<HTMLInputElement>('question');
  const question = input.value.trim();
  if (!question) return;
  autopilot.interrupt();
  input.value = '';
  el('asking').hidden = true;
  void transmitQuestion(question);
});

// --- the frame -------------------------------------------------------------

let lastPage: Page | null = null;
let lastShown = '';
let lastWaiting = false;

function frame(now: number): void {
  keypad.tick(now);
  autopilot.tick(now);

  const state = carousel.tick(now);
  const page = state.displayed;

  // The header is regenerated every frame: the clock has to tick on every
  // page, including static ones, and the page number shown is the *requested*
  // one while a request is outstanding -- which is the page-wait artefact.
  const shown: Page = { ...page, rows: [...page.rows] };
  shown.rows[0] = headerRow(state.headerNumber, new Date(), page.label);

  const resolved = resolvePage(shown);
  renderPage(display.rasterCtx, resolved, {
    now,
    reveal: carousel.reveal,
    degradation: state.degradation,
  });
  display.present({
    ...DEFAULT_CRT,
    now,
    degradation: state.degradation,
    persistence: DEFAULT_CRT.persistence + state.degradation * 0.3,
  });

  // The data burst plays at the moment a requested page actually arrives.
  if (lastWaiting && !state.waiting) sound.burst();
  lastWaiting = state.waiting;

  sound.setDegradation(state.degradation);

  const key = `${page.number}.${state.subpage}`;
  const changed = key !== lastShown;
  if (changed) lastShown = key;
  textLayer.update(resolved, {
    number: page.number,
    description: page.description,
  }, changed);
  lastPage = shown;

  // --- receiver readouts ---------------------------------------------------
  const entry = keypad.entryText;
  el('osd').innerHTML = [
    `<span>${entry ?? pageLabel(state.headerNumber)}</span>`,
    state.waiting ? '<span class="wait">HOLD FOR PAGE</span>' : '',
    state.held ? '<span class="held">HELD</span>' : '',
    state.degradation > 0.08
      ? `<span class="deg">SIG ${Math.round((1 - state.degradation) * 100)}%</span>`
      : '',
  ].filter(Boolean).join('');

  if (changed) {
    el('st-page').textContent = pageLabel(page.number);
    el('st-sub').textContent = `${state.subpage}/${state.subpageCount}`;
  }
  el('st-signal').textContent = state.degradation > 0.5
    ? 'failing'
    : state.degradation > 0.08 ? 'noisy' : 'locked';

  const lamp = el('lamp');
  lamp.className = `lamp ${state.degradation > 0.5 ? 'fault' : 'on'}`;

  const caption = el('caption');
  if (autopilot.running) {
    if (caption.textContent !== autopilot.caption) caption.textContent = autopilot.caption;
  } else if (caption.textContent !== '') {
    caption.textContent = '';
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// --- go live ---------------------------------------------------------------

el('st-pages').textContent = String(carousel.pageCount);

void (async () => {
  const result = await fetchService();
  data = result.data;
  liveSource = result.live ? 'live feed' : 'cache';
  rebuild();
})();

// Refresh in the background. The page on screen is never disturbed: pages are
// merged by number and take effect the next time they come round.
setInterval(() => {
  void (async () => {
    const result = await fetchService();
    if (result.live) {
      data = result.data;
      liveSource = 'live feed';
      rebuild();
    }
  })();
}, 5 * 60 * 1000);
