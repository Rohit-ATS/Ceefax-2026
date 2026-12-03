/**
 * Pages built from live data.
 *
 * These builders run in two places: in the Worker, where an agent has first
 * sub-edited the copy, and in the client as the deterministic fallback. They
 * are therefore pure functions of the feed payload with no I/O, and the
 * fallback they produce has to be good enough to ship unattended -- that is a
 * requirement, not an aspiration (see newsroom-agents R3.3).
 */

import { COLS, type Page } from '../mode7/level1.js';
import { art, bar, row } from '../mode7/markup.js';
import { buildPage, clipLines, heading, rule, wrap } from './common.js';

// ---------------------------------------------------------------------------
// Feed payload
// ---------------------------------------------------------------------------

export interface Story {
  title: string;
  source: string;
  summary?: string;
  /** Pre-typeset markup rows, when an agent has sub-edited this story. */
  rows?: string[];
}

export interface Quote {
  name: string;
  value: number;
  changePct: number;
}

export interface Observation {
  place: string;
  tempC: number;
  /** WMO weather code from Open-Meteo. */
  code: number;
  windKph: number;
}

export interface Quake {
  mag: number;
  place: string;
  lat: number;
  lon: number;
  /** Minutes ago. */
  age: number;
}

export interface ServiceData {
  headlines: Story[];
  tech: Story[];
  markets: Quote[];
  crypto: Quote[];
  weather: Observation[];
  quakes: Quake[];
  iss?: { lat: number; lon: number; crew: number };
  /** ISO timestamp of generation, shown on the pages. */
  generated: string;
  /** True when a model sub-edited any of this. Shown on page 101. */
  subEdited: boolean;
}

// ---------------------------------------------------------------------------
// A coarse equirectangular world map, as a data table rather than 27 lines of
// hand-typed characters -- so it is reviewable, and so coastlines can be
// corrected by editing a longitude instead of counting columns.
//
// Each entry is a row of the 80x27 mosaic bitmap (x = 4.5 degrees of
// longitude, y = 6.67 degrees of latitude) and the longitude spans of land in
// it. The map is deliberately crude: at 2x3 sixels per cell there are 80x75
// pixels for the whole planet.
// ---------------------------------------------------------------------------

const WORLD: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [],                                                        // 86.7N
  [[-45, -18]],                                              // 80.0N Greenland
  [[-128, -68], [-48, -20], [58, 180]],                      // 73.3N
  [[-165, -58], [-50, -24], [8, 180]],                       // 66.7N
  [[-136, -54], [-50, -38], [-6, 180]],                      // 60.0N
  [[-126, -54], [-9, 2], [4, 180]],                          // 53.3N
  [[-125, -69], [-2, 148]],                                  // 46.7N
  [[-122, -72], [-9, 145]],                                  // 40.0N
  [[-119, -77], [-11, 141]],                                 // 33.3N
  [[-111, -97], [-83, -80], [-16, 122]],                      // 26.7N
  [[-106, -87], [-18, 48], [68, 112]],                        // 20.0N
  [[-93, -82], [-18, 47], [72, 121]],                         // 13.3N
  [[-79, -49], [-11, 46], [94, 131]],                         // 6.7N
  [[-81, -44], [7, 43], [99, 136]],                           // 0.0
  [[-79, -34], [9, 41], [100, 141]],                          // 6.7S
  [[-76, -37], [11, 41]],                                     // 13.3S
  [[-73, -39], [12, 37], [112, 154]],                         // 20.0S
  [[-71, -47], [14, 34], [113, 154]],                         // 26.7S
  [[-73, -52], [16, 29], [114, 151]],                         // 33.3S
  [[-74, -61], [165, 179]],                                   // 40.0S
  [[-76, -66], [165, 173]],                                   // 46.7S
  [[-75, -67]],                                               // 53.3S
  [],                                                         // 60.0S
  [],                                                         // 66.7S
];

/*
 * Antarctica is deliberately absent. Circumpolar land fills the bottom band
 * edge to edge, and at this resolution a full-width row of solid mosaics
 * reads as a rule, not as a continent -- it made the map look like it had a
 * border. The map covers 90N to 70S, which is where the seismology is.
 */

const MAP_W = 80;
/** Rows actually drawn: 24, which is exactly eight teletext rows. */
const MAP_H = WORLD.length;
/**
 * Latitude bands the table was laid out on. The table stops at 70S, but the
 * projection still has to be the full 180 degrees or every coastline would
 * stretch southwards.
 */
const MAP_BANDS = 27;

const lonToX = (lon: number): number =>
  Math.round(((lon + 180) / 360) * (MAP_W - 1));
const latToY = (lat: number): number => {
  const y = Math.round(((90 - lat) / 180) * (MAP_BANDS - 1));
  return Math.max(0, Math.min(MAP_H - 1, y));
};

/**
 * Rasterise the world map, then plot markers on it. Markers are drawn into the
 * same bitmap as the coastlines, so a marker in the sea and a marker on land
 * are the same kind of pixel -- the map is one image, not layers.
 */
export function worldMap(markers: ReadonlyArray<{ lat: number; lon: number }>): string[] {
  const grid: string[][] = WORLD.map((spans) => {
    const line = new Array<string>(MAP_W).fill('.');
    for (const [a, b] of spans) {
      const x0 = lonToX(a);
      const x1 = lonToX(b);
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) line[x] = '#';
    }
    return line;
  });

  /*
   * Markers are drawn by inverting, not by setting.
   *
   * A teletext row carries one mosaic colour, and changing it mid-row costs a
   * column, which would shift every coastline east of the marker. So a marker
   * in the ocean is a cross of land, and a marker on land is a cross-shaped
   * hole punched out of it. Both read instantly, and the map stays in
   * register.
   */
  for (const m of markers) {
    const x = lonToX(m.lon);
    const y = latToY(m.lat);
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const px = x + dx;
      const py = y + dy;
      if (px < 0 || px >= MAP_W || py < 0 || py >= MAP_H) continue;
      grid[py]![px] = grid[py]![px] === '#' ? '.' : '#';
    }
  }
  // Pad to a multiple of 3 so it compiles to whole teletext rows.
  const lines = grid.map((l) => l.join(''));
  while (lines.length % 3 !== 0) lines.push('.'.repeat(MAP_W));
  return lines;
}

// ---------------------------------------------------------------------------
// WMO weather codes -> a short teletext-safe description
// ---------------------------------------------------------------------------

function weatherWord(code: number): string {
  if (code === 0) return 'CLEAR';
  if (code <= 2) return 'SUNNY';
  if (code === 3) return 'CLOUDY';
  if (code <= 48) return 'FOG';
  if (code <= 57) return 'DRIZZLE';
  if (code <= 67) return 'RAIN';
  if (code <= 77) return 'SNOW';
  if (code <= 82) return 'SHOWERS';
  if (code <= 86) return 'SLEET';
  return 'STORM';
}

function weatherColour(code: number): string {
  if (code <= 2) return '{y}';
  if (code === 3) return '{w}';
  if (code <= 48) return '{c}';
  if (code <= 67) return '{c}';
  if (code <= 77) return '{w}';
  if (code <= 86) return '{c}';
  return '{r}';
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

/** P101 — news headlines. Three stories, as a bulletin page did. */
export function headlinesPage(data: ServiceData, now: Date): Page {
  const body: Array<string | Uint8Array> = [];
  body.push(...heading('NEWS HEADLINES', '{y}'));
  body.push(rule('{B}'));

  const stories = data.headlines.slice(0, 3);
  if (stories.length === 0) {
    body.push('{w}No stories received this cycle.');
    body.push('{g}The carousel continues.');
  }

  stories.forEach((story, i) => {
    if (story.rows && story.rows.length > 0) {
      // An agent has already sub-edited this story to the grid.
      body.push(...story.rows.slice(0, 5));
    } else {
      const lines = clipLines(story.title, 3, 37);
      body.push(`{c}${String(i + 1)}{w} ${lines[0] ?? ''}`.slice(0, 120));
      for (const line of lines.slice(1)) body.push(`{w}  ${line}`);
      if (story.source) body.push(`{g}  ${story.source.slice(0, 34)}`);
    }
    if (i < stories.length - 1) body.push('');
  });

  while (body.length < 19) body.push('');
  body.push(rule('{B}'));
  body.push(
    '{g}102{w} TECH{~2}{g}201{w} MARKETS{~2}{g}301{w} WEATHER',
  );

  return buildPage({
    number: 0x101,
    now,
    description: 'News headlines',
    dwellMs: 10000,
    body,
    fastext: [0x102, 0x201, 0x301, 0x100],
    fastextLabels: ['MORE', 'MARKETS', 'WEATHER', 'INDEX'],
  });
}

/** P102 — technology, one story per subpage with room to breathe. */
export function techPages(data: ServiceData, now: Date): Page[] {
  const stories = data.tech.slice(0, 4);
  if (stories.length === 0) {
    return [buildPage({
      number: 0x102,
      now,
      description: 'Technology',
      body: [...heading('TECHNOLOGY', '{y}'), rule('{B}'), '{w}No stories this cycle.'],
      fastext: [0x101, 0x201, 0x301, 0x100],
      fastextLabels: ['NEWS', 'MARKETS', 'WEATHER', 'INDEX'],
    })];
  }

  return stories.map((story, i) => {
    const body: Array<string | Uint8Array> = [];
    body.push(...heading('TECHNOLOGY', '{y}'));
    body.push(rule('{B}'));
    if (story.rows && story.rows.length > 0) {
      body.push(...story.rows.slice(0, 16));
    } else {
      for (const line of clipLines(story.title.toUpperCase(), 3, 38)) {
        body.push(`{c}${line}`);
      }
      body.push('');
      for (const line of clipLines(story.summary ?? '', 10, 38)) {
        body.push(`{w}${line}`);
      }
    }
    while (body.length < 19) body.push('');
    body.push(rule('{B}'));
    body.push(`{g}${story.source.slice(0, 24)}{~2}{c}${i + 1}/${stories.length}`);
    return buildPage({
      number: 0x102,
      subpage: i + 1,
      now,
      description: `Technology ${i + 1}`,
      dwellMs: 11000,
      body,
      fastext: [0x101, 0x201, 0x301, 0x100],
      fastextLabels: ['NEWS', 'MARKETS', 'WEATHER', 'INDEX'],
    });
  });
}

/** Shared renderer for a quote table with mosaic bars. */
function quotePage(
  pageNumber: number, title: string, quotes: readonly Quote[],
  source: string, now: Date, fastext: [number, number, number, number],
  labels: [string, string, string, string],
): Page {
  const body: Array<string | Uint8Array> = [];
  body.push(...heading(title, '{y}'));
  body.push(rule('{B}'));
  body.push('{c}NAME{~10}VALUE{~7}CHANGE');

  const maxAbs = Math.max(0.5, ...quotes.map((q) => Math.abs(q.changePct)));

  for (const q of quotes.slice(0, 7)) {
    const name = q.name.slice(0, 13).toUpperCase().padEnd(13, ' ');
    const value = formatValue(q.value).padStart(10, ' ');
    const up = q.changePct >= 0;
    const sign = up ? '+' : '-';
    const pct = `${sign}${Math.abs(q.changePct).toFixed(2)}%`.padStart(8, ' ');
    body.push(`{w}${name}{c}${value}${up ? '{g}' : '{r}'}${pct}`);
    body.push(bar(Math.abs(q.changePct) / maxAbs, 17, up ? '{G}' : '{R}'));
  }

  while (body.length < 19) body.push('');
  body.push(rule('{B}'));
  body.push(`{g}${source.slice(0, 38)}`);

  return buildPage({
    number: pageNumber,
    now,
    description: title,
    dwellMs: 10000,
    body,
    fastext,
    fastextLabels: labels,
  });
}

function formatValue(n: number): string {
  if (Math.abs(n) >= 1000) return n.toLocaleString('en-GB', { maximumFractionDigits: 0 });
  if (Math.abs(n) >= 1) return n.toFixed(2);
  return n.toPrecision(3);
}

export function marketsPage(data: ServiceData, now: Date): Page {
  return quotePage(
    0x201, 'MARKETS', data.markets, 'Source: exchangerate.host',
    now, [0x202, 0x101, 0x301, 0x100], ['CRYPTO', 'NEWS', 'WEATHER', 'INDEX'],
  );
}

export function cryptoPage(data: ServiceData, now: Date): Page {
  return quotePage(
    0x202, 'DIGITAL ASSETS', data.crypto, 'Source: CoinGecko',
    now, [0x201, 0x101, 0x301, 0x100], ['MARKETS', 'NEWS', 'WEATHER', 'INDEX'],
  );
}

/** P301 — the weather table, in the Ceefax city-list style. */
export function weatherPage(data: ServiceData, now: Date): Page {
  const body: Array<string | Uint8Array> = [];
  body.push(...heading('WEATHER', '{y}'));
  body.push(rule('{B}'));
  body.push('{c}CITY{~12}TEMP{~3}COND{~5}WIND');

  for (const o of data.weather.slice(0, 14)) {
    const place = o.place.slice(0, 15).toUpperCase().padEnd(15, ' ');
    const temp = `${o.tempC > 0 ? '+' : ''}${Math.round(o.tempC)}C`.padStart(5, ' ');
    const cond = weatherWord(o.code).padEnd(8, ' ');
    const wind = `${Math.round(o.windKph)}`.padStart(3, ' ');
    body.push(`{w}${place}{c}${temp}${weatherColour(o.code)}${cond}{w}${wind}`);
  }

  while (body.length < 19) body.push('');
  body.push(rule('{B}'));
  body.push('{g}Source: Open-Meteo{~6}{c}302 MAP');

  return buildPage({
    number: 0x301,
    now,
    description: 'Weather',
    dwellMs: 11000,
    body,
    fastext: [0x302, 0x101, 0x201, 0x100],
    fastextLabels: ['MAP', 'NEWS', 'MARKETS', 'INDEX'],
  });
}

/**
 * P302 — the world monitor: real earthquake epicentres from the last 24 hours,
 * plotted on block mosaics. This is the page that could not have existed in
 * 1983 and could not look like this in 2026.
 */
export function worldPage(data: ServiceData, now: Date): Page {
  const markers = data.quakes.slice(0, 18).map((q) => ({ lat: q.lat, lon: q.lon }));
  if (data.iss) markers.push({ lat: data.iss.lat, lon: data.iss.lon });

  const mapRows = art(worldMap(markers), '{G}');
  const body: Array<string | Uint8Array> = [];
  body.push('{y}{dh}WORLD MONITOR', '');
  body.push(...mapRows);

  const worst = [...data.quakes].sort((a, b) => b.mag - a.mag).slice(0, 4);
  body.push(`{c}SEISMIC EVENTS, LAST 24H{~4}{w}${String(data.quakes.length).padStart(3, ' ')}`);
  for (const q of worst) {
    const mag = q.mag.toFixed(1);
    // Two control cells in every branch, so the magnitudes stay in a column.
    const colour = q.mag >= 6 ? '{fl}{r}' : q.mag >= 5 ? '{st}{r}' : '{st}{y}';
    const place = q.place.slice(0, 26).toUpperCase();
    body.push(`${colour}M${mag}{w} ${place}`);
  }
  if (data.iss) {
    body.push(`{m}ISS{w} ${data.iss.lat.toFixed(1)} ${data.iss.lon.toFixed(1)}{~2}{c}CREW ${data.iss.crew}`);
  }

  while (body.length < 19) body.push('');
  body.push(rule('{B}'));
  body.push('{g}Source: USGS, Open Notify');

  return buildPage({
    number: 0x302,
    now,
    description: 'World monitor',
    dwellMs: 13000,
    body,
    fastext: [0x301, 0x501, 0x101, 0x100],
    fastextLabels: ['WEATHER', 'SPACE', 'NEWS', 'INDEX'],
  });
}

/** P501 — space. */
export function spacePage(data: ServiceData, now: Date): Page {
  const body: Array<string | Uint8Array> = [];
  body.push(...heading('SPACE', '{y}'));
  body.push(rule('{B}'));

  if (data.iss) {
    body.push('{c}INTERNATIONAL SPACE STATION');
    body.push('');
    body.push(`{w}LATITUDE{~8}{c}${data.iss.lat.toFixed(4).padStart(10, ' ')}`);
    body.push(`{w}LONGITUDE{~7}{c}${data.iss.lon.toFixed(4).padStart(10, ' ')}`);
    body.push(`{w}CREW ABOARD{~5}{c}${String(data.iss.crew).padStart(10, ' ')}`);
    body.push(`{w}ALTITUDE{~8}{c}${'408 km'.padStart(10, ' ')}`);
    body.push(`{w}SPEED{~11}{c}${'27 600 kph'.padStart(10, ' ')}`);
    body.push('');
    const mapRows = art(worldMap([{ lat: data.iss.lat, lon: data.iss.lon }]), '{B}');
    body.push(...mapRows.slice(1, 7));
  } else {
    body.push('{w}Tracking data unavailable this cycle.');
  }

  while (body.length < 19) body.push('');
  body.push(rule('{B}'));
  body.push('{g}Source: Open Notify');

  return buildPage({
    number: 0x501,
    now,
    description: 'Space',
    dwellMs: 11000,
    body,
    fastext: [0x302, 0x101, 0x401, 0x100],
    fastextLabels: ['WORLD', 'NEWS', 'ORACLE', 'INDEX'],
  });
}

/**
 * P401 — the Oracle. A conversational page, which teletext never had and
 * arguably should have: you type a question on the keypad and wait for the
 * answer to come round in the carousel like any other page.
 */
export function oraclePage(
  now: Date,
  state: { question?: string; answerRows?: string[]; thinking?: boolean },
): Page {
  const body: Array<string | Uint8Array> = [];
  body.push('{m}{dh}THE ORACLE', '');
  body.push(rule('{M}'));

  if (!state.question) {
    body.push('{w}Ask the carousel a question.');
    body.push('');
    body.push('{c}Press {y}ASK{c} and type. The answer is');
    body.push('{c}composed into teletext and transmitted');
    body.push('{c}on this page like any other.');
    body.push('');
    body.push('{g}The Oracle answers in at most fourteen');
    body.push('{g}rows of forty columns. It has to cut.');
    body.push('');
    body.push('{y}TRY{w} what happened to Ceefax');
    body.push('{y}TRY{w} explain hold mosaic');
    body.push('{y}TRY{w} why is teletext accessible');
  } else {
    for (const line of wrap(state.question, 36).slice(0, 2)) {
      body.push(`{y}> ${line}`);
    }
    body.push('');
    if (state.thinking) {
      body.push('{c}{fl}COMPOSING{st}{c} ... HOLD FOR THE ANSWER');
    } else if (state.answerRows && state.answerRows.length > 0) {
      body.push(...state.answerRows.slice(0, 14));
    } else {
      body.push('{w}No answer received. The carousel');
      body.push('{w}continues regardless.');
    }
  }

  while (body.length < 19) body.push('');
  body.push(rule('{M}'));
  body.push('{g}Answers are typeset, not quoted.');

  return buildPage({
    number: 0x401,
    now,
    description: 'The Oracle',
    dwellMs: 20000,
    body,
    fastext: [0x100, 0x101, 0x700, 0x666],
    fastextLabels: ['INDEX', 'NEWS', 'ABOUT', '666'],
  });
}

/** Headline ticker text for the subtitle page, built from the same data. */
export function subtitleLines(data: ServiceData): string[] {
  const lead = data.headlines[0]?.title ?? 'The carousel continues.';
  return wrap(lead, 34).slice(0, 3);
}

/** Row 23 of the index: a live service summary. */
export function serviceStatusRow(data: ServiceData): Uint8Array {
  const age = Math.max(0, Math.round((Date.now() - Date.parse(data.generated)) / 60000));
  const label = data.subEdited ? 'SUB-EDITED' : 'AUTO-SET';
  return row(
    `{c}UPDATED ${String(age).padStart(2, '0')} MIN AGO{~3}{g}${label}`,
    true,
  ).subarray(0, COLS);
}
