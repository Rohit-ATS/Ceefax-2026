/**
 * Where the controls are.
 * ----------------------------------------------------------------------------
 * Hit testing is driven by the SAME coordinates the renderer draws from, so a
 * button cannot drift away from the place it is painted. Every rectangle here
 * is either a sprite position from the atlas or derived from one.
 *
 * This is the file that stops the classic skinning bug: a control that looks
 * right and is clickable two pixels to the left.
 */

import {
  BALANCE, CBUTTONS, CBUTTON_POSITIONS, POSBAR, SHUFREP, SHUFREP_POSITIONS,
  VIS_AREA, VOLUME,
} from '../skin/sprites.js';

export interface Hotspot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Dragging this control reports a 0..1 position along its travel. */
  drag?: 'horizontal';
}

const at = (id: string, x: number, y: number, w: number, h: number, drag?: 'horizontal'): Hotspot =>
  (drag ? { id, x, y, w, h, drag } : { id, x, y, w, h });

export const MAIN_HOTSPOTS: readonly Hotspot[] = [
  // Window buttons.
  at('menu', 6, 3, 9, 9),
  at('minimise', 244, 3, 9, 9),
  at('shade', 254, 3, 9, 9),
  at('close', 264, 3, 9, 9),

  // Transport, straight from the atlas.
  at('previous', CBUTTON_POSITIONS.previous.x, CBUTTON_POSITIONS.previous.y, CBUTTONS.previous.w, CBUTTONS.previous.h),
  at('play', CBUTTON_POSITIONS.play.x, CBUTTON_POSITIONS.play.y, CBUTTONS.play.w, CBUTTONS.play.h),
  at('pause', CBUTTON_POSITIONS.pause.x, CBUTTON_POSITIONS.pause.y, CBUTTONS.pause.w, CBUTTONS.pause.h),
  at('stop', CBUTTON_POSITIONS.stop.x, CBUTTON_POSITIONS.stop.y, CBUTTONS.stop.w, CBUTTONS.stop.h),
  at('next', CBUTTON_POSITIONS.next.x, CBUTTON_POSITIONS.next.y, CBUTTONS.next.w, CBUTTONS.next.h),
  at('eject', CBUTTON_POSITIONS.eject.x, CBUTTON_POSITIONS.eject.y, CBUTTONS.eject.w, CBUTTONS.eject.h),

  // Toggles.
  at('shuffle', SHUFREP_POSITIONS.shuffle.x, SHUFREP_POSITIONS.shuffle.y, SHUFREP.shuffleOff.w, SHUFREP.shuffleOff.h),
  at('repeat', SHUFREP_POSITIONS.repeat.x, SHUFREP_POSITIONS.repeat.y, SHUFREP.repeatOff.w, SHUFREP.repeatOff.h),
  at('eq', SHUFREP_POSITIONS.eq.x, SHUFREP_POSITIONS.eq.y, SHUFREP.eqOff.w, SHUFREP.eqOff.h),
  at('pl', SHUFREP_POSITIONS.pl.x, SHUFREP_POSITIONS.pl.y, SHUFREP.plOff.w, SHUFREP.plOff.h),

  // Sliders. The hit area is the whole trough, not just the thumb, because
  // clicking the trough jumped the value -- a behaviour people still expect.
  at('volume', VOLUME.position.x, VOLUME.position.y, VOLUME.frameWidth, VOLUME.frameHeight, 'horizontal'),
  at('balance', BALANCE.position.x, BALANCE.position.y, BALANCE.frameWidth, BALANCE.frameHeight, 'horizontal'),
  at('posbar', POSBAR.position.x, POSBAR.position.y, POSBAR.background.w, POSBAR.background.h, 'horizontal'),

  // Clicking the time display toggled elapsed and remaining.
  at('time', 36, 26, 63, 13),
  // Clicking the visualiser cycled its mode.
  at('vis', VIS_AREA.x, VIS_AREA.y, VIS_AREA.w, VIS_AREA.h),
];

/** The draggable part of the title bar: the strip, minus the buttons. */
export const TITLEBAR_DRAG = { x: 0, y: 0, w: 275, h: 14 } as const;

export function hitTest(spots: readonly Hotspot[], x: number, y: number): Hotspot | null {
  // Last match wins, so later entries may sit on top of earlier ones.
  let found: Hotspot | null = null;
  for (const spot of spots) {
    if (x >= spot.x && x < spot.x + spot.w && y >= spot.y && y < spot.y + spot.h) found = spot;
  }
  return found;
}

/** A drag position along a hotspot's travel, 0..1. */
export function dragFraction(spot: Hotspot, x: number, thumbWidth = 14): number {
  const travel = Math.max(1, spot.w - thumbWidth);
  const local = x - spot.x - thumbWidth / 2;
  const v = local / travel;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
