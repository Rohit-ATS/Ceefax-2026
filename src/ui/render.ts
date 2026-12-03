/**
 * Drawing the windows.
 * ----------------------------------------------------------------------------
 * These functions are PURE: state in, blits out. They touch no DOM, hold no
 * state and read no clock. That is what lets `tools/shots.ts` render the real
 * interface to a PNG with no browser -- the screenshots in the README are
 * produced by this exact code, not by a parallel preview renderer that could
 * drift from it.
 *
 * It also makes the layout testable. "Is the play button at 39,88?" is a
 * question with an answer, and `tests/layout.test.ts` asks it.
 */

import { Skin } from '../skin/skin.js';
import type { Blitter } from '../skin/skin.js';
import type { RGB } from '../core/paint.js';
import {
  BALANCE, CBUTTONS, CBUTTON_POSITIONS, EQ, EQ_BANDS, KBPS_DISPLAY, KHZ_DISPLAY,
  MAIN, MAIN_HEIGHT, MAIN_WIDTH, MONOSTER, NUMBER_POSITIONS, PLAYPAUS, POSBAR,
  SHUFREP, SHUFREP_POSITIONS, TITLEBAR, TITLE_DISPLAY, VIS_AREA, VOLUME,
} from '../skin/sprites.js';

export type TransportState = 'stopped' | 'playing' | 'paused';
export type VisMode = 'spectrum' | 'scope' | 'off';

/** Everything the main window needs in order to draw itself. */
export interface PlayerView {
  transport: TransportState;
  title: string;
  /** Marquee offset in characters. */
  scroll: number;
  kbps: number;
  khz: number;
  stereo: boolean;
  /** Seconds. */
  position: number;
  duration: number;
  /** Show time remaining instead of elapsed, as clicking the display did. */
  countdown: boolean;
  /** 0..1 */
  volume: number;
  /** -1..1 */
  balance: number;
  shuffle: boolean;
  repeat: boolean;
  equaliserOpen: boolean;
  playlistOpen: boolean;
  focused: boolean;
  shaded: boolean;
  /** Identifier of the control currently held down, if any. */
  pressed: string | null;
  visMode: VisMode;
  /** 0..1 per bar, for the spectrum. */
  spectrum: Float32Array;
  /** -1..1 samples, for the oscilloscope. */
  scope: Float32Array;
}

/* -------------------------------------------------------------------------- */
/* Main window                                                               */
/* -------------------------------------------------------------------------- */

export function renderMain(to: Blitter, skin: Skin, view: PlayerView): void {
  if (view.shaded) {
    renderShade(to, skin, view);
    return;
  }

  skin.draw(to, MAIN.background, 0, 0);
  skin.draw(to, view.focused ? TITLEBAR.active : TITLEBAR.inactive, 0, 0);

  // Window buttons.
  skin.draw(to, view.pressed === 'menu' ? TITLEBAR.menuPressed : TITLEBAR.menu, 6, 3);
  skin.draw(to, view.pressed === 'minimise' ? TITLEBAR.minimisePressed : TITLEBAR.minimise, 244, 3);
  skin.draw(to, view.pressed === 'shade' ? TITLEBAR.shadePressed : TITLEBAR.shade, 254, 3);
  skin.draw(to, view.pressed === 'close' ? TITLEBAR.closePressed : TITLEBAR.close, 264, 3);

  renderTimeDisplay(to, skin, view);
  renderTitleDisplay(to, skin, view);
  renderVisualiser(to, skin, view);
  renderTransport(to, skin, view);
  renderSliders(to, skin, view);
  renderToggles(to, skin, view);
}

/** The collapsed "windowshade" strip. */
function renderShade(to: Blitter, skin: Skin, view: PlayerView): void {
  skin.draw(to, view.focused ? TITLEBAR.shadeActive : TITLEBAR.shadeInactive, 0, 0);
  skin.draw(to, view.pressed === 'unshade' ? TITLEBAR.unshadePressed : TITLEBAR.unshade, 254, 3);
  skin.draw(to, view.pressed === 'close' ? TITLEBAR.closePressed : TITLEBAR.close, 264, 3);
  // In shade mode the title and time share the strip.
  const chars = Skin.charsFor(130);
  skin.drawText(to, 80, 4, marquee(view.title, view.scroll, chars), chars);
  const { minutes, seconds } = displayTime(view);
  skin.drawText(to, 30, 4, `${pad2(minutes)}:${pad2(seconds)}`, 5);
}

function renderTimeDisplay(to: Blitter, skin: Skin, view: PlayerView): void {
  const { minutes, seconds, negative } = displayTime(view);

  // The leading digit is blank rather than zero under ten minutes, which is
  // why the original's clock looks like a clock and not like a counter.
  const tens = Math.floor(minutes / 10);
  skin.drawDigit(to, NUMBER_POSITIONS.minutesTens.x, NUMBER_POSITIONS.minutesTens.y,
    tens === 0 ? -1 : tens);
  skin.drawDigit(to, NUMBER_POSITIONS.minutesOnes.x, NUMBER_POSITIONS.minutesOnes.y,
    minutes % 10);
  skin.drawDigit(to, NUMBER_POSITIONS.secondsTens.x, NUMBER_POSITIONS.secondsTens.y,
    Math.floor(seconds / 10));
  skin.drawDigit(to, NUMBER_POSITIONS.secondsOnes.x, NUMBER_POSITIONS.secondsOnes.y,
    seconds % 10);

  if (negative) {
    skin.drawText(to, NUMBER_POSITIONS.minusSign.x, NUMBER_POSITIONS.minusSign.y + 4, '-', 1);
  }

  // The transport lamp.
  const lamp = view.transport === 'playing' ? PLAYPAUS.play
    : view.transport === 'paused' ? PLAYPAUS.pause
      : PLAYPAUS.stop;
  skin.draw(to, lamp, PLAYPAUS.position.x, PLAYPAUS.position.y);
}

function renderTitleDisplay(to: Blitter, skin: Skin, view: PlayerView): void {
  const chars = Skin.charsFor(TITLE_DISPLAY.w);
  skin.drawText(to, TITLE_DISPLAY.x, TITLE_DISPLAY.y, marquee(view.title, view.scroll, chars), chars);

  skin.drawText(to, KBPS_DISPLAY.x, KBPS_DISPLAY.y, String(Math.round(view.kbps)).slice(0, 4), 4);
  skin.drawText(to, KHZ_DISPLAY.x, KHZ_DISPLAY.y, String(Math.round(view.khz)).slice(0, 2), 2);

  skin.draw(to, view.stereo ? MONOSTER.stereoOn : MONOSTER.stereoOff,
    MONOSTER.stereoPosition.x, MONOSTER.stereoPosition.y);
  skin.draw(to, view.stereo ? MONOSTER.monoOff : MONOSTER.monoOn,
    MONOSTER.monoPosition.x, MONOSTER.monoPosition.y);
}

/**
 * The 76x16 visualiser hole.
 *
 * Bars are drawn from the skin's own VISCOLOR palette, bottom-up, one colour
 * per row -- which is how the original mapped 16 palette entries onto 16 pixel
 * rows. Using a gradient instead would look smoother and would stop respecting
 * the skin.
 */
function renderVisualiser(to: Blitter, skin: Skin, view: PlayerView): void {
  const { x, y, w, h } = VIS_AREA;
  const background = skin.viscolor[0] ?? ([0, 0, 0] as RGB);
  to.fill(x, y, w, h, background);
  if (view.visMode === 'off') return;

  if (view.visMode === 'spectrum') {
    const bars = Math.min(view.spectrum.length, Math.floor(w / 4));
    for (let i = 0; i < bars; i++) {
      const level = clamp01(view.spectrum[i] ?? 0);
      const rows = Math.round(level * h);
      for (let r = 0; r < rows; r++) {
        // Row 0 of the bar is the hottest colour, so index from the top of the
        // ramp downward.
        const colour = skin.viscolor[Math.min(15, 1 + Math.floor((r / h) * 15))]
          ?? ([0, 255, 0] as RGB);
        to.fill(x + i * 4, y + h - 1 - r, 3, 1, colour);
      }
      // Peak marker: palette entry 23.
      if (rows > 0) {
        to.fill(x + i * 4, y + h - 1 - Math.min(h - 1, rows), 3, 1,
          skin.viscolor[23] ?? ([255, 255, 255] as RGB));
      }
    }
    return;
  }

  // Oscilloscope: palette entries 16..22, picked by distance from the centre.
  const points = Math.min(view.scope.length, w);
  const mid = Math.floor(h / 2);
  for (let i = 0; i < points; i++) {
    const sample = Math.max(-1, Math.min(1, view.scope[i] ?? 0));
    const offset = Math.round(sample * (mid - 1));
    const row = mid - offset;
    const band = Math.min(6, Math.abs(offset));
    const colour = skin.viscolor[16 + band] ?? ([0, 255, 0] as RGB);
    to.fill(x + i, y + Math.max(0, Math.min(h - 1, row)), 1, 1, colour);
  }
}

function renderTransport(to: Blitter, skin: Skin, view: PlayerView): void {
  const p = view.pressed;
  skin.draw(to, p === 'previous' ? CBUTTONS.previousPressed : CBUTTONS.previous,
    CBUTTON_POSITIONS.previous.x, CBUTTON_POSITIONS.previous.y);
  skin.draw(to, p === 'play' ? CBUTTONS.playPressed : CBUTTONS.play,
    CBUTTON_POSITIONS.play.x, CBUTTON_POSITIONS.play.y);
  skin.draw(to, p === 'pause' ? CBUTTONS.pausePressed : CBUTTONS.pause,
    CBUTTON_POSITIONS.pause.x, CBUTTON_POSITIONS.pause.y);
  skin.draw(to, p === 'stop' ? CBUTTONS.stopPressed : CBUTTONS.stop,
    CBUTTON_POSITIONS.stop.x, CBUTTON_POSITIONS.stop.y);
  skin.draw(to, p === 'next' ? CBUTTONS.nextPressed : CBUTTONS.next,
    CBUTTON_POSITIONS.next.x, CBUTTON_POSITIONS.next.y);
  skin.draw(to, p === 'eject' ? CBUTTONS.ejectPressed : CBUTTONS.eject,
    CBUTTON_POSITIONS.eject.x, CBUTTON_POSITIONS.eject.y);
}

function renderSliders(to: Blitter, skin: Skin, view: PlayerView): void {
  const sheetFrame = (
    sheet: string, frames: number, frameWidth: number, frameHeight: number,
    value: number, x: number, y: number,
  ): void => {
    const bitmap = skin.sheet(sheet);
    if (!bitmap) return;
    const index = Math.max(0, Math.min(frames - 1, Math.round(value * (frames - 1))));
    to.blit(bitmap, 0, index * frameHeight, frameWidth, frameHeight, x, y);
  };

  // Volume: 28 frames, selected by level.
  sheetFrame(VOLUME.sheet, VOLUME.frames, VOLUME.frameWidth, VOLUME.frameHeight,
    clamp01(view.volume), VOLUME.position.x, VOLUME.position.y);
  const volumeThumbX = VOLUME.position.x + Math.round(clamp01(view.volume) * VOLUME.travel);
  skin.draw(to, view.pressed === 'volume' ? VOLUME.thumbPressed : VOLUME.thumb,
    volumeThumbX, VOLUME.position.y + 1);

  // Balance: centre is frame 0 in the original, rising to each edge.
  const balanceLevel = Math.abs(view.balance);
  sheetFrame(BALANCE.sheet, BALANCE.frames, BALANCE.frameWidth, BALANCE.frameHeight,
    balanceLevel, BALANCE.position.x, BALANCE.position.y);
  const balanceThumbX = BALANCE.position.x
    + Math.round(((view.balance + 1) / 2) * BALANCE.travel);
  skin.draw(to, view.pressed === 'balance' ? BALANCE.thumbPressed : BALANCE.thumb,
    balanceThumbX, BALANCE.position.y + 1);

  // Position bar. With no media loaded the thumb is hidden, exactly as it was:
  // an enabled-looking control that does nothing is worse than an absent one.
  skin.draw(to, POSBAR.background, POSBAR.position.x, POSBAR.position.y);
  if (view.duration > 0) {
    const fraction = clamp01(view.position / view.duration);
    skin.draw(to, view.pressed === 'posbar' ? POSBAR.thumbPressed : POSBAR.thumb,
      POSBAR.position.x + Math.round(fraction * POSBAR.travel), POSBAR.position.y);
  }
}

function renderToggles(to: Blitter, skin: Skin, view: PlayerView): void {
  const p = view.pressed;
  skin.draw(to,
    view.shuffle
      ? (p === 'shuffle' ? SHUFREP.shuffleOnPressed : SHUFREP.shuffleOn)
      : (p === 'shuffle' ? SHUFREP.shuffleOffPressed : SHUFREP.shuffleOff),
    SHUFREP_POSITIONS.shuffle.x, SHUFREP_POSITIONS.shuffle.y);

  skin.draw(to,
    view.repeat
      ? (p === 'repeat' ? SHUFREP.repeatOnPressed : SHUFREP.repeatOn)
      : (p === 'repeat' ? SHUFREP.repeatOffPressed : SHUFREP.repeatOff),
    SHUFREP_POSITIONS.repeat.x, SHUFREP_POSITIONS.repeat.y);

  skin.draw(to,
    view.equaliserOpen
      ? (p === 'eq' ? SHUFREP.eqOnPressed : SHUFREP.eqOn)
      : (p === 'eq' ? SHUFREP.eqOffPressed : SHUFREP.eqOff),
    SHUFREP_POSITIONS.eq.x, SHUFREP_POSITIONS.eq.y);

  skin.draw(to,
    view.playlistOpen
      ? (p === 'pl' ? SHUFREP.plOnPressed : SHUFREP.plOn)
      : (p === 'pl' ? SHUFREP.plOffPressed : SHUFREP.plOff),
    SHUFREP_POSITIONS.pl.x, SHUFREP_POSITIONS.pl.y);
}

/* -------------------------------------------------------------------------- */
/* Equaliser window                                                          */
/* -------------------------------------------------------------------------- */

export interface EqualiserView {
  enabled: boolean;
  auto: boolean;
  /** Decibels, -12..+12. */
  preamp: number;
  bands: readonly number[];
  focused: boolean;
  pressed: string | null;
}

export function renderEqualiser(to: Blitter, skin: Skin, view: EqualiserView): void {
  skin.draw(to, EQ.background, 0, 0);
  skin.draw(to, view.focused ? EQ.titlebarActive : EQ.titlebarInactive, 0, 0);

  skin.draw(to,
    view.enabled
      ? (view.pressed === 'on' ? EQ.onButtonPressed : EQ.onButton)
      : (view.pressed === 'on' ? EQ.offButtonPressed : EQ.offButton),
    14, 18);
  skin.draw(to, view.auto ? EQ.autoOn : EQ.autoOff, 39, 18);

  // The response curve. In the original this was drawn by the application, not
  // baked into the skin, because it has to follow the sliders -- so it is
  // drawn here, interpolated between the band positions rather than stepped,
  // which is what makes it read as a filter response and not a bar chart.
  if (view.bands.length > 1) {
    const yFor = (db: number): number =>
      EQ.bandY + 5 + Math.round((1 - (clampDb(db) + 12) / 24) * EQ.bandTravel);
    const firstX = EQ.bandX + 5;
    const lastX = EQ.bandX + (view.bands.length - 1) * EQ.bandSpacing + 5;
    for (let x = firstX; x <= lastX; x++) {
      const t = (x - firstX) / EQ.bandSpacing;
      const i = Math.min(view.bands.length - 2, Math.floor(t));
      const f = t - i;
      // Cosine interpolation: smooth without needing a spline, and it cannot
      // overshoot outside the two control points, so the curve stays in the well.
      const eased = (1 - Math.cos(f * Math.PI)) / 2;
      const a = view.bands[i] ?? 0;
      const b = view.bands[i + 1] ?? 0;
      const y = yFor(a + (b - a) * eased);
      to.fill(x, y, 1, 1, skin.viscolor[11] ?? ([0, 200, 90] as RGB));
    }
  }

  const thumbFor = (db: number, x: number): void => {
    // +12 dB at the top of the travel, -12 at the bottom.
    const fraction = 1 - (db + 12) / 24;
    const y = EQ.bandY + Math.round(fraction * EQ.bandTravel);
    skin.draw(to, view.pressed === `band${x}` ? EQ.thumbPressed : EQ.thumb, x, y);
  };

  thumbFor(view.preamp, EQ.preampX);
  EQ_BANDS.forEach((_hz, i) => {
    thumbFor(view.bands[i] ?? 0, EQ.bandX + i * EQ.bandSpacing);
  });
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* -------------------------------------------------------------------------- */

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : Number.isFinite(v) ? v : 0);

/** Band gains are -12..+12 dB; anything else is a bug upstream, not a crash here. */
const clampDb = (v: number): number =>
  !Number.isFinite(v) ? 0 : v < -12 ? -12 : v > 12 ? 12 : v;

export const pad2 = (n: number): string => String(Math.abs(Math.trunc(n))).padStart(2, '0');

/**
 * The marquee.
 *
 * The original scrolled the title with a run of spaces appended, so the text
 * wrapped around with a gap rather than snapping back. Reproducing the gap
 * matters more than it sounds: without it the scroll reads as a glitch.
 */
export function marquee(title: string, offset: number, window: number): string {
  const text = title.length === 0 ? 'NULLWAVE' : title;
  if (text.length <= window) return text;
  const padded = `${text}   ***   `;
  const start = ((Math.floor(offset) % padded.length) + padded.length) % padded.length;
  const doubled = padded + padded;
  return doubled.slice(start, start + window);
}

/** Minutes and seconds to display, honouring the countdown toggle. */
export function displayTime(view: Pick<PlayerView, 'position' | 'duration' | 'countdown'>): {
  minutes: number; seconds: number; negative: boolean;
} {
  const raw = view.countdown && view.duration > 0
    ? Math.max(0, view.duration - view.position)
    : Math.max(0, view.position);
  const total = Math.floor(Number.isFinite(raw) ? raw : 0);
  return {
    minutes: Math.min(99, Math.floor(total / 60)),
    seconds: total % 60,
    negative: view.countdown && view.duration > 0,
  };
}

/** The window size, so callers do not re-derive it. */
export const MAIN_SIZE = { width: MAIN_WIDTH, height: MAIN_HEIGHT } as const;
