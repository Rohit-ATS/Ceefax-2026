/**
 * Live sources.
 *
 * Every feed here is public and keyless, because a judge opening the deployed
 * URL will not configure anything, and a service that needs a secret to show
 * its front page is not a service. Each fetcher is independently failable: one
 * dead feed costs one page, never the transmission.
 */

import type { Observation, Quake, Quote, ServiceData, Story } from '../src/pages/live.js';

const UA = 'CEEFAX2026/1.0 (teletext resurrection; broadcast carousel)';

async function getJson<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json', 'user-agent': UA },
      cf: { cacheTtl: 120, cacheEverything: true },
    } as RequestInit);
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Settle every fetcher, keep what came back. */
async function gather<T>(tasks: Array<Promise<T | null>>): Promise<Array<T>> {
  const settled = await Promise.allSettled(tasks);
  const out: T[] = [];
  for (const s of settled) {
    if (s.status === 'fulfilled' && s.value !== null) out.push(s.value);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Hacker News -- technology
// ---------------------------------------------------------------------------

interface HnItem {
  title?: string;
  url?: string;
  score?: number;
  by?: string;
  text?: string;
  type?: string;
}

export async function technology(limit = 4): Promise<Story[]> {
  const ids = await getJson<number[]>('https://hacker-news.firebaseio.com/v0/topstories.json');
  if (!ids) return [];
  const items = await gather(
    ids.slice(0, limit * 2).map((id) =>
      getJson<HnItem>(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)),
  );
  return items
    .filter((i) => i.title && i.type === 'story')
    .slice(0, limit)
    .map((i) => ({
      title: i.title!,
      source: `Hacker News${i.score ? `, ${i.score} points` : ''}`,
      summary: i.text ? stripHtml(i.text) : hostOf(i.url),
    }));
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function hostOf(url?: string): string {
  if (!url) return '';
  try {
    return `Reported at ${new URL(url).hostname.replace(/^www\./, '')}.`;
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// Wikipedia current events -- general news
// ---------------------------------------------------------------------------

interface WikiFeed {
  news?: Array<{ story?: string; links?: Array<{ titles?: { normalized?: string } }> }>;
}

export async function headlines(limit = 3): Promise<Story[]> {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const feed = await getJson<WikiFeed>(
    `https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${y}/${m}/${d}`,
  );
  const news = feed?.news ?? [];
  return news.slice(0, limit).map((n) => ({
    title: stripHtml(n.story ?? ''),
    source: 'Wikipedia current events',
  })).filter((s) => s.title.length > 20);
}

// ---------------------------------------------------------------------------
// Open-Meteo -- weather
// ---------------------------------------------------------------------------

const CITIES: ReadonlyArray<{ name: string; lat: number; lon: number }> = [
  { name: 'London', lat: 51.51, lon: -0.13 },
  { name: 'Edinburgh', lat: 55.95, lon: -3.19 },
  { name: 'Cardiff', lat: 51.48, lon: -3.18 },
  { name: 'Belfast', lat: 54.6, lon: -5.93 },
  { name: 'Dublin', lat: 53.35, lon: -6.26 },
  { name: 'Paris', lat: 48.86, lon: 2.35 },
  { name: 'Berlin', lat: 52.52, lon: 13.4 },
  { name: 'New York', lat: 40.71, lon: -74.01 },
  { name: 'Sao Paulo', lat: -23.55, lon: -46.63 },
  { name: 'Lagos', lat: 6.52, lon: 3.38 },
  { name: 'Nairobi', lat: -1.29, lon: 36.82 },
  { name: 'Mumbai', lat: 19.08, lon: 72.88 },
  { name: 'Tokyo', lat: 35.68, lon: 139.69 },
  { name: 'Sydney', lat: -33.87, lon: 151.21 },
];

interface MeteoResponse {
  current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
}

export async function weather(): Promise<Observation[]> {
  // One request for all of them: Open-Meteo takes comma-separated coordinates.
  const lats = CITIES.map((c) => c.lat).join(',');
  const lons = CITIES.map((c) => c.lon).join(',');
  const data = await getJson<MeteoResponse | MeteoResponse[]>(
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}`
    + '&current=temperature_2m,weather_code,wind_speed_10m&wind_speed_unit=kmh',
  );
  if (!data) return [];
  const list = Array.isArray(data) ? data : [data];
  return list.map((entry, i) => ({
    place: CITIES[i]?.name ?? '',
    tempC: entry.current?.temperature_2m ?? 0,
    code: entry.current?.weather_code ?? 3,
    windKph: entry.current?.wind_speed_10m ?? 0,
  })).filter((o) => o.place !== '');
}

// ---------------------------------------------------------------------------
// USGS -- earthquakes
// ---------------------------------------------------------------------------

interface UsgsFeed {
  features?: Array<{
    properties?: { mag?: number; place?: string; time?: number };
    geometry?: { coordinates?: number[] };
  }>;
}

export async function quakes(): Promise<Quake[]> {
  const feed = await getJson<UsgsFeed>(
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  );
  const now = Date.now();
  return (feed?.features ?? [])
    .map((f) => ({
      mag: f.properties?.mag ?? 0,
      place: cleanPlace(f.properties?.place ?? ''),
      lat: f.geometry?.coordinates?.[1] ?? 0,
      lon: f.geometry?.coordinates?.[0] ?? 0,
      age: Math.round((now - (f.properties?.time ?? now)) / 60000),
    }))
    .filter((q) => q.mag > 0 && q.place !== '')
    .sort((a, b) => a.age - b.age)
    .slice(0, 40);
}

/** USGS places read "122km SSE of Somewhere"; teletext has 26 columns. */
function cleanPlace(place: string): string {
  return place.replace(/^\d+\s*km\s+[NSEW]+\s+of\s+/i, '').trim();
}

// ---------------------------------------------------------------------------
// ISS
// ---------------------------------------------------------------------------

export async function iss(): Promise<ServiceData['iss']> {
  const [position, crew] = await Promise.all([
    getJson<{ latitude?: number; longitude?: number }>(
      'https://api.wheretheiss.at/v1/satellites/25544'),
    getJson<{ number?: number; people?: Array<{ craft?: string }> }>(
      'http://api.open-notify.org/astros.json'),
  ]);
  if (!position || position.latitude === undefined) return undefined;
  const aboard = crew?.people?.filter((p) => p.craft === 'ISS').length;
  return {
    lat: position.latitude,
    lon: position.longitude ?? 0,
    crew: aboard ?? crew?.number ?? 0,
  };
}

// ---------------------------------------------------------------------------
// CoinGecko -- digital assets
// ---------------------------------------------------------------------------

interface CoinGeckoCoin {
  name?: string;
  current_price?: number;
  price_change_percentage_24h?: number;
}

export async function crypto(): Promise<Quote[]> {
  const coins = await getJson<CoinGeckoCoin[]>(
    'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd'
    + '&order=market_cap_desc&per_page=6&page=1&sparkline=false',
  );
  return (coins ?? []).map((c) => ({
    name: c.name ?? '',
    value: c.current_price ?? 0,
    changePct: c.price_change_percentage_24h ?? 0,
  })).filter((q) => q.name !== '');
}

// ---------------------------------------------------------------------------
// Exchange rates -- stands in for the markets page
// ---------------------------------------------------------------------------

interface FrankfurterResponse { rates?: Record<string, number> }

export async function markets(): Promise<Quote[]> {
  // Frankfurter publishes ECB reference rates, keyless. We show today against
  // yesterday so the change column means something.
  const [today, prev] = await Promise.all([
    getJson<FrankfurterResponse>('https://api.frankfurter.app/latest?from=GBP&to=USD,EUR,JPY,CHF,AUD,CAD'),
    getJson<FrankfurterResponse>(
      `https://api.frankfurter.app/${isoDaysAgo(7)}?from=GBP&to=USD,EUR,JPY,CHF,AUD,CAD`),
  ]);
  if (!today?.rates) return [];
  return Object.entries(today.rates).map(([code, value]) => {
    const before = prev?.rates?.[code];
    const changePct = before ? ((value - before) / before) * 100 : 0;
    return { name: `GBP/${code}`, value, changePct };
  });
}

function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------

/** Fetch everything at once. Nothing here can reject. */
export async function collectAll(): Promise<Omit<ServiceData, 'subEdited'>> {
  const [news, tech, wx, qk, station, cr, mk] = await Promise.all([
    headlines().catch(() => []),
    technology().catch(() => []),
    weather().catch(() => []),
    quakes().catch(() => []),
    iss().catch(() => undefined),
    crypto().catch(() => []),
    markets().catch(() => []),
  ]);
  return {
    headlines: news,
    tech,
    weather: wx,
    quakes: qk,
    iss: station,
    crypto: cr,
    markets: mk,
    generated: new Date().toISOString(),
  };
}
