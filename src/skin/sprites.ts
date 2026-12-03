/**
 * The classic skin sprite atlas.
 * ----------------------------------------------------------------------------
 * A 2.x skin is a ZIP of bitmaps in which every piece of the interface lives at
 * a FIXED pixel coordinate inside a named sheet. There is no manifest, no JSON,
 * no layout language. `CBUTTONS.BMP` contains the five transport buttons at
 * x = 0, 23, 46, 69, 92, each 23x18, with their pressed states on the row
 * below, and that is simply the deal. Thousands of skins were drawn against
 * these numbers between 1998 and 2005.
 *
 * This table is therefore the most important file in the project, and it is
 * deliberately data rather than code:
 *
 *   - the BUILT-IN skin is *generated* to satisfy this table
 *     (`src/skin/builtin.ts`), so the player's own appearance and its skin
 *     loader cannot disagree about where anything is;
 *   - a DOWNLOADED skin is *read* through this table.
 *
 * One table, used in both directions. If a sprite is at the wrong coordinate,
 * the built-in skin is visibly wrong too, which means we find out immediately
 * instead of only on somebody else's artwork.
 *
 * Geometry is in unscaled skin pixels. The main window is 275x116 and is NEVER
 * derived from the viewport -- see the non-negotiables in product steering.
 */

/** A rectangle inside a named sheet. */
export interface Sprite {
  sheet: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAIN_WIDTH = 275;
export const MAIN_HEIGHT = 116;
/** Height of the main window in "windowshade" (collapsed) mode. */
export const SHADE_HEIGHT = 14;
export const EQ_WIDTH = 275;
export const EQ_HEIGHT = 116;

const s = (sheet: string, x: number, y: number, w: number, h: number): Sprite =>
  ({ sheet, x, y, w, h });

/* -------------------------------------------------------------------------- */
/* Main window                                                                */
/* -------------------------------------------------------------------------- */

export const MAIN = {
  background: s('main.bmp', 0, 0, MAIN_WIDTH, MAIN_HEIGHT),
} as const;

export const TITLEBAR = {
  /** The main title bar, focused and unfocused. */
  active: s('titlebar.bmp', 27, 0, MAIN_WIDTH, 14),
  inactive: s('titlebar.bmp', 27, 15, MAIN_WIDTH, 14),
  /** Windowshade mode: the whole player collapsed to a strip. */
  shadeActive: s('titlebar.bmp', 27, 29, MAIN_WIDTH, 14),
  shadeInactive: s('titlebar.bmp', 27, 42, MAIN_WIDTH, 14),

  menu: s('titlebar.bmp', 0, 0, 9, 9),
  menuPressed: s('titlebar.bmp', 0, 9, 9, 9),
  minimise: s('titlebar.bmp', 9, 0, 9, 9),
  minimisePressed: s('titlebar.bmp', 9, 9, 9, 9),
  shade: s('titlebar.bmp', 0, 18, 9, 9),
  shadePressed: s('titlebar.bmp', 9, 18, 9, 9),
  close: s('titlebar.bmp', 18, 0, 9, 9),
  closePressed: s('titlebar.bmp', 18, 9, 9, 9),
  /** Restore-from-shade arrow, drawn in the collapsed strip. */
  unshade: s('titlebar.bmp', 0, 27, 9, 9),
  unshadePressed: s('titlebar.bmp', 9, 27, 9, 9),
} as const;

/** Transport controls. The one sheet everybody knows by heart. */
export const CBUTTONS = {
  previous: s('cbuttons.bmp', 0, 0, 23, 18),
  previousPressed: s('cbuttons.bmp', 0, 18, 23, 18),
  play: s('cbuttons.bmp', 23, 0, 23, 18),
  playPressed: s('cbuttons.bmp', 23, 18, 23, 18),
  pause: s('cbuttons.bmp', 46, 0, 23, 18),
  pausePressed: s('cbuttons.bmp', 46, 18, 23, 18),
  stop: s('cbuttons.bmp', 69, 0, 23, 18),
  stopPressed: s('cbuttons.bmp', 69, 18, 23, 18),
  next: s('cbuttons.bmp', 92, 0, 22, 18),
  nextPressed: s('cbuttons.bmp', 92, 18, 22, 18),
  eject: s('cbuttons.bmp', 114, 0, 22, 16),
  ejectPressed: s('cbuttons.bmp', 114, 16, 22, 16),
} as const;

/** Where the transport buttons sit in the main window. */
export const CBUTTON_POSITIONS = {
  previous: { x: 16, y: 88 },
  play: { x: 39, y: 88 },
  pause: { x: 62, y: 88 },
  stop: { x: 85, y: 88 },
  next: { x: 108, y: 88 },
  eject: { x: 136, y: 89 },
} as const;

/** Shuffle, repeat, and the two window toggles. */
export const SHUFREP = {
  repeatOff: s('shufrep.bmp', 0, 0, 28, 15),
  repeatOffPressed: s('shufrep.bmp', 0, 15, 28, 15),
  repeatOn: s('shufrep.bmp', 0, 30, 28, 15),
  repeatOnPressed: s('shufrep.bmp', 0, 45, 28, 15),
  shuffleOff: s('shufrep.bmp', 28, 0, 47, 15),
  shuffleOffPressed: s('shufrep.bmp', 28, 15, 47, 15),
  shuffleOn: s('shufrep.bmp', 28, 30, 47, 15),
  shuffleOnPressed: s('shufrep.bmp', 28, 45, 47, 15),
  eqOff: s('shufrep.bmp', 0, 61, 23, 12),
  eqOn: s('shufrep.bmp', 0, 73, 23, 12),
  eqOffPressed: s('shufrep.bmp', 46, 61, 23, 12),
  eqOnPressed: s('shufrep.bmp', 46, 73, 23, 12),
  plOff: s('shufrep.bmp', 23, 61, 23, 12),
  plOn: s('shufrep.bmp', 23, 73, 23, 12),
  plOffPressed: s('shufrep.bmp', 69, 61, 23, 12),
  plOnPressed: s('shufrep.bmp', 69, 73, 23, 12),
} as const;

export const SHUFREP_POSITIONS = {
  eq: { x: 219, y: 58 },
  pl: { x: 242, y: 58 },
  shuffle: { x: 164, y: 89 },
  repeat: { x: 210, y: 89 },
} as const;

/**
 * The time display. Eleven cells: digits 0-9 then a blank, used for the
 * leading digit when the track is under ten minutes.
 */
export const NUMBERS = {
  sheet: 'numbers.bmp',
  /** Fallback sheet name used by skins that shipped the extended version. */
  altSheet: 'nums_ex.bmp',
  cellWidth: 9,
  cellHeight: 13,
  /** Index 10 is the blank cell; 11, where present, is the minus sign. */
  blank: 10,
  minus: 11,
} as const;

export const NUMBER_POSITIONS = {
  minusSign: { x: 36, y: 26 },
  minutesTens: { x: 48, y: 26 },
  minutesOnes: { x: 60, y: 26 },
  secondsTens: { x: 78, y: 26 },
  secondsOnes: { x: 90, y: 26 },
} as const;

/**
 * The bitmap font.
 *
 * TEXT.BMP is a 5x6 character grid, 31 columns by 3 rows, in a fixed character
 * order that is itself part of the format. There is no font file and no
 * fallback: a character outside this set cannot be displayed, so it is mapped
 * to a space. This is why the song title display has its own personality --
 * it is a 1998 bitmap, not type.
 */
export const TEXT = {
  sheet: 'text.bmp',
  charWidth: 5,
  charHeight: 6,
  columns: 31,
  /** Row-major character order, exactly as stored. */
  charset: [
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ"@\u0000',
    '0123456789\u0000...:()-\'!_+\\/[]^&%.=$#',
    '\u00c5\u00d6\u00c4?*\u0000\u0000\u0000\u0000\u0000<>\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000',
  ],
} as const;

/** The scrolling song title region. */
export const TITLE_DISPLAY = { x: 111, y: 27, w: 155, h: 6 } as const;
/**
 * Bitrate and sample-rate readouts, in the same bitmap font.
 *
 * The bitrate slot is four characters wide, not three: a lossless source
 * reports 1411 kbps and the original's three-digit field was sized for the
 * MP3 era, when nothing exceeded 320.
 */
export const KBPS_DISPLAY = { x: 108, y: 43, w: 20, h: 6 } as const;
export const KHZ_DISPLAY = { x: 158, y: 43, w: 10, h: 6 } as const;

/** Volume and balance are 28-frame filmstrips, not continuous bars. */
export const VOLUME = {
  sheet: 'volume.bmp',
  frames: 28,
  frameWidth: 68,
  frameHeight: 13,
  thumb: s('volume.bmp', 15, 422, 14, 11),
  thumbPressed: s('volume.bmp', 0, 422, 14, 11),
  position: { x: 107, y: 57 },
  travel: 51,
} as const;

export const BALANCE = {
  sheet: 'balance.bmp',
  frames: 28,
  frameWidth: 38,
  frameHeight: 13,
  thumb: s('volume.bmp', 15, 422, 14, 11),
  thumbPressed: s('volume.bmp', 0, 422, 14, 11),
  position: { x: 177, y: 57 },
  travel: 24,
} as const;

export const POSBAR = {
  background: s('posbar.bmp', 0, 0, 248, 10),
  thumb: s('posbar.bmp', 248, 0, 29, 10),
  thumbPressed: s('posbar.bmp', 278, 0, 29, 10),
  position: { x: 16, y: 72 },
  travel: 219,
} as const;

/** Mono and stereo lamps. */
export const MONOSTER = {
  stereoOn: s('monoster.bmp', 0, 0, 29, 12),
  stereoOff: s('monoster.bmp', 0, 12, 29, 12),
  monoOn: s('monoster.bmp', 29, 0, 27, 12),
  monoOff: s('monoster.bmp', 29, 12, 27, 12),
  stereoPosition: { x: 239, y: 41 },
  monoPosition: { x: 212, y: 41 },
} as const;

/** The transport state lamp to the left of the time. */
export const PLAYPAUS = {
  play: s('playpaus.bmp', 0, 0, 9, 9),
  pause: s('playpaus.bmp', 9, 0, 9, 9),
  stop: s('playpaus.bmp', 18, 0, 9, 9),
  /** The "working" flag that sat beside the lamp while buffering. */
  busy: s('playpaus.bmp', 36, 0, 3, 9),
  idle: s('playpaus.bmp', 39, 0, 3, 9),
  position: { x: 26, y: 28 },
  flagPosition: { x: 24, y: 28 },
} as const;

/** The visualiser's hole in the main window. */
export const VIS_AREA = { x: 24, y: 43, w: 76, h: 16 } as const;

/* -------------------------------------------------------------------------- */
/* Equaliser window                                                           */
/* -------------------------------------------------------------------------- */

export const EQ = {
  background: s('eqmain.bmp', 0, 0, EQ_WIDTH, EQ_HEIGHT),
  titlebarActive: s('eqmain.bmp', 0, 134, EQ_WIDTH, 14),
  titlebarInactive: s('eqmain.bmp', 0, 149, EQ_WIDTH, 14),
  onButton: s('eqmain.bmp', 69, 119, 28, 12),
  onButtonPressed: s('eqmain.bmp', 187, 119, 28, 12),
  offButton: s('eqmain.bmp', 10, 119, 28, 12),
  offButtonPressed: s('eqmain.bmp', 128, 119, 28, 12),
  autoOn: s('eqmain.bmp', 100, 119, 32, 12),
  autoOff: s('eqmain.bmp', 42, 119, 32, 12),
  /** The slider thumb, and the 14 bands plus preamp. */
  thumb: s('eqmain.bmp', 0, 164, 11, 11),
  thumbPressed: s('eqmain.bmp', 0, 176, 11, 11),
  bandCount: 10,
  bandX: 78,
  bandSpacing: 18,
  bandY: 38,
  bandTravel: 50,
  preampX: 21,
  preampY: 38,
} as const;

/**
 * The ten band centre frequencies, in hertz, exactly as labelled on the
 * original window. They are not a smooth octave series -- they are what was
 * printed on the glass, and a resurrection that silently "corrects" them to a
 * tidy series is no longer the same device.
 */
export const EQ_BANDS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000] as const;

/* -------------------------------------------------------------------------- */
/* Playlist window                                                            */
/* -------------------------------------------------------------------------- */

export const PLEDIT = {
  topLeft: s('pledit.bmp', 0, 0, 25, 20),
  topTile: s('pledit.bmp', 26, 0, 100, 20),
  topRight: s('pledit.bmp', 153, 0, 25, 20),
  titleBar: s('pledit.bmp', 26, 21, 100, 20),
  leftTile: s('pledit.bmp', 0, 42, 12, 29),
  rightTile: s('pledit.bmp', 31, 42, 20, 29),
  bottomLeft: s('pledit.bmp', 0, 72, 125, 38),
  bottomRight: s('pledit.bmp', 126, 72, 150, 38),
  bottomTile: s('pledit.bmp', 179, 0, 25, 38),
  scrollThumb: s('pledit.bmp', 52, 53, 8, 18),
  /** Row height for playlist entries, in the bitmap font. */
  rowHeight: 13,
} as const;

/**
 * Sheets a skin may legitimately omit. Winamp fell back to the default skin
 * per-sheet rather than per-skin, which is why half-finished skins from 2001
 * still work: they inherit whatever they did not draw. We do the same, which
 * is the single most important compatibility behaviour in the loader.
 */
export const OPTIONAL_SHEETS = [
  'titlebar.bmp', 'cbuttons.bmp', 'shufrep.bmp', 'numbers.bmp', 'nums_ex.bmp',
  'text.bmp', 'volume.bmp', 'balance.bmp', 'posbar.bmp', 'monoster.bmp',
  'playpaus.bmp', 'eqmain.bmp', 'pledit.bmp', 'eq_ex.bmp',
] as const;

/** Every sheet the renderer may ask for. */
export const ALL_SHEETS = ['main.bmp', ...OPTIONAL_SHEETS] as const;
