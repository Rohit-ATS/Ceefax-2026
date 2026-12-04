/**
 * Nullwave: application wiring.
 * ----------------------------------------------------------------------------
 * Everything interesting lives in the modules this imports. What happens here
 * is the plumbing: own the state, run one animation frame loop, translate
 * input into state changes, and draw.
 *
 * Two structural decisions worth knowing:
 *
 * 1. **One loop, one place.** The player window, the equaliser, the playlist
 *    and the visualiser are all painted from the same `requestAnimationFrame`
 *    callback. Separate loops drift apart, and a visualiser running at a
 *    different cadence from the waveform it is drawing looks subtly wrong.
 *
 * 2. **The visualiser can fail without taking the player with it.** WebGL2 may
 *    be unavailable, or a shader may refuse to compile on some driver. The
 *    engine reports that rather than throwing, and we fall back to the
 *    skin's own classic visualiser, which has no shaders and cannot fail that
 *    way. A black screen with nothing in the console is the worst outcome
 *    available here, so it is the one case explicitly designed against.
 */

import { AudioEngine } from './audio/engine.js';
import { CORPUS } from './milkdrop/corpus.js';
import { MilkdropEngine, SILENCE, type AudioFrame } from './milkdrop/engine.js';
import { parsePreset, type Preset } from './milkdrop/preset.js';
import { composeDeterministic } from './milkdrop/compose.js';
import { Skin } from './skin/skin.js';
import { EQ, EQ_BANDS, PLEDIT, MAIN_HEIGHT, MAIN_WIDTH, SHADE_HEIGHT } from './skin/sprites.js';
import { browserInflate } from './core/zip.js';
import { CanvasBlitter } from './ui/canvas.js';
import {
  MAIN_HOTSPOTS, TITLEBAR_DRAG, dragFraction, hitTest, type Hotspot,
} from './ui/hotspots.js';
import {
  renderEqualiser, renderMain, type EqualiserView, type PlayerView, type VisMode,
} from './ui/render.js';
import { Autopilot, TOUR } from './ui/autopilot.js';

/* -------------------------------------------------------------------------- */
/* Elements                                                                   */
/* -------------------------------------------------------------------------- */

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as T;
};

const visCanvas = $<HTMLCanvasElement>('vis');
const visFallback = $<HTMLDivElement>('vis-fallback');
const playerCanvas = $<HTMLCanvasElement>('player');
const eqCanvas = $<HTMLCanvasElement>('equaliser');
const playlistCanvas = $<HTMLCanvasElement>('playlist');
const captionBar = $<HTMLDivElement>('caption');
const presetLabel = $<HTMLParagraphElement>('preset-name');
const statusLabel = $<HTMLParagraphElement>('status');
const help = $<HTMLElement>('help');

/* -------------------------------------------------------------------------- */
/* State                                                                      */
/* -------------------------------------------------------------------------- */

let skin = Skin.createDefault();
const audio = new AudioEngine();

interface TrackEntry { title: string; file: File | null }
const playlist: TrackEntry[] = [{ title: 'Nullwave - Resurrection Theme', file: null }];
let currentTrack = 0;

const presets: Preset[] = CORPUS.map((entry) => parsePreset(entry.source, entry.name));
let presetIndex = 0;
let presetSwitchedAt = 0;

const player: PlayerView = {
  transport: 'stopped',
  title: 'NULLWAVE 2.91 - PRESS PLAY',
  scroll: 0,
  kbps: 0,
  khz: 0,
  stereo: true,
  position: 0,
  duration: 0,
  countdown: false,
  volume: 0.78,
  balance: 0,
  shuffle: false,
  repeat: true,
  equaliserOpen: false,
  playlistOpen: false,
  focused: true,
  shaded: false,
  pressed: null,
  visMode: 'spectrum',
  spectrum: new Float32Array(19),
  scope: new Float32Array(76),
};

const equaliser: EqualiserView = {
  enabled: false,
  auto: false,
  preamp: 0,
  bands: new Array(EQ_BANDS.length).fill(0) as number[],
  focused: false,
  pressed: null,
};

let scale = 2;
let fullscreenVis = false;

/* -------------------------------------------------------------------------- */
/* Rendering surfaces                                                         */
/* -------------------------------------------------------------------------- */

const context = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is unavailable');
  return ctx;
};

const playerCtx = context(playerCanvas);
const eqCtx = context(eqCanvas);
const playlistCtx = context(playlistCanvas);
const playerBlitter = new CanvasBlitter(playerCtx);
const eqBlitter = new CanvasBlitter(eqCtx);
const playlistBlitter = new CanvasBlitter(playlistCtx);

/** Apply the integer zoom to the windows. */
function applyScale(): void {
  const apply = (canvas: HTMLCanvasElement, w: number, h: number): void => {
    canvas.style.width = `${w * scale}px`;
    canvas.style.height = `${h * scale}px`;
  };
  apply(playerCanvas, MAIN_WIDTH, player.shaded ? SHADE_HEIGHT : MAIN_HEIGHT);
  playerCanvas.height = player.shaded ? SHADE_HEIGHT : MAIN_HEIGHT;
  apply(eqCanvas, MAIN_WIDTH, MAIN_HEIGHT);
  apply(playlistCanvas, MAIN_WIDTH, 232);
  // Changing canvas.height resets the context state, including smoothing.
  playerBlitter.retarget(context(playerCanvas));
}

/* -------------------------------------------------------------------------- */
/* Visualiser                                                                 */
/* -------------------------------------------------------------------------- */

let milkdrop: MilkdropEngine | null = null;
let milkdropOk = false;

function initVisualiser(): void {
  try {
    const engine = new MilkdropEngine(visCanvas);
    const ok = engine.init(visCanvas.clientWidth || 960, visCanvas.clientHeight || 540);
    if (!ok) {
      reportVisFailure(engine.lastError ?? 'unknown error');
      return;
    }
    milkdrop = engine;
    milkdropOk = true;
  } catch (e) {
    reportVisFailure(e instanceof Error ? e.message : String(e));
  }
}

/**
 * Say so, visibly, rather than rendering black.
 *
 * The classic visualiser in the player window keeps working regardless: it is
 * drawn through the skin and the 2-D context, with no shaders involved.
 */
function reportVisFailure(reason: string): void {
  milkdrop = null;
  milkdropOk = false;
  visCanvas.hidden = true;
  visFallback.hidden = false;
  visFallback.textContent =
    `The full-screen visualiser needs WebGL2, which this browser did not provide (${reason}). `
    + 'The player and its own spectrum analyser are unaffected.';
}

function resizeVisualiser(): void {
  if (!milkdrop) return;
  milkdrop.resize(window.innerWidth, window.innerHeight);
}

/* -------------------------------------------------------------------------- */
/* Presets                                                                    */
/* -------------------------------------------------------------------------- */

function currentPreset(): Preset {
  return presets[presetIndex] ?? presets[0]!;
}

function showPreset(index: number): void {
  if (presets.length === 0) return;
  presetIndex = ((index % presets.length) + presets.length) % presets.length;
  presetSwitchedAt = performance.now();
  // The feedback buffer holds the previous preset's image. Keeping it makes
  // the transition prettier but means the first seconds of a new preset are
  // still the old one's geometry, which is confusing when comparing presets.
  milkdrop?.clear();
  const preset = currentPreset();
  presetLabel.textContent = preset.name;
  const notes: string[] = [];
  if (preset.hasShaders) notes.push('has MilkDrop 2 shaders, which are not executed');
  if (preset.warnings.length > 0) notes.push(preset.warnings[0]!);
  statusLabel.textContent = notes.join(' - ');
}

function nextPreset(step: number): void { showPreset(presetIndex + step); }

/* -------------------------------------------------------------------------- */
/* Transport                                                                  */
/* -------------------------------------------------------------------------- */

async function ensureLoaded(): Promise<void> {
  if (audio.hasMedia) return;
  await audio.loadBuiltIn();
  syncTrackInfo();
}

function syncTrackInfo(): void {
  player.title = audio.info.title;
  player.kbps = audio.info.kbps;
  player.khz = audio.info.khz;
  player.stereo = audio.info.channels >= 2;
  player.duration = audio.duration;
}

async function play(): Promise<void> {
  await ensureLoaded();
  await audio.play();
}

async function selectTrack(index: number): Promise<void> {
  if (playlist.length === 0) return;
  currentTrack = ((index % playlist.length) + playlist.length) % playlist.length;
  const entry = playlist[currentTrack]!;
  if (entry.file) await audio.loadFile(entry.file);
  else await audio.loadBuiltIn();
  syncTrackInfo();
  await audio.play();
}

/* -------------------------------------------------------------------------- */
/* Input                                                                      */
/* -------------------------------------------------------------------------- */

/** Canvas coordinates from a pointer event, accounting for the zoom. */
function pointIn(canvas: HTMLCanvasElement, event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width),
    y: Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height),
  };
}

let activeDrag: { spot: Hotspot; canvas: HTMLCanvasElement } | null = null;

async function activate(id: string): Promise<void> {
  switch (id) {
    case 'play': await play(); break;
    case 'pause': audio.pause(); break;
    case 'stop': audio.stop(); break;
    case 'previous': await selectTrack(currentTrack - 1); break;
    case 'next': await selectTrack(currentTrack + 1); break;
    case 'eject': openFilePicker(); break;
    case 'shuffle': player.shuffle = !player.shuffle; break;
    case 'repeat': player.repeat = !player.repeat; break;
    case 'eq':
      player.equaliserOpen = !player.equaliserOpen;
      eqCanvas.hidden = !player.equaliserOpen;
      break;
    case 'pl':
      player.playlistOpen = !player.playlistOpen;
      playlistCanvas.hidden = !player.playlistOpen;
      break;
    case 'time': player.countdown = !player.countdown; break;
    case 'vis': cycleVisMode(); break;
    case 'shade':
      player.shaded = !player.shaded;
      applyScale();
      break;
    case 'close': audio.stop(); break;
    case 'minimise': help.classList.toggle('collapsed'); break;
    case 'menu': help.classList.toggle('collapsed'); break;
    default: break;
  }
}

function cycleVisMode(): void {
  const order: VisMode[] = ['spectrum', 'scope', 'off'];
  player.visMode = order[(order.indexOf(player.visMode) + 1) % order.length]!;
}

function applyDrag(spot: Hotspot, x: number): void {
  switch (spot.id) {
    case 'volume': {
      const v = dragFraction(spot, x);
      player.volume = v;
      audio.setVolume(v);
      break;
    }
    case 'balance': {
      const v = dragFraction(spot, x) * 2 - 1;
      // A dead zone at the centre: without one, dead centre is unreachable
      // with a mouse and every track ends up slightly off to one side.
      player.balance = Math.abs(v) < 0.08 ? 0 : v;
      audio.setBalance(player.balance);
      break;
    }
    case 'posbar': {
      const v = dragFraction(spot, x, 29);
      player.position = v * player.duration;
      void audio.seekFraction(v);
      break;
    }
    default: break;
  }
}

playerCanvas.addEventListener('pointerdown', (event) => {
  playerCanvas.focus();
  autopilot.interrupt();
  const { x, y } = pointIn(playerCanvas, event);

  if (player.shaded) {
    if (x >= 254) { void activate(x >= 264 ? 'close' : 'shade'); }
    return;
  }

  const spot = hitTest(MAIN_HOTSPOTS, x, y);
  if (!spot) {
    if (y < TITLEBAR_DRAG.h) startWindowDrag(event);
    return;
  }
  player.pressed = spot.id;
  if (spot.drag) {
    activeDrag = { spot, canvas: playerCanvas };
    playerCanvas.setPointerCapture(event.pointerId);
    applyDrag(spot, x);
  }
});

playerCanvas.addEventListener('pointermove', (event) => {
  if (!activeDrag) return;
  const { x } = pointIn(activeDrag.canvas, event);
  applyDrag(activeDrag.spot, x);
});

const endPress = (): void => {
  if (player.pressed && !activeDrag) void activate(player.pressed);
  player.pressed = null;
  activeDrag = null;
};
playerCanvas.addEventListener('pointerup', endPress);
playerCanvas.addEventListener('pointercancel', endPress);

/* Equaliser interaction: the thumbs and the on/off button. */
eqCanvas.addEventListener('pointerdown', (event) => {
  autopilot.interrupt();
  const { x, y } = pointIn(eqCanvas, event);
  if (y < 14) { startWindowDrag(event); return; }
  if (x >= 14 && x < 42 && y >= 18 && y < 30) {
    equaliser.enabled = !equaliser.enabled;
    audio.setEqEnabled(equaliser.enabled);
    return;
  }
  if (x >= 39 && x < 71 && y >= 18 && y < 30) { equaliser.auto = !equaliser.auto; return; }
  eqCanvas.setPointerCapture(event.pointerId);
  dragBand(x, y);
});

eqCanvas.addEventListener('pointermove', (event) => {
  if (!eqCanvas.hasPointerCapture(event.pointerId)) return;
  const { x, y } = pointIn(eqCanvas, event);
  dragBand(x, y);
});
eqCanvas.addEventListener('pointerup', () => { equaliser.pressed = null; });

function dragBand(x: number, y: number): void {
  const db = (1 - (y - EQ.bandY) / EQ.bandTravel) * 24 - 12;
  const clamped = Math.max(-12, Math.min(12, db));
  if (x >= EQ.preampX - 4 && x < EQ.preampX + 15) {
    equaliser.preamp = clamped;
    audio.setPreamp(clamped);
    equaliser.pressed = `band${EQ.preampX}`;
    return;
  }
  const index = Math.round((x - EQ.bandX) / EQ.bandSpacing);
  if (index < 0 || index >= EQ_BANDS.length) return;
  const bands = [...equaliser.bands];
  bands[index] = clamped;
  equaliser.bands = bands;
  audio.setBandGain(index, clamped);
  equaliser.pressed = `band${EQ.bandX + index * EQ.bandSpacing}`;
}

/* Window dragging, with the snapping the originals were known for. */
let windowDrag: { el: HTMLElement; dx: number; dy: number } | null = null;

function startWindowDrag(event: PointerEvent): void {
  const el = event.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  windowDrag = { el, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
  el.setPointerCapture(event.pointerId);
}

window.addEventListener('pointermove', (event) => {
  if (!windowDrag) return;
  const { el, dx, dy } = windowDrag;
  el.style.position = 'fixed';
  let x = event.clientX - dx;
  let y = event.clientY - dy;
  // Snap to the viewport edges and to the other windows, within 12px. This is
  // the behaviour people remember most fondly, and it is six lines.
  const SNAP = 12;
  if (Math.abs(x) < SNAP) x = 0;
  if (Math.abs(y) < SNAP) y = 0;
  if (Math.abs(window.innerWidth - (x + el.offsetWidth)) < SNAP) x = window.innerWidth - el.offsetWidth;
  for (const other of [playerCanvas, eqCanvas, playlistCanvas]) {
    if (other === el || other.hidden) continue;
    const r = other.getBoundingClientRect();
    if (Math.abs(x - r.left) < SNAP) x = r.left;
    if (Math.abs(y - r.bottom) < SNAP) y = r.bottom;
    if (Math.abs(y + el.offsetHeight - r.top) < SNAP) y = r.top - el.offsetHeight;
  }
  el.style.left = `${Math.round(x)}px`;
  el.style.top = `${Math.round(y)}px`;
});
window.addEventListener('pointerup', () => { windowDrag = null; });

/* Keyboard. */
window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement) return;
  const key = event.key.toLowerCase();
  let handled = true;
  switch (key) {
    case 'z': void selectTrack(currentTrack - 1); break;
    case 'x': void play(); break;
    case 'c': audio.pause(); break;
    case 'v': audio.stop(); break;
    case 'b': void selectTrack(currentTrack + 1); break;
    case ' ': void audio.togglePlay(); break;
    case 'n': nextPreset(1); break;
    case 'p': nextPreset(-1); break;
    case 'r': showPreset(Math.floor(Math.random() * presets.length)); break;
    case 'g': void activate('eq'); break;
    case 'l': void activate('pl'); break;
    case 'w': void activate('shade'); break;
    case 't': autopilot.running ? autopilot.stop() : autopilot.start(performance.now()); break;
    case 'd': scale = scale === 1 ? 2 : 1; applyScale(); break;
    case 'f': toggleFullscreenVis(); break;
    case 'arrowup': setVolume(player.volume + 0.05); break;
    case 'arrowdown': setVolume(player.volume - 0.05); break;
    case 'arrowleft': void audio.seekFraction((player.position - 5) / Math.max(1, player.duration)); break;
    case 'arrowright': void audio.seekFraction((player.position + 5) / Math.max(1, player.duration)); break;
    default: handled = false;
  }
  if (handled) {
    event.preventDefault();
    if (key !== 't') autopilot.interrupt();
  }
});

function setVolume(value: number): void {
  player.volume = Math.max(0, Math.min(1, value));
  audio.setVolume(player.volume);
}

function toggleFullscreenVis(): void {
  fullscreenVis = !fullscreenVis;
  $('desk').style.opacity = fullscreenVis ? '0' : '1';
  help.classList.toggle('collapsed', fullscreenVis);
}

/* Files: audio, skins and presets all arrive the same way. */
function openFilePicker(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.mp3,.ogg,.wav,.flac,.m4a,.wsz,.zip,.milk,audio/*';
  input.multiple = true;
  input.addEventListener('change', () => { void handleFiles([...(input.files ?? [])]); });
  input.click();
}

async function handleFiles(files: File[]): Promise<void> {
  for (const file of files) {
    const name = file.name.toLowerCase();
    try {
      if (name.endsWith('.wsz') || name.endsWith('.zip')) {
        const loaded = await Skin.fromArchive(
          new Uint8Array(await file.arrayBuffer()), file.name, browserInflate,
        );
        if (loaded) {
          skin = loaded;
          statusLabel.textContent = loaded.warnings[0]
            ?? `skin: ${loaded.provided.length} sheets, rest inherited`;
        } else {
          statusLabel.textContent = `${file.name}: not a readable skin archive`;
        }
      } else if (name.endsWith('.milk')) {
        const preset = parsePreset(await file.text(), file.name.replace(/\.milk$/i, ''));
        presets.push(preset);
        showPreset(presets.length - 1);
      } else {
        playlist.push({ title: file.name.replace(/\.[^.]+$/, ''), file });
        await selectTrack(playlist.length - 1);
      }
    } catch (e) {
      statusLabel.textContent = `${file.name}: ${e instanceof Error ? e.message : 'could not be read'}`;
    }
  }
}

document.addEventListener('dragover', (event) => { event.preventDefault(); });
document.addEventListener('drop', (event) => {
  event.preventDefault();
  const files = [...(event.dataTransfer?.files ?? [])];
  if (files.length > 0) void handleFiles(files);
});

/* The buttons in the text layer, for anyone not using the skin. */
$('start-button').addEventListener('click', () => { void play(); });
$('mic-button').addEventListener('click', () => {
  void audio.loadMicrophone().then(syncTrackInfo).catch(() => {
    statusLabel.textContent = 'microphone permission was refused';
  });
});
$('tour-button').addEventListener('click', () => {
  void play().then(() => autopilot.start(performance.now()));
});

/* -------------------------------------------------------------------------- */
/* Composing a preset from a description                                      */
/* -------------------------------------------------------------------------- */

const composeForm = document.getElementById('compose-form') as HTMLFormElement | null;
const composeInput = document.getElementById('compose-input') as HTMLInputElement | null;
const composeResult = document.getElementById('compose-result');

/**
 * Ask for a preset in words.
 *
 * Tries the Worker, which may have a model behind it. If there is no Worker --
 * which is the case on any plain static deploy -- the SAME deterministic
 * composer runs here in the browser instead. The feature is never missing,
 * only better or worse.
 */
async function composeFromPrompt(prompt: string): Promise<void> {
  if (composeResult) composeResult.textContent = 'composing...';
  let source: string | null = null;
  let origin = 'deterministic (in this browser)';
  let rejected: string[] = [];
  let accepted = 0;

  try {
    const response = await fetch('/api/preset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    if (response.ok) {
      const body = await response.json() as {
        source?: string; origin?: string; rejected?: string[]; accepted?: number;
      };
      if (typeof body.source === 'string' && body.source.length > 0) {
        source = body.source;
        origin = body.origin ?? 'unknown';
        rejected = body.rejected ?? [];
        accepted = body.accepted ?? 0;
      }
    }
  } catch {
    // No Worker, offline, or blocked. The local composer handles it.
  }

  if (!source) source = composeDeterministic(prompt);

  const preset = parsePreset(source, prompt.slice(0, 40) || 'composed');
  if (preset.warnings.length > 0) {
    // Should be unreachable: both composers run their output through the
    // compiler. If it ever happens, say so rather than rendering nothing.
    if (composeResult) {
      composeResult.textContent = `the composer produced something unusable: ${preset.warnings[0]}`;
    }
    return;
  }

  presets.push(preset);
  showPreset(presets.length - 1);

  const lines = [`composed by: ${origin}`];
  if (accepted > 0) lines.push(`${accepted} equations accepted`);
  if (rejected.length > 0) {
    lines.push(`${rejected.length} rejected by the compiler:`);
    lines.push(...rejected.slice(0, 4).map((r) => `  ${r}`));
  }
  if (composeResult) composeResult.textContent = lines.join('\n');
}

composeForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const prompt = composeInput?.value.trim() ?? '';
  if (prompt.length === 0) return;
  autopilot.interrupt();
  void composeFromPrompt(prompt);
});

/* -------------------------------------------------------------------------- */
/* The tour                                                                   */
/* -------------------------------------------------------------------------- */

const autopilot = new Autopilot((action) => {
  switch (action.kind) {
    case 'preset': showPreset(action.index); break;
    case 'nextPreset': nextPreset(1); break;
    case 'vis': player.visMode = action.mode; break;
    case 'equaliser':
      player.equaliserOpen = action.open;
      eqCanvas.hidden = !action.open;
      break;
    case 'eqCurve':
      equaliser.enabled = true;
      audio.setEqEnabled(true);
      equaliser.bands = action.bands;
      action.bands.forEach((db, i) => audio.setBandGain(i, db));
      break;
    case 'shade':
      player.shaded = action.shaded;
      applyScale();
      break;
    case 'scale': scale = action.scale; applyScale(); break;
    case 'end': break;
    default: break;
  }
});

/* -------------------------------------------------------------------------- */
/* The loop                                                                   */
/* -------------------------------------------------------------------------- */

let lastFrame = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;

  // Audio analysis, once, shared by both visualisers.
  const audioFrame: AudioFrame = audio.transportState === 'playing' || audio.hasMedia
    ? audio.frame(dt)
    : SILENCE;

  // Player state from the engine.
  player.transport = audio.transportState;
  player.position = audio.position;
  player.duration = audio.duration;
  player.volume = audio.volume;
  player.balance = audio.balance;
  // The marquee advances about five characters a second, as it did.
  player.scroll += dt * 5;
  player.spectrum = audio.spectrum(19);
  player.scope = audio.oscilloscope(76);

  // The big visualiser.
  if (milkdropOk && milkdrop) {
    milkdrop.render(currentPreset(), audioFrame, now);
    if (milkdrop.lastError) reportVisFailure(milkdrop.lastError);
  }

  // The windows.
  renderMain(playerBlitter, skin, player);
  if (player.equaliserOpen) renderEqualiser(eqBlitter, skin, equaliser);
  if (player.playlistOpen) renderPlaylist();

  // The tour.
  autopilot.tick(now);
  if (autopilot.running) {
    captionBar.hidden = false;
    captionBar.textContent = autopilot.caption;
  } else if (!captionBar.hidden) {
    captionBar.hidden = true;
  }

  // Hold each preset for a while, then move on, so an unattended screen keeps
  // changing. Interaction resets the timer.
  if (!autopilot.running && now - presetSwitchedAt > 28000) nextPreset(1);

  requestAnimationFrame(frame);
}

/** The playlist window, drawn from the skin's own chrome and colours. */
function renderPlaylist(): void {
  playlistBlitter.fill(0, 0, MAIN_WIDTH, 232, skin.pledit.normalBg);
  // Chrome: top bar, then the list area, then the bottom plate.
  skin.draw(playlistBlitter, { sheet: 'pledit.bmp', x: 0, y: 0, w: 25, h: 20 }, 0, 0);
  for (let x = 25; x < MAIN_WIDTH - 25; x += 100) {
    skin.draw(playlistBlitter, PLEDIT.topTile, x, 0);
  }
  skin.draw(playlistBlitter, { sheet: 'pledit.bmp', x: 153, y: 0, w: 25, h: 20 }, MAIN_WIDTH - 25, 0);
  // The caption comes from the skin's own TITLE piece, centred over the
  // tiling. Drawing our own text here instead would stamp our font over
  // whatever a downloaded skin already painted into its title bar.
  skin.draw(playlistBlitter, PLEDIT.titleBar, Math.floor((MAIN_WIDTH - PLEDIT.titleBar.w) / 2), 0);

  playlist.forEach((entry, i) => {
    const y = 26 + i * 13;
    if (y > 190) return;
    if (i === currentTrack) playlistBlitter.fill(6, y - 2, MAIN_WIDTH - 12, 11, skin.pledit.selectedBg);
    const label = `${i + 1}. ${entry.title}`;
    skin.drawText(playlistBlitter, 10, y, label, Skin.charsFor(MAIN_WIDTH - 24));
  });

  skin.draw(playlistBlitter, { sheet: 'pledit.bmp', x: 0, y: 72, w: 125, h: 38 }, 0, 194);
  skin.draw(playlistBlitter, { sheet: 'pledit.bmp', x: 126, y: 72, w: 150, h: 38 }, 125, 194);
}

/* -------------------------------------------------------------------------- */
/* Start                                                                      */
/* -------------------------------------------------------------------------- */

window.addEventListener('resize', resizeVisualiser);
playerCanvas.addEventListener('focus', () => { player.focused = true; });
playerCanvas.addEventListener('blur', () => { player.focused = false; });
eqCanvas.addEventListener('focus', () => { equaliser.focused = true; });
eqCanvas.addEventListener('blur', () => { equaliser.focused = false; });

initVisualiser();
resizeVisualiser();
applyScale();
showPreset(0);
audio.setVolume(player.volume);

// Browsers will not start an AudioContext without a gesture, so the first
// click anywhere starts the music rather than requiring the play button.
const startOnGesture = (): void => {
  void play();
  window.removeEventListener('pointerdown', startOnGesture);
};
window.addEventListener('pointerdown', startOnGesture);

statusLabel.textContent = `${presets.length} presets - drop a .wsz skin or a .milk preset anywhere`;
requestAnimationFrame(frame);

// Expose a little for the console, which is where anybody curious will look.
Object.assign(globalThis, {
  nullwave: { audio, presets, skin: () => skin, tour: TOUR },
});
