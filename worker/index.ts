/**
 * The broadcast head end.
 *
 * Two jobs, deliberately separated so that a viewer request never waits on a
 * model:
 *
 *   scheduled()  every ten minutes: pull the feeds, run the newsroom, write
 *                the result to KV.
 *   fetch()      read KV and serve it. Never generates, never blocks.
 *
 * That is the economics of broadcast, recovered: one agent run produces one
 * page, and the page is then transmitted to every viewer for its whole dwell
 * time. A thousand viewers cost exactly what one viewer costs.
 */

import { collectAll } from './feeds.js';
import { askOracle, runNewsroom, type Env } from './agents.js';
import type { ServiceData } from '../src/pages/live.js';

const CACHE_KEY = 'service:v1';
/** Serve a stale payload rather than nothing, up to this age. */
const MAX_STALE_MS = 6 * 60 * 60 * 1000;

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=60',
  'access-control-allow-origin': '*',
};

async function readCache(env: Env): Promise<ServiceData | null> {
  if (!env.CEEFAX_CACHE) return null;
  try {
    const raw = await env.CEEFAX_CACHE.get(CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as ServiceData;
    const age = Date.now() - Date.parse(data.generated);
    if (!Number.isFinite(age) || age > MAX_STALE_MS) return null;
    return data;
  } catch {
    return null;
  }
}

async function refresh(env: Env): Promise<ServiceData> {
  const raw = await collectAll();
  const data = await runNewsroom(env, raw);
  if (env.CEEFAX_CACHE) {
    try {
      await env.CEEFAX_CACHE.put(CACHE_KEY, JSON.stringify(data), {
        expirationTtl: 60 * 60 * 24,
      });
    } catch { /* a cache write failure must not fail the transmission */ }
  }
  return data;
}

export default {
  /** Regenerate the service on a cycle, as a broadcaster would. */
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(refresh(env));
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'content-type',
        },
      });
    }

    if (url.pathname === '/api/service') {
      const cached = await readCache(env);
      if (cached) {
        // Warm the next cycle without making this viewer wait for it.
        return new Response(JSON.stringify(cached), { headers: JSON_HEADERS });
      }
      // Cold start: collect the feeds, but skip the newsroom so the first
      // viewer is not held up by model calls. The scheduled run will
      // sub-edit and replace this within the cycle.
      const raw = await collectAll();
      const data: ServiceData = { ...raw, subEdited: false };
      ctx.waitUntil(refresh(env));
      return new Response(JSON.stringify(data), { headers: JSON_HEADERS });
    }

    if (url.pathname === '/api/oracle' && request.method === 'POST') {
      let question = '';
      try {
        const body = (await request.json()) as { question?: unknown };
        if (typeof body.question === 'string') question = body.question;
      } catch { /* an unparseable body is an empty question */ }

      if (question.trim().length === 0) {
        return new Response(JSON.stringify({ rows: [] }), { headers: JSON_HEADERS });
      }
      const rows = await askOracle(env, question);
      return new Response(JSON.stringify({ rows }), {
        headers: { ...JSON_HEADERS, 'cache-control': 'no-store' },
      });
    }

    if (url.pathname === '/api/health') {
      return new Response(JSON.stringify({
        ok: true,
        newsroom: env.ANTHROPIC_API_KEY ? 'anthropic' : env.AI ? 'workers-ai' : 'deterministic',
        cache: env.CEEFAX_CACHE ? 'kv' : 'none',
      }), { headers: JSON_HEADERS });
    }

    // Everything else is the static site, served by the assets binding.
    return new Response('Not found', { status: 404 });
  },
};
