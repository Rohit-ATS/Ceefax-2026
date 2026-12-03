/**
 * The Worker: static assets, plus one endpoint that writes presets.
 * ----------------------------------------------------------------------------
 * The player is a complete, working application as static files alone. This
 * adds exactly one thing -- `/api/preset` -- and everything about it is
 * designed so that its absence costs nothing:
 *
 *   - the client only calls it when the user asks for a preset in words;
 *   - the endpoint works with no API key, because the deterministic composer
 *     is always there;
 *   - if the whole Worker is missing, the player still has its eight bundled
 *     presets and still loads any .milk file dropped on it.
 *
 * `/api/health` reports which composer is live, so nobody has to guess whether
 * a key took effect.
 */

import { composePreset, type Env as ComposeEnv } from './compose.js';

export interface Env extends ComposeEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
};

/** A prompt long enough to be a sentence is already past anything useful. */
const MAX_PROMPT = 400;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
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

    if (url.pathname === '/api/health') {
      return new Response(JSON.stringify({
        ok: true,
        composer: env.ANTHROPIC_API_KEY ? 'anthropic' : env.AI ? 'workers-ai' : 'deterministic',
      }), { headers: JSON_HEADERS });
    }

    if (url.pathname === '/api/preset' && request.method === 'POST') {
      let prompt = '';
      try {
        const body = await request.json() as { prompt?: unknown };
        if (typeof body.prompt === 'string') prompt = body.prompt.slice(0, MAX_PROMPT);
      } catch {
        /* an unparseable body is an empty prompt, which the composer handles */
      }

      if (prompt.trim().length === 0) {
        return new Response(JSON.stringify({ error: 'a prompt is required' }), {
          status: 400, headers: JSON_HEADERS,
        });
      }

      const result = await composePreset(env, prompt);
      return new Response(JSON.stringify(result), { headers: JSON_HEADERS });
    }

    return env.ASSETS.fetch(request);
  },
};
