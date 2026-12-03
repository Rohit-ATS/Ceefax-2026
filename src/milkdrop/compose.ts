/**
 * The preset composer: a language model that writes visualiser equations.
 * ----------------------------------------------------------------------------
 * Ask a model for "a cool visualiser" and you get prose about colours. Ask it
 * for a .milk preset and you get something that looks like one and does not
 * run: an invented function, a variable the engine never supplies, a division
 * that returns infinity on the first frame.
 *
 * The reframe that makes this work is the same one that makes the whole
 * project work:
 *
 *     Writing a preset is not creative writing. It is writing a PROGRAM in a
 *     small, total, fully specified language -- and a program can be checked.
 *
 * So the model is handed the exact grammar, the exact variable list and the
 * exact function list, and **every line it produces is compiled by the same
 * `compile()` the renderer uses** before it is allowed anywhere near a frame.
 * Not a similar validator. The same function, imported from the same module.
 * There is no gap between "accepted" and "renders correctly", because passing
 * the check IS being runnable.
 *
 * What that buys:
 *
 *   - a bad line costs that LINE, not the preset: it is dropped and the rest
 *     is kept;
 *   - a preset that loses too many lines is rejected whole, and the
 *     deterministic composer below produces one instead;
 *   - the endpoint therefore cannot return a preset that crashes the engine,
 *     whatever the model says, including if it is prompt-injected.
 *
 * And because the deterministic composer is always there, **the feature works
 * with no API key at all.** That is not a fallback, it is a requirement:
 * nobody evaluating this project is going to configure a secret, and a
 * visualiser cannot display an error message.
 *
 * This module lives in `src/` rather than `worker/` for the same reason: it
 * has no server dependency, so the BROWSER imports it too. Deploy the player
 * as static files with no Worker at all and "describe a preset" still works,
 * locally, with the deterministic composer. The Worker only adds the model.
 */

import { Registers, tryCompile } from './expr.js';
import { parsePreset, writePreset } from './preset.js';

/** Variables the engine writes before the equations run. */
const INPUTS = [
  'time', 'frame', 'fps', 'progress',
  'bass', 'bass_att', 'mid', 'mid_att', 'treb', 'treb_att', 'vol', 'vol_att',
  'x', 'y', 'rad', 'ang',
];

/** Variables the engine reads back. */
const OUTPUTS = [
  'zoom', 'rot', 'warp', 'cx', 'cy', 'dx', 'dy', 'sx', 'sy',
  'decay', 'gamma', 'echo_alpha', 'echo_zoom',
  'wave_r', 'wave_g', 'wave_b', 'wave_a', 'wave_x', 'wave_y',
  'invert', 'solarize', 'brighten', 'darken', 'darken_center',
];

const FUNCTIONS = [
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sqrt', 'sqr', 'pow',
  'exp', 'log', 'abs', 'sign', 'min', 'max', 'int', 'floor', 'ceil', 'rand',
  'above', 'below', 'equal', 'bnot', 'band', 'bor', 'sigmoid', 'if',
];

export const HOUSE_RULES = `You write MilkDrop presets for a visualiser.

OUTPUT FORMAT. Emit ONLY lines of these three forms, nothing else. No prose,
no markdown fences, no explanation:
  per_frame_N=<statement>
  per_vertex_N=<statement>
  <scalar>=<number>
N starts at 1 and increases by 1 within each block.

THE LANGUAGE. Statements are assignments: target = expression.
  Operators: + - * / % ^ ( ) and the comparisons == != < > <= >=
  Functions: ${FUNCTIONS.join(' ')}
  Constants: pi e
  Division by zero yields zero. Everything is a double.
  You may invent your own variables; q1..q32 are conventional for carrying a
  value from per_frame into per_vertex.

INPUTS you may read: ${INPUTS.join(' ')}
OUTPUTS you may write: ${OUTPUTS.join(' ')}
  per_vertex may also read x y rad ang and write zoom rot warp cx cy dx dy sx sy.

AUDIO IS NORMALISED. bass, mid, treb and vol sit near 1.0 for ordinary music
and reach 2 or 3 on a transient. So react to the DELTA:
  GOOD: zoom = 1.01 + 0.04*(bass - 1)
  BAD:  zoom = 1.01 + 0.04*bass        <- with bass near 1 this is a constant
                                          and the preset renders a still image.

RANGES THAT LOOK RIGHT.
  zoom     0.98 to 1.04. Above 1 pulls inward. 1.1 is a vortex, not a preset.
  rot      -0.02 to 0.02 radians per frame.
  decay    0.94 to 0.995. Higher leaves longer trails. Below 0.9 strobes.
  warp     0 to 2.
  dx dy    -0.01 to 0.01.
  wave_a   0 to 1. wave_r/g/b 0 to 1.

SCALARS you may set: fDecay fGammaAdj nWaveMode bAdditiveWaves fWaveAlpha
fWaveScale fWaveSmoothing wave_r wave_g wave_b zoom rot warp cx cy sx sy
bDarkenCenter bBrighten bSolarize bInvert fVideoEchoAlpha fVideoEchoZoom

Aim for 4 to 10 per_frame lines and 0 to 4 per_vertex lines. Make it move.`;

export interface ComposeResult {
  /** The .milk source. Always valid: it has been compiled. */
  source: string;
  name: string;
  /** 'model' or 'deterministic'. Reported so the UI never has to guess. */
  origin: 'anthropic' | 'workers-ai' | 'deterministic';
  /** Lines the model produced that did not compile, and why. */
  rejected: string[];
  /** Lines kept. */
  accepted: number;
}

/**
 * Validate model output line by line against the real compiler.
 *
 * Returns only the lines that compile. A rejected line is reported, not
 * silently dropped: a composer whose failures are invisible is a composer
 * nobody can improve.
 */
export function validateLines(raw: string): {
  equations: string[];
  scalars: string[];
  rejected: string[];
} {
  const equations: string[] = [];
  const scalars: string[] = [];
  const rejected: string[] = [];

  // One register file for the whole preset, so a line may legitimately read a
  // variable an earlier line assigned.
  const registers = new Registers();

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0) continue;
    // Models like to wrap output in fences however firmly you ask them not to.
    if (line.startsWith('```') || line.startsWith('#') || line.startsWith('//')) continue;

    const eq = line.indexOf('=');
    if (eq <= 0) { rejected.push(`${line}  <- not an assignment`); continue; }

    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1).trim();

    if (/^(per_frame|per_vertex|per_pixel)_\d+$/.test(key)) {
      const result = tryCompile(value, registers);
      if (result.program) equations.push(`${key}=${value}`);
      else rejected.push(`${line}  <- ${result.error}`);
      continue;
    }

    // A scalar must be a plain finite number; an expression here is a mistake
    // the format cannot carry.
    //
    // `Number()`, not `parseFloat`. parseFloat reads a leading number and
    // discards the rest, so `fDecay=0.97*bass` came back as a clean 0.97 and
    // the model's intent vanished without a warning. A property test caught
    // it: the gate has to reject the whole value or it is not a gate.
    const n = value.length === 0 ? Number.NaN : Number(value);
    if (Number.isFinite(n)) scalars.push(`${key}=${n}`);
    else rejected.push(`${line}  <- scalar must be a plain number`);
  }

  return { equations, scalars, rejected };
}

/** Renumber the blocks so the file is well-formed whatever the model emitted. */
function renumber(equations: readonly string[]): string[] {
  const counters: Record<string, number> = {};
  return equations.map((line) => {
    const eq = line.indexOf('=');
    const key = line.slice(0, eq);
    const prefix = key.replace(/_\d+$/, '').replace('per_pixel', 'per_vertex');
    counters[prefix] = (counters[prefix] ?? 0) + 1;
    return `${prefix}_${counters[prefix]}=${line.slice(eq + 1)}`;
  });
}

/**
 * Assemble, then PARSE WHAT WE ASSEMBLED.
 *
 * The final gate: the text we are about to hand out goes back through the
 * project's own preset parser. If the parser reports a warning, the result is
 * refused. Checking the lines individually is not the same as checking the
 * file, and the file is what ships.
 */
export function assemblePreset(
  equations: readonly string[],
  scalars: readonly string[],
  name: string,
): string | null {
  const body = ['[preset00]', ...scalars, ...renumber(equations)].join('\r\n');
  const parsed = parsePreset(body, name);
  if (parsed.warnings.length > 0) return null;
  if (!parsed.perFrame && !parsed.perVertex) return null;
  return writePreset(parsed);
}

/* -------------------------------------------------------------------------- */
/* The deterministic composer                                                 */
/* -------------------------------------------------------------------------- */

/** A stable hash of the prompt, so the same words always give the same preset. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Compose a preset without a model, from a grammar.
 *
 * This is not a placeholder. It reads the prompt for mood words and picks
 * ranges accordingly, and it is what runs when no key is configured -- which
 * is the common case for anyone trying the project. It is seeded by the
 * prompt, so "haunted cathedral" always produces the same preset, which makes
 * the endpoint testable.
 */
export function composeDeterministic(prompt: string): string {
  const seed = hash(prompt.toLowerCase());
  let state = seed;
  const next = (): number => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state / 0x100000000;
  };
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
  const range = (lo: number, hi: number, places = 4): number =>
    Number((lo + next() * (hi - lo)).toFixed(places));

  const text = prompt.toLowerCase();
  const has = (...words: string[]): boolean => words.some((w) => text.includes(w));

  // Mood, read off the prompt. Crude on purpose: it is a lookup, and it says
  // so, rather than pretending to understand the request.
  const fast = has('fast', 'hard', 'rave', 'aggressive', 'strobe', 'punch');
  const calm = has('calm', 'slow', 'ambient', 'gentle', 'drift', 'soft', 'quiet');
  const dark = has('dark', 'haunted', 'ghost', 'horror', 'evil', 'night', 'doom');
  const warm = has('warm', 'sun', 'fire', 'gold', 'amber', 'desert');
  const cold = has('cold', 'ice', 'blue', 'ocean', 'water', 'winter');
  const spiral = has('spiral', 'vortex', 'twist', 'swirl', 'tunnel', 'rotate');

  const decay = calm ? range(0.985, 0.996) : fast ? range(0.94, 0.965) : range(0.965, 0.988);
  const zoom = calm ? range(1.0, 1.008) : fast ? range(1.01, 1.03) : range(1.004, 1.018);
  const rotation = spiral ? range(0.004, 0.014) : range(0.0005, 0.004);
  const warp = calm ? range(0.1, 0.5) : range(0.4, 1.6);

  const colour = dark
    ? { r: range(0.5, 0.9), g: range(0.05, 0.25), b: range(0.1, 0.35) }
    : warm
      ? { r: range(0.8, 1.0), g: range(0.4, 0.8), b: range(0.05, 0.3) }
      : cold
        ? { r: range(0.1, 0.4), g: range(0.5, 0.9), b: range(0.8, 1.0) }
        : { r: range(0.3, 1.0), g: range(0.3, 1.0), b: range(0.3, 1.0) };

  const reactive = pick(['bass', 'bass_att', 'mid_att', 'treb_att', 'vol_att']);
  const perFrame: string[] = [
    `zoom = ${zoom} + ${range(0.01, 0.05)}*(${reactive} - 1)`,
    `rot = ${rotation}*sin(time*${range(0.05, 0.4)})`,
    `decay = ${decay}`,
    `wave_r = ${colour.r} + ${range(0.05, 0.3)}*sin(time*${range(0.1, 0.7)})`,
    `wave_g = ${colour.g} + ${range(0.05, 0.3)}*sin(time*${range(0.1, 0.7)} + 2)`,
    `wave_b = ${colour.b} + ${range(0.05, 0.3)}*sin(time*${range(0.1, 0.7)} + 4)`,
  ];
  if (fast || dark) perFrame.push(`q1 = above(bass, ${range(1.3, 1.8)})`);
  if (dark) perFrame.push('invert = q1');
  if (fast) perFrame.push(`echo_alpha = min(0.6, ${range(0.2, 0.5)}*q1)`);
  if (!calm) perFrame.push(`warp = ${warp} + ${range(0.1, 0.5)}*(mid_att - 1)`);

  const perVertex: string[] = [];
  if (spiral) perVertex.push(`rot = rot + ${range(0.02, 0.09)}*rad`);
  if (has('wave', 'ripple', 'water', 'ocean')) {
    perVertex.push(`zoom = zoom + ${range(0.008, 0.025)}*sin(rad*${range(4, 14, 1)} - time*${range(0.8, 2.4)})`);
  }
  if (has('grid', 'tile', 'checker', 'square')) {
    perVertex.push(`q2 = sin(x*${range(12, 30, 1)})*sin(y*${range(12, 30, 1)})`);
    perVertex.push(`zoom = zoom + ${range(0.008, 0.02)}*q2`);
  }
  if (perVertex.length === 0 && next() > 0.45) {
    perVertex.push(`dx = dx + ${range(0.002, 0.006)}*sin(ang*${range(3, 9, 0)} + time*${range(0.2, 0.8)})`);
  }

  const scalars = [
    `fDecay=${decay}`,
    `fGammaAdj=${range(1.0, 1.5, 2)}`,
    `nWaveMode=${Math.floor(next() * 8)}`,
    'bAdditiveWaves=1',
    `fWaveAlpha=${range(0.4, 1.0, 2)}`,
    `fWaveScale=${range(0.8, 2.0, 2)}`,
    `fWaveSmoothing=${range(0.5, 0.9, 2)}`,
    `zoom=${zoom}`,
    `warp=${warp}`,
    dark ? 'bDarkenCenter=1' : 'bDarkenCenter=0',
  ];

  const equations = [
    ...perFrame.map((e, i) => `per_frame_${i + 1}=${e}`),
    ...perVertex.map((e, i) => `per_vertex_${i + 1}=${e}`),
  ];

  // The deterministic composer is held to exactly the same gate as the model.
  // If its own grammar ever emits something that will not compile, it must
  // fail here rather than shipping a broken preset on the strength of having
  // been written by hand.
  const validated = validateLines([...scalars, ...equations].join('\n'));
  const assembled = assemblePreset(validated.equations, validated.scalars, prompt.slice(0, 40));
  if (assembled) return assembled;

  // Last resort: a preset so simple it cannot be wrong.
  return [
    '[preset00]', 'fDecay=0.97', 'zoom=1.01', 'nWaveMode=0', 'bAdditiveWaves=1',
    'per_frame_1=zoom = 1.01 + 0.02*(bass_att - 1)',
    'per_frame_2=rot = 0.002*sin(time*0.3)',
    '',
  ].join('\r\n');
}
