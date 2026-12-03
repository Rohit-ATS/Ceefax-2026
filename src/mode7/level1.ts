/**
 * Teletext Level 1 presentation, per ETS 300 706.
 * ----------------------------------------------------------------------------
 * A teletext row is 40 bytes. There are no escape sequences and no out-of-band
 * styling: attributes are *spacing* control codes that occupy a visible cell
 * and change the state of the rest of the row. That constraint is the whole
 * character of the medium -- every colour change costs you a column, which is
 * why real Ceefax pages look the way they do.
 *
 * Most teletext tributes fake this with HTML spans. We implement the actual
 * state machine, including the two rules nearly everyone skips:
 *
 *   1. set-at vs set-after. Some codes affect the cell they occupy, others
 *      only take effect from the next cell. Getting this wrong shifts every
 *      colour boundary by one column.
 *   2. hold mosaic. While held, a control code displays the *previous mosaic*
 *      instead of a blank -- the trick that let broadcasters draw contiguous
 *      multi-colour block graphics without gaps punched through them.
 */

export const COLS = 40;
export const ROWS = 25;

/** The seven-plus-black teletext palette. Fully saturated, by design. */
export const PALETTE: readonly string[] = [
  '#000000', // 0 black
  '#ff0000', // 1 red
  '#00ff00', // 2 green
  '#ffff00', // 3 yellow
  '#0000ff', // 4 blue
  '#ff00ff', // 5 magenta
  '#00ffff', // 6 cyan
  '#ffffff', // 7 white
];

export const Colour = {
  Black: 0, Red: 1, Green: 2, Yellow: 3,
  Blue: 4, Magenta: 5, Cyan: 6, White: 7,
} as const;

export const Ctrl = {
  AlphaBlack: 0x00, AlphaRed: 0x01, AlphaGreen: 0x02, AlphaYellow: 0x03,
  AlphaBlue: 0x04, AlphaMagenta: 0x05, AlphaCyan: 0x06, AlphaWhite: 0x07,
  Flash: 0x08, Steady: 0x09,
  EndBox: 0x0a, StartBox: 0x0b,
  NormalSize: 0x0c, DoubleHeight: 0x0d, DoubleWidth: 0x0e, DoubleSize: 0x0f,
  MosaicBlack: 0x10, MosaicRed: 0x11, MosaicGreen: 0x12, MosaicYellow: 0x13,
  MosaicBlue: 0x14, MosaicMagenta: 0x15, MosaicCyan: 0x16, MosaicWhite: 0x17,
  Conceal: 0x18,
  ContiguousMosaic: 0x19, SeparatedMosaic: 0x1a,
  Esc: 0x1b,
  BlackBackground: 0x1c, NewBackground: 0x1d,
  HoldMosaic: 0x1e, ReleaseMosaic: 0x1f,
} as const;

export interface Cell {
  /** Code point actually displayed in this cell (control codes become 0x20). */
  code: number;
  fg: number;
  bg: number;
  mosaic: boolean;
  separated: boolean;
  /** True on the upper half of a double-height run. */
  doubleHeight: boolean;
  flash: boolean;
  conceal: boolean;
  /** True if this cell is inside a boxed region (used by subtitle pages). */
  boxed: boolean;
  /** True if the byte was a spacing attribute rather than printable content. */
  isControl: boolean;
}

interface RowState {
  fg: number;
  bg: number;
  mosaic: boolean;
  separated: boolean;
  doubleHeight: boolean;
  flash: boolean;
  conceal: boolean;
  hold: boolean;
  boxed: boolean;
  heldChar: number;
  heldSeparated: boolean;
}

function freshRow(): RowState {
  return {
    fg: Colour.White, bg: Colour.Black,
    mosaic: false, separated: false,
    doubleHeight: false, flash: false, conceal: false,
    hold: false, boxed: false,
    heldChar: 0x20, heldSeparated: false,
  };
}

const blank = (s: RowState, code: number, isControl: boolean): Cell => ({
  code,
  fg: s.fg, bg: s.bg,
  mosaic: s.mosaic, separated: s.separated,
  doubleHeight: s.doubleHeight, flash: s.flash, conceal: s.conceal,
  boxed: s.boxed, isControl,
});

/**
 * Run the Level 1 state machine across one 40-byte row.
 *
 * Returns exactly COLS cells, always -- short input is space-padded and long
 * input truncated, because a teletext row physically cannot be another length.
 */
export function resolveRow(bytes: ArrayLike<number>): Cell[] {
  const s = freshRow();
  const out: Cell[] = [];

  for (let i = 0; i < COLS; i++) {
    const byte = (i < bytes.length ? bytes[i]! : 0x20) & 0x7f;

    if (byte >= 0x20) {
      // Printable. In mosaic mode, 0x20..0x3f and 0x60..0x7f are block
      // graphics; 0x40..0x5f stay alphanumeric even in mosaic mode.
      const isBlock = s.mosaic && !(byte >= 0x40 && byte <= 0x5f);
      if (isBlock) {
        s.heldChar = byte;
        s.heldSeparated = s.separated;
      }
      out.push({ ...blank(s, byte, false), mosaic: isBlock });
      continue;
    }

    // --- Spacing attribute. ------------------------------------------------
    // The cell it occupies shows either a blank in the current background, or
    // the held mosaic if hold is active.
    const showHeld = s.hold && s.mosaic;
    const displayCode = showHeld ? s.heldChar : 0x20;

    // Set-at codes mutate state *before* the occupied cell is emitted.
    switch (byte) {
      case Ctrl.Steady: s.flash = false; break;
      case Ctrl.NormalSize: s.doubleHeight = false; break;
      case Ctrl.Conceal: s.conceal = true; break;
      case Ctrl.ContiguousMosaic: s.separated = false; break;
      case Ctrl.SeparatedMosaic: s.separated = true; break;
      case Ctrl.BlackBackground: s.bg = Colour.Black; break;
      case Ctrl.NewBackground: s.bg = s.fg; break;
      case Ctrl.HoldMosaic: s.hold = true; break;
      default: break;
    }

    const cell: Cell = {
      ...blank(s, displayCode, true),
      mosaic: showHeld,
      separated: showHeld ? s.heldSeparated : s.separated,
    };
    out.push(cell);

    // Set-after codes take effect from the next cell onwards.
    if (byte <= Ctrl.AlphaWhite) {
      s.fg = byte & 0x07;
      if (s.mosaic) { s.heldChar = 0x20; s.heldSeparated = false; }
      s.mosaic = false;
      s.conceal = false;
    } else if (byte >= Ctrl.MosaicBlack && byte <= Ctrl.MosaicWhite) {
      s.fg = byte & 0x07;
      if (!s.mosaic) { s.heldChar = 0x20; s.heldSeparated = false; }
      s.mosaic = true;
      s.conceal = false;
    } else {
      switch (byte) {
        case Ctrl.Flash: s.flash = true; break;
        case Ctrl.EndBox: s.boxed = false; break;
        case Ctrl.StartBox: s.boxed = true; break;
        case Ctrl.DoubleHeight:
        case Ctrl.DoubleSize: s.doubleHeight = true; break;
        case Ctrl.ReleaseMosaic: s.hold = false; break;
        default: break;
      }
    }
  }
  return out;
}

/** A decoded page: 25 rows of resolved cells, plus its identity. */
export interface Page {
  /** Magazine-and-page, e.g. 0x101 for page 101. */
  number: number;
  subpage: number;
  /** 25 rows x 40 bytes of raw teletext, row 0 being the header. */
  rows: Uint8Array[];
  /** Red / green / yellow / cyan FASTEXT targets, as decimal page numbers. */
  fastext: [number, number, number, number];
  /** Control bits from the page header. */
  flags: {
    newsflash: boolean;
    subtitle: boolean;
    suppressHeader: boolean;
    inhibitDisplay: boolean;
    magazineSerial: boolean;
  };
  /** Free-text label used in listings and by the accessibility layer. */
  description: string;
  /**
   * Service name shown in the header. Carried on the page because the header
   * is regenerated every frame for the clock, and magazine 6 deliberately
   * corrupts its own name.
   */
  label?: string;
  /** Milliseconds this page should hold on screen in the carousel. */
  dwellMs: number;
}

export function emptyRows(): Uint8Array[] {
  return Array.from({ length: ROWS }, () => new Uint8Array(COLS).fill(0x20));
}

export function blankPage(number: number, subpage = 0): Page {
  return {
    number, subpage,
    rows: emptyRows(),
    fastext: [0x100, 0x100, 0x100, 0x100],
    flags: {
      newsflash: false, subtitle: false, suppressHeader: false,
      inhibitDisplay: false, magazineSerial: false,
    },
    description: '',
    dwellMs: 7000,
  };
}

/**
 * Resolve a whole page, handling the one piece of cross-row state in Level 1:
 * double height. A double-height run on row N borrows row N+1 to draw its
 * lower half, and any content sitting on row N+1 under that run is not
 * displayed at all.
 */
export interface ResolvedPage {
  /** 25 rows of 40 cells. */
  grid: Cell[][];
  /** For each row, which columns are the lower half of a double-height run. */
  lowerHalf: boolean[][];
}

export function resolvePage(page: Page): ResolvedPage {
  const grid = page.rows.map((r) => resolveRow(r));
  const lowerHalf: boolean[][] = grid.map(() => new Array(COLS).fill(false));

  for (let r = 0; r < grid.length - 1; r++) {
    const row = grid[r]!;
    if (!row.some((c) => c.doubleHeight)) continue;
    for (let c = 0; c < COLS; c++) {
      if (row[c]!.doubleHeight) lowerHalf[r + 1]![c] = true;
    }
    // A row consumed as the lower half cannot itself start a new run.
    for (const cell of grid[r + 1]!) cell.doubleHeight = false;
    r++; // skip the consumed row
  }
  return { grid, lowerHalf };
}

/** Convert a page number like 0x101 to its displayed decimal form "101". */
export function pageLabel(number: number): string {
  return number.toString(16).toUpperCase().padStart(3, '0');
}

/** Parse "101" / "1F2" into a page number, or null if it is not a page. */
export function parsePageNumber(text: string): number | null {
  if (!/^[0-9A-Fa-f]{3}$/.test(text)) return null;
  const n = parseInt(text, 16);
  const magazine = n >> 8;
  if (magazine < 1 || magazine > 8) return null;
  return n;
}
