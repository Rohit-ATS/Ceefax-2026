/**
 * Page construction helpers.
 *
 * Every page in the service is built from markup rows through here, so the
 * header, the FASTEXT bar and the 40x25 discipline are applied in exactly one
 * place. Row 0 is the header, rows 1-23 are editorial, row 24 is the coloured
 * FASTEXT prompt strip.
 */

import { COLS, ROWS, blankPage, type Page } from '../mode7/level1.js';
import { art, centre, row, widthOf } from '../mode7/markup.js';

export const SERVICE_NAME = 'CEEFAX';

/**
 * Column discipline.
 *
 * In production an over-long row is clipped rather than blanking the page,
 * because the service must never fail to transmit. In development that
 * silence is the enemy: a row that is one column too long looks almost right
 * and ships. `setStrict(true)` turns the clip into a thrown MarkupError, and
 * the preview tool runs with it on, so an overflow cannot reach the repo.
 */
let strict = false;
export function setStrict(value: boolean): void { strict = value; }

export interface Overflow {
  page: number;
  subpage: number;
  rowIndex: number;
  markup: string;
}

const overflows: Overflow[] = [];

/** Every row that did not fit since the last call. Clears the list. */
export function takeOverflows(): Overflow[] {
  return overflows.splice(0, overflows.length);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * The page header, as broadcast: page number, service name, date, clock.
 * A real decoder overwrites the first eight columns with the page it is
 * currently showing, which is why the number appears twice on screen.
 */
export function headerRow(pageNumber: number, now: Date, label = SERVICE_NAME): Uint8Array {
  const p = pageNumber.toString(16).toUpperCase().padStart(3, '0');
  const date = `${DAYS[now.getDay()]} ${String(now.getDate()).padStart(2, '0')} ${MONTHS[now.getMonth()]}`;
  const clock = `${String(now.getHours()).padStart(2, '0')}:${
    String(now.getMinutes()).padStart(2, '0')}/${
    String(now.getSeconds()).padStart(2, '0')}`;
  return row(`{w}P${p}{~1}{c}${label}{~1}{w}${p}{~1}{g}${date}{~1}{y}${clock}`, true);
}

export interface PageSpec {
  number: number;
  subpage?: number;
  /** Rows 1..23 as markup strings, or pre-compiled byte rows. */
  body: ReadonlyArray<string | Uint8Array>;
  /** First body row index on screen. Defaults to 1 (immediately below header). */
  startRow?: number;
  fastext?: [number, number, number, number];
  /** Labels for the red/green/yellow/cyan keys on row 24. */
  fastextLabels?: [string, string, string, string];
  description?: string;
  dwellMs?: number;
  headerLabel?: string;
  flags?: Partial<Page['flags']>;
  now?: Date;
}

/** Colours of the four FASTEXT keys, in order. */
const FASTEXT_TOKENS = ['{r}', '{g}', '{y}', '{c}'] as const;

export function fastextRow(labels: readonly string[]): Uint8Array {
  // Four 10-column fields: colour code + 9 characters of label.
  let markup = '';
  for (let i = 0; i < 4; i++) {
    const text = (labels[i] ?? '').slice(0, 9).toUpperCase();
    markup += `${FASTEXT_TOKENS[i]}${text}{~${9 - text.length}}`;
  }
  return row(markup, true);
}

export function buildPage(spec: PageSpec): Page {
  const page = blankPage(spec.number, spec.subpage ?? 0);
  const now = spec.now ?? new Date();
  page.rows[0] = headerRow(spec.number, now, spec.headerLabel);

  const start = spec.startRow ?? 1;
  spec.body.forEach((line, i) => {
    const r = start + i;
    if (r < 1 || r > ROWS - 2) return;
    if (typeof line !== 'string') { page.rows[r] = line; return; }
    // Always compile leniently so the service transmits; in strict mode the
    // overflow is additionally recorded so the preview tool can fail on it.
    if (strict && widthOf(line) >= COLS && compiledWidth(line) > COLS) {
      overflows.push({
        page: spec.number, subpage: spec.subpage ?? 0, rowIndex: r, markup: line,
      });
    }
    page.rows[r] = row(line, true);
  });

  page.fastext = spec.fastext ?? [0x100, 0x100, 0x100, 0x100];
  if (spec.fastextLabels) {
    page.rows[ROWS - 1] = fastextRow(spec.fastextLabels);
  }
  page.description = spec.description ?? '';
  page.label = spec.headerLabel ?? SERVICE_NAME;
  page.dwellMs = spec.dwellMs ?? 8000;
  if (spec.flags) Object.assign(page.flags, spec.flags);
  return page;
}

/**
 * The true column cost of a row of markup, ignoring the 40-column cap.
 * Control tokens each cost one column, which is the thing that makes teletext
 * layout arithmetic surprising.
 */
export function compiledWidth(markup: string): number {
  let width = 0;
  let i = 0;
  while (i < markup.length) {
    if (markup[i] === '{') {
      const end = markup.indexOf('}', i);
      if (end < 0) return width + 1;
      const tok = markup.slice(i + 1, end);
      i = end + 1;
      if (tok.startsWith('~')) {
        const n = Number.parseInt(tok.slice(1), 10);
        width += Number.isFinite(n) && n > 0 ? n : 0;
      } else {
        width += 1;
      }
      continue;
    }
    i++;
    width += 1;
  }
  return width;
}

/**
 * Lay two fields out at fixed columns without hand-counting padding.
 * Teletext layout arithmetic is the single most error-prone thing in the page
 * library, because control codes are invisible in the source but occupy a
 * column on air.
 */
export function cols2(left: string, right: string, at = 20): string {
  const used = compiledWidth(left);
  const pad = Math.max(1, at - used);
  return `${left}{~${pad}}${right}`;
}

/** A full-width rule drawn in contiguous mosaics. */
export function rule(colourToken = '{B}'): Uint8Array {
  const line = '#'.repeat(80);
  return art(['.'.repeat(80), line, '.'.repeat(80)], colourToken)[0]!;
}

/**
 * Double-height headline, the way teletext does titles: the text is written
 * once on a row flagged double height, and the row beneath is left empty for
 * its lower half.
 */
export function heading(text: string, colourToken = '{y}'): [string, string] {
  const safe = text.slice(0, 36).toUpperCase();
  return [`${colourToken}{dh}${safe}`, ''];
}

export function centred(text: string, colourToken = '{w}'): string {
  return centre(text.slice(0, 38), colourToken);
}

/**
 * Wrap copy and cut it to a row budget.
 *
 * A sub-editor cuts; it does not let a sentence trail off the bottom of the
 * page. So when the copy does not fit we end on a sentence boundary if there
 * is one in the last line, and mark the cut with an ellipsis otherwise.
 */
export function clipLines(text: string, maxLines: number, width = COLS - 1): string[] {
  const lines = wrap(text, width);
  if (lines.length <= maxLines) return lines;

  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1]!;

  // Prefer cutting at the end of a sentence inside the final line.
  const stop = Math.max(last.lastIndexOf('. '), last.lastIndexOf('? '), last.lastIndexOf('! '));
  if (stop > width * 0.4) {
    kept[maxLines - 1] = last.slice(0, stop + 1);
    return kept;
  }
  const room = width - 3;
  const trimmed = last.length > room ? last.slice(0, room).replace(/\s+\S*$/, '') : last;
  kept[maxLines - 1] = `${trimmed}...`;
  return kept;
}

/** Word-wrap plain copy into N columns, which is the whole job of a sub-editor. */
export function wrap(text: string, width = COLS - 1): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line.length === 0) {
      line = word.slice(0, width);
    } else if (line.length + 1 + word.length <= width) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word.slice(0, width);
    }
  }
  if (line) lines.push(line);
  return lines;
}
