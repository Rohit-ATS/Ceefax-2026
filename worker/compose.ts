/**
 * The model path for the preset composer.
 * ----------------------------------------------------------------------------
 * The grammar, the validator and the deterministic composer all live in
 * `src/milkdrop/compose.ts`, because they have no server dependency and the
 * browser uses them directly. What is left here is the only part that needs a
 * server: asking a model, and holding its answer to the same gate.
 */

import {
  assemblePreset, composeDeterministic, HOUSE_RULES, validateLines,
} from '../src/milkdrop/compose.js';

export interface Env {
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  ANTHROPIC_API_KEY?: string;
}

export interface ComposeResult {
  /** The .milk source. Always valid: it has been compiled. */
  source: string;
  name: string;
  /** Which composer produced it. Reported so the UI never has to guess. */
  origin: 'anthropic' | 'workers-ai' | 'deterministic';
  /** Lines the model produced that did not compile, and why. */
  rejected: string[];
  /** Lines kept. */
  accepted: number;
}

/** Below this, too little of the answer survived to be what anybody asked for. */
const MIN_ACCEPTED = 3;

/** Workers AI. Keyless on Cloudflare, which is why it is tried at all. */
async function viaWorkersAi(env: Env, prompt: string): Promise<string | null> {
  if (!env.AI) return null;
  try {
    const response = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        { role: 'system', content: HOUSE_RULES },
        { role: 'user', content: `Write a preset for: ${prompt}` },
      ],
      max_tokens: 700,
      temperature: 0.8,
    });
    const text = (response as { response?: unknown }).response;
    return typeof text === 'string' ? text : null;
  } catch {
    return null;
  }
}

/** Claude, if a key happens to be configured. */
async function viaAnthropic(env: Env, prompt: string): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-opus-5-5',
        max_tokens: 1200,
        system: HOUSE_RULES,
        messages: [{ role: 'user', content: `Write a preset for: ${prompt}` }],
      }),
    });
    if (!response.ok) return null;
    const body = await response.json() as {
      stop_reason?: string;
      content?: Array<{ type: string; text?: string }>;
    };
    // A refusal is a valid answer to return nothing for, not an error.
    if (body.stop_reason === 'refusal') return null;
    const text = (body.content ?? [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('');
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

/**
 * Compose a preset for a prompt.
 *
 * Claude, then Workers AI, then the deterministic composer. Whichever path it
 * takes, the result has been through the renderer's own `compile()` and
 * through the preset parser, so the caller can run it without checking.
 */
export async function composePreset(env: Env, prompt: string): Promise<ComposeResult> {
  const name = prompt.trim().slice(0, 48) || 'untitled';

  const attempts: Array<['anthropic' | 'workers-ai', Promise<string | null>]> = [
    ['anthropic', viaAnthropic(env, prompt)],
    ['workers-ai', viaWorkersAi(env, prompt)],
  ];

  for (const [origin, attempt] of attempts) {
    const raw = await attempt;
    if (!raw) continue;
    const { equations, scalars, rejected } = validateLines(raw);
    if (equations.length < MIN_ACCEPTED) continue;
    const source = assemblePreset(equations, scalars, name);
    if (!source) continue;
    return { source, name, origin, rejected, accepted: equations.length };
  }

  return {
    source: composeDeterministic(prompt),
    name,
    origin: 'deterministic',
    rejected: [],
    accepted: 0,
  };
}
