/**
 * Layout: are the controls where they are painted?
 *
 * The named risk in .kiro/specs/skin-engine/design.md is a control that LOOKS
 * right and is clickable two pixels to the left. The renderer and the hit
 * tester are fed from the same atlas precisely so that cannot happen, and
 * these tests assert that they really do agree.
 */

import { describe, expect, it } from 'vitest';
import {
  CBUTTONS, CBUTTON_POSITIONS, EQ_BANDS, MAIN_HEIGHT, MAIN_WIDTH, TEXT,
} from '../src/skin/sprites.js';
import { MAIN_HOTSPOTS, dragFraction, hitTest } from '../src/ui/hotspots.js';
import { Painter } from '../src/core/paint.js';
import { PainterBlitter, Skin } from '../src/skin/skin.js';
import { renderMain, displayTime, marquee } from '../src/ui/render.js';
import { Autopilot, TOUR } from '../src/ui/autopilot.js';
import { buildBuiltinSheets } from '../src/skin/builtin.js';

describe('the atlas and the hit tester agree', () => {
  it('finds every transport button at its painted position', () => {
    for (const [name, pos] of Object.entries(CBUTTON_POSITIONS)) {
      const sprite = CBUTTONS[name as keyof typeof CBUTTONS];
      // The centre of the painted sprite must hit the control of that name.
      const hit = hitTest(MAIN_HOTSPOTS, pos.x + sprite.w / 2, pos.y + sprite.h / 2);
      expect(hit?.id, `${name} at ${pos.x},${pos.y}`).toBe(name);
    }
  });

  it('puts no hotspot outside the window', () => {
    for (const spot of MAIN_HOTSPOTS) {
      expect(spot.x).toBeGreaterThanOrEqual(0);
      expect(spot.y).toBeGreaterThanOrEqual(0);
      expect(spot.x + spot.w).toBeLessThanOrEqual(MAIN_WIDTH);
      expect(spot.y + spot.h).toBeLessThanOrEqual(MAIN_HEIGHT);
    }
  });

  it('does not overlap the transport buttons with each other', () => {
    const buttons = MAIN_HOTSPOTS.filter((s) =>
      ['previous', 'play', 'pause', 'stop', 'next', 'eject'].includes(s.id));
    for (let i = 0; i < buttons.length; i++) {
      for (let j = i + 1; j < buttons.length; j++) {
        const a = buttons[i]!;
        const b = buttons[j]!;
        const disjoint = a.x + a.w <= b.x || b.x + b.w <= a.x
          || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(disjoint, `${a.id} overlaps ${b.id}`).toBe(true);
      }
    }
  });
});

describe('slider dragging', () => {
  it('reaches both ends of the travel', () => {
    const volume = MAIN_HOTSPOTS.find((s) => s.id === 'volume')!;
    expect(dragFraction(volume, volume.x)).toBe(0);
    expect(dragFraction(volume, volume.x + volume.w)).toBe(1);
  });

  it('clamps outside the trough rather than returning a wild value', () => {
    const volume = MAIN_HOTSPOTS.find((s) => s.id === 'volume')!;
    expect(dragFraction(volume, -500)).toBe(0);
    expect(dragFraction(volume, 5000)).toBe(1);
  });
});

describe('the generated skin satisfies the atlas', () => {
  const sheets = buildBuiltinSheets();

  it('provides every sheet the renderer asks for', () => {
    for (const name of ['main.bmp', 'titlebar.bmp', 'cbuttons.bmp', 'shufrep.bmp',
      'numbers.bmp', 'text.bmp', 'volume.bmp', 'balance.bmp', 'posbar.bmp',
      'monoster.bmp', 'playpaus.bmp', 'eqmain.bmp', 'pledit.bmp']) {
      expect(sheets.has(name), name).toBe(true);
    }
  });

  it('is big enough for every sprite it must contain', () => {
    // A sheet that is too small renders as a transparent hole, which is the
    // single easiest way to ship a broken skin.
    const main = sheets.get('main.bmp')!;
    expect(main.width).toBe(MAIN_WIDTH);
    expect(main.height).toBe(MAIN_HEIGHT);

    const cbuttons = sheets.get('cbuttons.bmp')!;
    expect(cbuttons.width).toBeGreaterThanOrEqual(CBUTTONS.eject.x + CBUTTONS.eject.w);
    expect(cbuttons.height).toBeGreaterThanOrEqual(36);

    const text = sheets.get('text.bmp')!;
    expect(text.width).toBe(TEXT.charWidth * TEXT.columns);
    expect(text.height).toBe(TEXT.charHeight * 3);

    const eq = sheets.get('eqmain.bmp')!;
    // Must cover the thumb sprites, which sit below the title strips.
    expect(eq.height).toBeGreaterThanOrEqual(188);
  });
});

describe('the window actually draws', () => {
  it('renders without throwing and leaves no undrawn pixels', () => {
    const skin = Skin.createDefault();
    const painter = Painter.create(MAIN_WIDTH, MAIN_HEIGHT);
    renderMain(new PainterBlitter(painter), skin, {
      transport: 'playing', title: 'TEST', scroll: 0, kbps: 1411, khz: 44,
      stereo: true, position: 61, duration: 180, countdown: false,
      volume: 0.5, balance: 0, shuffle: true, repeat: false,
      equaliserOpen: false, playlistOpen: false, focused: true, shaded: false,
      pressed: null, visMode: 'spectrum',
      spectrum: new Float32Array(19).fill(0.5),
      scope: new Float32Array(76),
    });
    // Every pixel must be opaque: a transparent one means a sprite was missing
    // and the window would show the page through it.
    let transparent = 0;
    for (let i = 3; i < painter.bitmap.data.length; i += 4) {
      if (painter.bitmap.data[i]! === 0) transparent++;
    }
    expect(transparent).toBe(0);
  });
});

describe('the time display', () => {
  it('counts up by default and down when toggled', () => {
    expect(displayTime({ position: 83, duration: 214, countdown: false }))
      .toEqual({ minutes: 1, seconds: 23, negative: false });
    expect(displayTime({ position: 83, duration: 214, countdown: true }))
      .toEqual({ minutes: 2, seconds: 11, negative: true });
  });

  it('never shows a negative or absurd time', () => {
    expect(displayTime({ position: -5, duration: 0, countdown: false }))
      .toEqual({ minutes: 0, seconds: 0, negative: false });
    expect(displayTime({ position: Number.NaN, duration: 10, countdown: false }).minutes).toBe(0);
    expect(displayTime({ position: 1e9, duration: 0, countdown: false }).minutes).toBe(99);
  });
});

describe('the marquee', () => {
  it('leaves a short title alone', () => {
    expect(marquee('SHORT', 0, 30)).toBe('SHORT');
  });

  it('wraps a long title with a gap rather than snapping back', () => {
    const long = 'A'.repeat(40);
    const first = marquee(long, 0, 30);
    expect(first).toHaveLength(30);
    // Somewhere in the cycle the separator must appear, or the text would
    // appear to stutter rather than scroll.
    const seen = Array.from({ length: 60 }, (_, i) => marquee(long, i, 30)).join('');
    expect(seen).toContain('*');
  });

  it('is total for any offset, including negative and huge', () => {
    for (const offset of [-1000, -1, 0, 1, 99999]) {
      expect(marquee('A LONG TITLE THAT SCROLLS', offset, 10)).toHaveLength(10);
    }
  });
});

describe('the tour', () => {
  it('fits inside the three-minute limit a submission allows', () => {
    expect(Autopilot.durationSeconds).toBeLessThan(170);
  });

  it('is in chronological order and every step has a caption', () => {
    let last = -1;
    for (const step of TOUR) {
      expect(step.at).toBeGreaterThan(last);
      last = step.at;
      if (step.action.kind !== 'end') expect(step.caption.length).toBeGreaterThan(0);
    }
  });

  it('only references presets that exist in the corpus', () => {
    for (const step of TOUR) {
      if (step.action.kind === 'preset') {
        expect(step.action.index).toBeGreaterThanOrEqual(0);
        expect(step.action.index).toBeLessThan(8);
      }
    }
  });

  it('runs its whole script and stops', () => {
    const actions: string[] = [];
    const pilot = new Autopilot((a) => actions.push(a.kind));
    pilot.start(0);
    pilot.tick(200000);
    expect(pilot.running).toBe(false);
    expect(actions.length).toBe(TOUR.length - 1);
  });

  it('stops dead on interruption', () => {
    const pilot = new Autopilot(() => {});
    pilot.start(0);
    expect(pilot.running).toBe(true);
    pilot.interrupt();
    expect(pilot.running).toBe(false);
    expect(pilot.caption).toBe('');
  });
});

describe('the equaliser bands', () => {
  it('are the ten frequencies printed on the original window', () => {
    expect(EQ_BANDS).toEqual([60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000]);
  });
});
