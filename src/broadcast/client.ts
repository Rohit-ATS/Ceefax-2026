/**
 * Where pages come from.
 *
 * Three tiers, tried in order and cached forward:
 *
 *   1. the Worker's /api/service   -- live feeds, agent sub-edited
 *   2. localStorage                -- the last successful fetch
 *   3. the bundled transmission    -- compiled into the client
 *
 * Tier 3 is why there is no code path in this application that can show an
 * empty screen, a spinner or an error page. A teletext decoder with no signal
 * shows the last field it received; so do we.
 *
 * The bundled tier deliberately carries no pretend news. Inventing headlines
 * to fill an offline demo would make the service a liar, so the offline
 * transmission is about the service itself -- a test transmission, which is
 * exactly what a broadcaster would have put out.
 */

import type { Page } from '../mode7/level1.js';
import {
  type ServiceData,
  cryptoPage, headlinesPage, marketsPage, oraclePage,
  spacePage, subtitleLines, techPages, weatherPage, worldPage,
} from '../pages/live.js';
import { aboutPages, hauntedPages, indexPage, subtitlePage, testPage } from '../pages/static.js';

const CACHE_KEY = 'ceefax2026.service.v1';
const FETCH_TIMEOUT_MS = 6000;

/** The offline transmission. Facts about teletext, not invented news. */
export const BUNDLED: ServiceData = {
  generated: new Date(0).toISOString(),
  subEdited: false,
  headlines: [
    {
      title: 'Test transmission. The service is cycling from its bundled pages: the broadcast feed is unreachable.',
      source: 'CEEFAX 2026 ENGINEERING',
    },
    {
      title: 'Ceefax closed at 2330 on 23 October 2012, after 38 years, when Northern Ireland lost its analogue signal.',
      source: 'BROADCAST HISTORY',
    },
    {
      title: 'A teletext page is under one kilobyte. A modern news homepage is three to six megabytes.',
      source: 'CEEFAX 2026 ENGINEERING',
    },
  ],
  tech: [
    {
      title: 'How a teletext page reached your television',
      summary: 'Pages were cut into 42-byte packets, protected with a Hamming 8/4 code, and transmitted in the vertical blanking interval of the PAL signal, in lines 7 to 22, fifty fields a second. Your decoder watched every packet go past and kept the ones addressed to the page you had asked for. Nothing was ever requested; everything was always being sent.',
      source: 'ETS 300 706',
    },
    {
      title: 'Why the letters look curved on a five-pixel grid',
      summary: 'The SAA5050 stored each glyph as a 5 by 9 bitmap, then doubled it on output and filled in the corner of any empty pixel that sat between two set neighbours. That one rule, called character rounding, is the entire reason teletext capitals appear to have curves.',
      source: 'SAA5050 DATA SHEET',
    },
    {
      title: 'Hold mosaic, the attribute everyone forgets',
      summary: 'Control codes in teletext occupy a visible column. Inside a block graphic that would punch a hole through your artwork every time you changed colour, so the standard lets a decoder hold the previous mosaic and display it in the attribute cell instead. Tributes that render teletext with HTML cannot express this.',
      source: 'ETS 300 706',
    },
  ],
  markets: [],
  crypto: [],
  weather: [],
  quakes: [],
};

/** Fetch the live service payload, falling back without ever throwing. */
export async function fetchService(): Promise<{ data: ServiceData; live: boolean }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch('/api/service', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as ServiceData;
      if (Array.isArray(data.headlines)) {
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        } catch { /* storage full or blocked; the fetch still succeeded */ }
        return { data, live: true };
      }
    }
  } catch { /* fall through to the cache */ }

  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const data = JSON.parse(cached) as ServiceData;
      if (Array.isArray(data.headlines)) return { data, live: false };
    }
  } catch { /* fall through to the bundle */ }

  return { data: BUNDLED, live: false };
}

export interface OracleState {
  question?: string;
  answerRows?: string[];
  thinking?: boolean;
}

/**
 * Assemble the whole service. Called on load and again whenever live data
 * arrives; the carousel merges the result by page number without disturbing
 * whatever is currently on the glass.
 */
export function buildService(
  data: ServiceData,
  now: Date,
  oracle: OracleState = {},
): Page[] {
  const pages: Page[] = [];

  const live: Page[] = [];
  if (data.headlines.length > 0) live.push(headlinesPage(data, now));
  if (data.tech.length > 0) live.push(...techPages(data, now));
  if (data.markets.length > 0) live.push(marketsPage(data, now));
  if (data.crypto.length > 0) live.push(cryptoPage(data, now));
  if (data.weather.length > 0) live.push(weatherPage(data, now));
  if (data.quakes.length > 0 || data.iss) live.push(worldPage(data, now));
  if (data.iss) live.push(spacePage(data, now));

  pages.push(...live);
  pages.push(oraclePage(now, oracle));
  pages.push(...aboutPages(now));
  pages.push(testPage(now));
  pages.push(...hauntedPages(now));
  pages.push(subtitlePage(now, subtitleLines(data)));

  // The index is built last so it can report the true page count.
  pages.unshift(indexPage(now, {
    pages: pages.length + 1,
    agents: data.subEdited ? 4 : 0,
  }));
  return pages;
}

/** Ask the Oracle. Returns markup rows, or null if nothing answered. */
export async function askOracle(question: string): Promise<string[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const res = await fetch('/api/oracle', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const body = (await res.json()) as { rows?: unknown };
    if (!Array.isArray(body.rows)) return null;
    return body.rows.filter((r): r is string => typeof r === 'string').slice(0, 14);
  } catch {
    return null;
  }
}
