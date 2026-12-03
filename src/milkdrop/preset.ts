/**
 * The .milk preset file format.
 * ----------------------------------------------------------------------------
 * A preset is an INI-shaped file in which the interesting content is smuggled
 * through the keys. Scalar state looks like configuration:
 *
 *     fDecay=0.980
 *     nWaveMode=2
 *     bAdditiveWaves=1
 *
 * ...but the equation blocks are stored as numbered lines that must be sorted
 * and CONCATENATED to recover the program, because INI has no multi-line value:
 *
 *     per_frame_1=zoom = 1 + 0.02*sin(time);
 *     per_frame_2=rot = rot + 0.003;
 *
 * The numbering is 1-based, may skip, and in files edited by hand often runs
 * past 9 -- so `per_frame_10` must sort after `per_frame_9` numerically and not
 * lexically. Sorting those as strings is the classic bug: the preset loads, the
 * equations run in the wrong order, and it renders *almost* right.
 *
 * ## What this parser deliberately does not do
 *
 * MilkDrop 2 added per-pixel HLSL shaders in `warp_1=` / `comp_1=` blocks. We
 * parse and preserve them but do not execute them: translating HLSL to GLSL is
 * a compiler project of its own, and claiming support we do not have would mean
 * presets that load and render wrong. `hasShaders` is reported so the UI can
 * say so plainly. MilkDrop 1-era presets -- the large majority of the surviving
 * corpus -- use the equations above and run fully.
 */

import { Registers, tryCompile, type Program } from './expr.js';

/** Scalar preset state, with MilkDrop's own defaults. */
export interface PresetParams {
  rating: number;
  gammaAdj: number;
  decay: number;
  echoZoom: number;
  echoAlpha: number;
  echoOrientation: number;
  waveMode: number;
  additiveWaves: boolean;
  waveDots: boolean;
  waveThick: boolean;
  modWaveAlphaByVolume: boolean;
  maximizeWaveColor: boolean;
  waveAlpha: number;
  waveScale: number;
  waveSmoothing: number;
  waveParam: number;
  waveR: number;
  waveG: number;
  waveB: number;
  waveX: number;
  waveY: number;
  darkenCenter: boolean;
  brighten: boolean;
  darken: boolean;
  solarize: boolean;
  invert: boolean;
  zoom: number;
  rot: number;
  warp: number;
  warpAnimSpeed: number;
  warpScale: number;
  cx: number;
  cy: number;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  outerBorderSize: number;
  outerBorderR: number;
  outerBorderG: number;
  outerBorderB: number;
}

export const DEFAULT_PARAMS: PresetParams = {
  rating: 0, gammaAdj: 1, decay: 0.98,
  echoZoom: 1, echoAlpha: 0, echoOrientation: 0,
  waveMode: 0, additiveWaves: false, waveDots: false, waveThick: false,
  modWaveAlphaByVolume: false, maximizeWaveColor: true,
  waveAlpha: 0.8, waveScale: 1, waveSmoothing: 0.75, waveParam: 0,
  waveR: 1, waveG: 1, waveB: 1, waveX: 0.5, waveY: 0.5,
  darkenCenter: false, brighten: false, darken: false, solarize: false, invert: false,
  zoom: 1, rot: 0, warp: 1, warpAnimSpeed: 1, warpScale: 1,
  cx: 0.5, cy: 0.5, dx: 0, dy: 0, sx: 1, sy: 1,
  outerBorderSize: 0, outerBorderR: 0, outerBorderG: 0, outerBorderB: 0,
};

export interface Preset {
  name: string;
  params: PresetParams;
  /** Raw equation source, kept for display and for round-tripping. */
  source: { init: string; perFrame: string; perVertex: string };
  /** Compiled equation blocks. Null where the block was absent or invalid. */
  init: Program | null;
  perFrame: Program | null;
  perVertex: Program | null;
  /** Register file shared by all three blocks: variables persist across them. */
  registers: Registers;
  /** True when the file carries MilkDrop 2 HLSL we are not executing. */
  hasShaders: boolean;
  /** Per-block compile diagnostics, empty when everything compiled. */
  warnings: string[];
}

/** Map of lower-cased key to raw value. */
function parseIni(text: string): Map<string, string> {
  const out = new Map<string, string>();
  // Preset files have been through every editor on Windows; accept all three
  // line endings.
  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('[') || line.startsWith(';')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1);
    if (key.length === 0) continue;
    // Later keys win, which is what MilkDrop did.
    out.set(key, value);
  }
  return out;
}

/**
 * Gather a numbered equation block in NUMERIC order.
 *
 * This is the function the format's one real trap lives in: `per_frame_10` must
 * follow `per_frame_9`.
 */
function gatherBlock(ini: ReadonlyMap<string, string>, prefixes: readonly string[]): string {
  const lines: Array<{ n: number; text: string }> = [];
  for (const [key, value] of ini) {
    for (const prefix of prefixes) {
      if (!key.startsWith(prefix)) continue;
      const suffix = key.slice(prefix.length);
      if (!/^\d+$/.test(suffix)) continue;
      lines.push({ n: Number.parseInt(suffix, 10), text: value });
      break;
    }
  }
  lines.sort((a, b) => a.n - b.n);
  // Each stored line is a statement list; a trailing semicolon may be missing,
  // so supply one rather than gluing two statements together.
  return lines.map((l) => `${l.text.trim().replace(/;\s*$/, '')};`).join('\n');
}

const num = (ini: ReadonlyMap<string, string>, key: string, fallback: number): number => {
  const raw = ini.get(key.toLowerCase());
  if (raw === undefined) return fallback;
  const v = Number.parseFloat(raw);
  return Number.isFinite(v) ? v : fallback;
};

const bool = (ini: ReadonlyMap<string, string>, key: string, fallback: boolean): boolean => {
  const raw = ini.get(key.toLowerCase());
  if (raw === undefined) return fallback;
  const v = Number.parseFloat(raw);
  return Number.isFinite(v) ? v !== 0 : fallback;
};

/**
 * Parse a preset. Never throws: an unreadable preset yields one with default
 * parameters and a warning, because the only sane response to a bad preset is
 * to note it and move to the next.
 */
export function parsePreset(text: string, name = 'untitled'): Preset {
  const ini = parseIni(text);
  const warnings: string[] = [];

  const params: PresetParams = {
    rating: num(ini, 'fRating', DEFAULT_PARAMS.rating),
    gammaAdj: num(ini, 'fGammaAdj', DEFAULT_PARAMS.gammaAdj),
    decay: num(ini, 'fDecay', DEFAULT_PARAMS.decay),
    echoZoom: num(ini, 'fVideoEchoZoom', DEFAULT_PARAMS.echoZoom),
    echoAlpha: num(ini, 'fVideoEchoAlpha', DEFAULT_PARAMS.echoAlpha),
    echoOrientation: num(ini, 'nVideoEchoOrientation', DEFAULT_PARAMS.echoOrientation),
    waveMode: num(ini, 'nWaveMode', DEFAULT_PARAMS.waveMode),
    additiveWaves: bool(ini, 'bAdditiveWaves', DEFAULT_PARAMS.additiveWaves),
    waveDots: bool(ini, 'bWaveDots', DEFAULT_PARAMS.waveDots),
    waveThick: bool(ini, 'bWaveThick', DEFAULT_PARAMS.waveThick),
    modWaveAlphaByVolume: bool(ini, 'bModWaveAlphaByVolume', DEFAULT_PARAMS.modWaveAlphaByVolume),
    maximizeWaveColor: bool(ini, 'bMaximizeWaveColor', DEFAULT_PARAMS.maximizeWaveColor),
    waveAlpha: num(ini, 'fWaveAlpha', DEFAULT_PARAMS.waveAlpha),
    waveScale: num(ini, 'fWaveScale', DEFAULT_PARAMS.waveScale),
    waveSmoothing: num(ini, 'fWaveSmoothing', DEFAULT_PARAMS.waveSmoothing),
    waveParam: num(ini, 'fWaveParam', DEFAULT_PARAMS.waveParam),
    waveR: num(ini, 'wave_r', DEFAULT_PARAMS.waveR),
    waveG: num(ini, 'wave_g', DEFAULT_PARAMS.waveG),
    waveB: num(ini, 'wave_b', DEFAULT_PARAMS.waveB),
    waveX: num(ini, 'wave_x', DEFAULT_PARAMS.waveX),
    waveY: num(ini, 'wave_y', DEFAULT_PARAMS.waveY),
    darkenCenter: bool(ini, 'bDarkenCenter', DEFAULT_PARAMS.darkenCenter),
    brighten: bool(ini, 'bBrighten', DEFAULT_PARAMS.brighten),
    darken: bool(ini, 'bDarken', DEFAULT_PARAMS.darken),
    solarize: bool(ini, 'bSolarize', DEFAULT_PARAMS.solarize),
    invert: bool(ini, 'bInvert', DEFAULT_PARAMS.invert),
    zoom: num(ini, 'zoom', DEFAULT_PARAMS.zoom),
    rot: num(ini, 'rot', DEFAULT_PARAMS.rot),
    warp: num(ini, 'warp', DEFAULT_PARAMS.warp),
    warpAnimSpeed: num(ini, 'fWarpAnimSpeed', DEFAULT_PARAMS.warpAnimSpeed),
    warpScale: num(ini, 'fWarpScale', DEFAULT_PARAMS.warpScale),
    cx: num(ini, 'cx', DEFAULT_PARAMS.cx),
    cy: num(ini, 'cy', DEFAULT_PARAMS.cy),
    dx: num(ini, 'dx', DEFAULT_PARAMS.dx),
    dy: num(ini, 'dy', DEFAULT_PARAMS.dy),
    sx: num(ini, 'sx', DEFAULT_PARAMS.sx),
    sy: num(ini, 'sy', DEFAULT_PARAMS.sy),
    outerBorderSize: num(ini, 'ob_size', DEFAULT_PARAMS.outerBorderSize),
    outerBorderR: num(ini, 'ob_r', DEFAULT_PARAMS.outerBorderR),
    outerBorderG: num(ini, 'ob_g', DEFAULT_PARAMS.outerBorderG),
    outerBorderB: num(ini, 'ob_b', DEFAULT_PARAMS.outerBorderB),
  };

  // `per_pixel_` is the MilkDrop 1.x name for what later became `per_vertex_`.
  const initSource = gatherBlock(ini, ['per_frame_init_']);
  const perFrameSource = gatherBlock(ini, ['per_frame_']);
  const perVertexSource = gatherBlock(ini, ['per_vertex_', 'per_pixel_']);

  // One register file for the whole preset: init writes q-variables that
  // per_frame reads, and per_frame writes ones per_vertex reads. Giving each
  // block its own scope is a tempting tidy-up that breaks most presets.
  const registers = new Registers();

  const blocks = { init: initSource, perFrame: perFrameSource, perVertex: perVertexSource };
  const compiled: Record<keyof typeof blocks, Program | null> = {
    init: null, perFrame: null, perVertex: null,
  };

  for (const key of Object.keys(blocks) as Array<keyof typeof blocks>) {
    const source = blocks[key];
    if (source.trim().length === 0) continue;
    const result = tryCompile(source, registers);
    if (result.program) {
      compiled[key] = result.program;
    } else {
      warnings.push(`${key}: ${result.error}`);
    }
  }

  const hasShaders = [...ini.keys()].some((k) => /^(warp|comp)_\d+$/.test(k));

  return {
    name,
    params,
    source: { init: initSource, perFrame: perFrameSource, perVertex: perVertexSource },
    init: compiled.init,
    perFrame: compiled.perFrame,
    perVertex: compiled.perVertex,
    registers,
    hasShaders,
    warnings,
  };
}

/** The per-frame variables the engine writes before running the equations. */
export const INPUT_VARIABLES = [
  'time', 'frame', 'fps', 'progress',
  'bass', 'bass_att', 'mid', 'mid_att', 'treb', 'treb_att', 'vol', 'vol_att',
  'meshx', 'meshy', 'aspectx', 'aspecty',
] as const;

/** The variables the engine reads back after the per-frame block. */
export const FRAME_OUTPUTS = [
  'zoom', 'rot', 'warp', 'cx', 'cy', 'dx', 'dy', 'sx', 'sy',
  'decay', 'gamma', 'echo_zoom', 'echo_alpha', 'echo_orient',
  'wave_r', 'wave_g', 'wave_b', 'wave_a', 'wave_x', 'wave_y', 'wave_mystery',
  'ob_size', 'ob_r', 'ob_g', 'ob_b',
  'darken_center', 'brighten', 'darken', 'solarize', 'invert',
] as const;

/** The per-vertex block reads these and writes the first six back. */
export const VERTEX_VARIABLES = [
  'x', 'y', 'rad', 'ang', 'zoom', 'rot', 'warp', 'cx', 'cy', 'dx', 'dy', 'sx', 'sy',
] as const;

/** Serialise back to .milk. Round-tripping proves the parser is honest. */
export function writePreset(preset: Preset): string {
  const p = preset.params;
  const lines: string[] = ['[preset00]'];
  const f = (k: string, v: number): void => { lines.push(`${k}=${v}`); };
  const b = (k: string, v: boolean): void => { lines.push(`${k}=${v ? 1 : 0}`); };

  f('fRating', p.rating);
  f('fGammaAdj', p.gammaAdj);
  f('fDecay', p.decay);
  f('fVideoEchoZoom', p.echoZoom);
  f('fVideoEchoAlpha', p.echoAlpha);
  f('nVideoEchoOrientation', p.echoOrientation);
  f('nWaveMode', p.waveMode);
  b('bAdditiveWaves', p.additiveWaves);
  b('bWaveDots', p.waveDots);
  b('bWaveThick', p.waveThick);
  b('bModWaveAlphaByVolume', p.modWaveAlphaByVolume);
  b('bMaximizeWaveColor', p.maximizeWaveColor);
  f('fWaveAlpha', p.waveAlpha);
  f('fWaveScale', p.waveScale);
  f('fWaveSmoothing', p.waveSmoothing);
  f('fWaveParam', p.waveParam);
  f('wave_r', p.waveR); f('wave_g', p.waveG); f('wave_b', p.waveB);
  f('wave_x', p.waveX); f('wave_y', p.waveY);
  b('bDarkenCenter', p.darkenCenter);
  b('bBrighten', p.brighten);
  b('bDarken', p.darken);
  b('bSolarize', p.solarize);
  b('bInvert', p.invert);
  f('zoom', p.zoom); f('rot', p.rot); f('warp', p.warp);
  f('fWarpAnimSpeed', p.warpAnimSpeed); f('fWarpScale', p.warpScale);
  f('cx', p.cx); f('cy', p.cy); f('dx', p.dx); f('dy', p.dy);
  f('sx', p.sx); f('sy', p.sy);
  f('ob_size', p.outerBorderSize);
  f('ob_r', p.outerBorderR); f('ob_g', p.outerBorderG); f('ob_b', p.outerBorderB);

  const emit = (prefix: string, source: string): void => {
    const statements = source.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
    statements.forEach((text, i) => lines.push(`${prefix}${i + 1}=${text.replace(/;$/, '')}`));
  };
  emit('per_frame_init_', preset.source.init);
  emit('per_frame_', preset.source.perFrame);
  emit('per_vertex_', preset.source.perVertex);

  return `${lines.join('\r\n')}\r\n`;
}
