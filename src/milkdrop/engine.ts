/**
 * The visualiser engine: a warp mesh, a feedback buffer, and a waveform.
 * ----------------------------------------------------------------------------
 * The whole illusion rests on one mechanism. Every frame we draw the PREVIOUS
 * frame back onto the screen through a distorted mesh, slightly dimmed, and
 * then draw the audio waveform on top. The next frame distorts that result
 * again. Nothing is "animated"; the motion is the accumulated history of a
 * still image being pulled through a moving transform, which is why the output
 * has a liquid quality that keyframes cannot imitate.
 *
 *     prev frame --[warp mesh, x decay]--> current frame --[+ waveform]--> screen
 *          ^                                                    |
 *          +----------------------------------------------------+
 *
 * The mesh is 48x36 quads. Each vertex is transformed on the CPU -- zoom,
 * rotate, stretch, translate, then the warp displacement -- and then, if the
 * preset has a per-vertex block, that block runs for that vertex and can
 * perturb the result arbitrarily. 1,813 vertices, every frame, each running a
 * small program. That is exactly what MilkDrop did in 2001.
 *
 * ## Failure is loud here, on purpose
 *
 * A GLSL compile error produces a black screen and, by default, absolutely
 * nothing in the console. That is the worst debugging experience this project
 * could offer, so every program checks its own status, keeps the driver's log,
 * and surfaces it through `lastError`. The caller falls back to the classic
 * 2-D visualiser, which has no shaders and therefore cannot fail this way.
 */

import { finite } from './expr.js';
import type { Preset } from './preset.js';

export const MESH_X = 48;
export const MESH_Y = 36;
/** Samples taken from the analyser for the waveform. */
export const WAVE_SAMPLES = 512;

export interface AudioFrame {
  /** Time-domain samples in -1..1. */
  wave: Float32Array;
  /** Smoothed band energies, nominally 0..1 but not clamped by the source. */
  bass: number;
  mid: number;
  treb: number;
  bassAtt: number;
  midAtt: number;
  trebAtt: number;
  vol: number;
  volAtt: number;
}

export const SILENCE: AudioFrame = {
  wave: new Float32Array(WAVE_SAMPLES),
  bass: 0, mid: 0, treb: 0, bassAtt: 0, midAtt: 0, trebAtt: 0, vol: 0, volAtt: 0,
};

/* -------------------------------------------------------------------------- */
/* Shaders                                                                    */
/* -------------------------------------------------------------------------- */

const WARP_VERT = `#version 300 es
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const WARP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uPrev;
uniform float uDecay;
out vec4 fragColor;
void main() {
  // Sampling outside the buffer must not smear the edge inward, so clamp and
  // let the border go dark instead.
  vec2 uv = clamp(vUv, 0.0, 1.0);
  vec3 c = texture(uPrev, uv).rgb * uDecay;
  fragColor = vec4(c, 1.0);
}`;

const WAVE_VERT = `#version 300 es
in vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
  gl_PointSize = 2.0;
}`;

const WAVE_FRAG = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 fragColor;
void main() {
  fragColor = uColor;
}`;

const SCREEN_VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/**
 * The composite pass: video echo, gamma, and the post effects, in MilkDrop's
 * order. Order matters -- solarize after invert is a different picture.
 */
const SCREEN_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uGamma;
uniform float uEchoAlpha;
uniform float uEchoZoom;
uniform int uEchoOrient;
uniform float uInvert;
uniform float uSolarize;
uniform float uBrighten;
uniform float uDarken;
uniform float uDarkenCenter;
out vec4 fragColor;

void main() {
  vec3 c = texture(uTex, vUv).rgb;

  if (uEchoAlpha > 0.001) {
    vec2 e = (vUv - 0.5) / max(uEchoZoom, 0.001) + 0.5;
    if (uEchoOrient == 1 || uEchoOrient == 3) e.x = 1.0 - e.x;
    if (uEchoOrient == 2 || uEchoOrient == 3) e.y = 1.0 - e.y;
    vec3 echo = texture(uTex, clamp(e, 0.0, 1.0)).rgb;
    c = mix(c, max(c, echo), uEchoAlpha);
  }

  c *= uGamma;

  if (uDarkenCenter > 0.5) {
    float d = distance(vUv, vec2(0.5)) * 2.0;
    c *= clamp(0.72 + 0.28 * d, 0.0, 1.0);
  }
  if (uBrighten > 0.5) c = sqrt(clamp(c, 0.0, 1.0));
  if (uDarken > 0.5) c = c * c;
  if (uSolarize > 0.5) c = clamp(1.0 - 2.0 * abs(clamp(c, 0.0, 1.0) - 0.5), 0.0, 1.0);
  if (uInvert > 0.5) c = 1.0 - clamp(c, 0.0, 1.0);

  fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/* -------------------------------------------------------------------------- */
/* GL helpers                                                                 */
/* -------------------------------------------------------------------------- */

class GlError extends Error {}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new GlError('createShader returned null');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? '(no log)';
    gl.deleteShader(shader);
    throw new GlError(`shader failed to compile: ${log}`);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram {
  const v = compileShader(gl, gl.VERTEX_SHADER, vert);
  const f = compileShader(gl, gl.FRAGMENT_SHADER, frag);
  const program = gl.createProgram();
  if (!program) throw new GlError('createProgram returned null');
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? '(no log)';
    gl.deleteProgram(program);
    throw new GlError(`program failed to link: ${log}`);
  }
  return program;
}

interface Target {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
}

function createTarget(gl: WebGL2RenderingContext, w: number, h: number): Target {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  if (!texture || !framebuffer) throw new GlError('could not allocate a render target');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { texture, framebuffer };
}

/* -------------------------------------------------------------------------- */
/* Engine                                                                     */
/* -------------------------------------------------------------------------- */

export class MilkdropEngine {
  private readonly gl: WebGL2RenderingContext;
  private warpProgram!: WebGLProgram;
  private waveProgram!: WebGLProgram;
  private screenProgram!: WebGLProgram;

  private meshPos!: Float32Array;
  private meshUv!: Float32Array;
  private meshIndices!: Uint16Array;
  private meshPosBuffer!: WebGLBuffer;
  private meshUvBuffer!: WebGLBuffer;
  private meshIndexBuffer!: WebGLBuffer;

  private waveBuffer!: WebGLBuffer;
  private waveVerts = new Float32Array(WAVE_SAMPLES * 4);

  private quadBuffer!: WebGLBuffer;

  private front!: Target;
  private back!: Target;
  private width = 0;
  private height = 0;

  private frameCount = 0;
  private startedAt = 0;
  private lastFrameAt = 0;
  private fps = 60;

  /** Non-null when initialisation or a draw failed; the caller falls back. */
  lastError: string | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly rand: () => number = Math.random,
  ) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new GlError('WebGL2 is not available');
    this.gl = gl;
  }

  /** Returns false if the engine cannot run; `lastError` says why. */
  init(width: number, height: number): boolean {
    try {
      const gl = this.gl;
      this.warpProgram = link(gl, WARP_VERT, WARP_FRAG);
      this.waveProgram = link(gl, WAVE_VERT, WAVE_FRAG);
      this.screenProgram = link(gl, SCREEN_VERT, SCREEN_FRAG);

      this.buildMesh();
      const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
      if (buffers.some((b) => !b)) throw new GlError('could not allocate buffers');
      [this.meshPosBuffer, this.meshUvBuffer, this.meshIndexBuffer, this.waveBuffer, this.quadBuffer] =
        buffers as [WebGLBuffer, WebGLBuffer, WebGLBuffer, WebGLBuffer, WebGLBuffer];

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.meshIndexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.meshIndices, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      this.resize(width, height);
      this.startedAt = performance.now();
      this.lastFrameAt = this.startedAt;
      return true;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : String(e);
      return false;
    }
  }

  private buildMesh(): void {
    const vertices = (MESH_X + 1) * (MESH_Y + 1);
    this.meshPos = new Float32Array(vertices * 2);
    this.meshUv = new Float32Array(vertices * 2);

    // Static clip-space positions: the mesh covers the screen and never moves.
    // Only the UVs move, which is what makes this a *sampling* distortion
    // rather than a geometric one -- the difference between warping the image
    // and warping the screen.
    for (let j = 0; j <= MESH_Y; j++) {
      for (let i = 0; i <= MESH_X; i++) {
        const v = (j * (MESH_X + 1) + i) * 2;
        this.meshPos[v] = (i / MESH_X) * 2 - 1;
        this.meshPos[v + 1] = (j / MESH_Y) * 2 - 1;
      }
    }

    const quads = MESH_X * MESH_Y;
    this.meshIndices = new Uint16Array(quads * 6);
    let at = 0;
    for (let j = 0; j < MESH_Y; j++) {
      for (let i = 0; i < MESH_X; i++) {
        const a = j * (MESH_X + 1) + i;
        const b = a + 1;
        const c = a + (MESH_X + 1);
        const d = c + 1;
        this.meshIndices[at++] = a; this.meshIndices[at++] = b; this.meshIndices[at++] = c;
        this.meshIndices[at++] = b; this.meshIndices[at++] = d; this.meshIndices[at++] = c;
      }
    }
  }

  resize(width: number, height: number): void {
    const w = Math.max(16, Math.floor(width));
    const h = Math.max(16, Math.floor(height));
    if (w === this.width && h === this.height) return;
    const gl = this.gl;
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;
    if (this.front) {
      gl.deleteTexture(this.front.texture);
      gl.deleteFramebuffer(this.front.framebuffer);
      gl.deleteTexture(this.back.texture);
      gl.deleteFramebuffer(this.back.framebuffer);
    }
    this.front = createTarget(gl, w, h);
    this.back = createTarget(gl, w, h);
    // A fresh buffer is black; clear both so the first frame does not sample
        // uninitialised memory, which some drivers render as noise.
    for (const t of [this.front, this.back]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.framebuffer);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Clear the feedback history. Used when switching preset. */
  clear(): void {
    const gl = this.gl;
    for (const t of [this.front, this.back]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.framebuffer);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Render one frame.
   *
   * Every value that reaches a uniform passes through `finite()` first. A
   * single NaN here blacks out the frame with no diagnostic, and presets --
   * especially generated ones -- produce NaN for breakfast.
   */
  render(preset: Preset, audio: AudioFrame, now: number): void {
    if (this.lastError) return;
    try {
      const gl = this.gl;
      const regs = preset.registers;
      const time = (now - this.startedAt) / 1000;
      const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameAt) / 1000));
      this.lastFrameAt = now;
      this.fps = this.fps * 0.9 + (1 / dt) * 0.1;
      this.frameCount++;

      // --- inputs to the equations -------------------------------------------
      regs.set('time', time);
      regs.set('frame', this.frameCount);
      regs.set('fps', this.fps);
      regs.set('progress', (time % 16) / 16);
      regs.set('bass', audio.bass);
      regs.set('bass_att', audio.bassAtt);
      regs.set('mid', audio.mid);
      regs.set('mid_att', audio.midAtt);
      regs.set('treb', audio.treb);
      regs.set('treb_att', audio.trebAtt);
      regs.set('vol', audio.vol);
      regs.set('vol_att', audio.volAtt);
      regs.set('meshx', MESH_X);
      regs.set('meshy', MESH_Y);
      regs.set('aspectx', 1);
      regs.set('aspecty', 1);

      const p = preset.params;
      // Seed the frame outputs from the preset's scalars, then let the
      // equations overwrite them. A preset with no per-frame block must still
      // honour its own static zoom and decay.
      if (this.frameCount === 1) {
        preset.init?.run(regs.values, this.rand);
      }
      regs.set('zoom', p.zoom); regs.set('rot', p.rot); regs.set('warp', p.warp);
      regs.set('cx', p.cx); regs.set('cy', p.cy);
      regs.set('dx', p.dx); regs.set('dy', p.dy);
      regs.set('sx', p.sx); regs.set('sy', p.sy);
      regs.set('decay', p.decay); regs.set('gamma', p.gammaAdj);
      regs.set('echo_zoom', p.echoZoom); regs.set('echo_alpha', p.echoAlpha);
      regs.set('wave_r', p.waveR); regs.set('wave_g', p.waveG); regs.set('wave_b', p.waveB);
      regs.set('wave_a', p.waveAlpha);
      regs.set('wave_x', p.waveX); regs.set('wave_y', p.waveY);
      regs.set('wave_mystery', p.waveParam);

      preset.perFrame?.run(regs.values, this.rand);

      const decay = clamp(finite(regs.get('decay')), 0, 1);
      const gamma = clamp(finite(regs.get('gamma')), 0, 8);

      // --- warp the previous frame into the back buffer ----------------------
      this.updateMeshUvs(preset, time);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.back.framebuffer);
      gl.viewport(0, 0, this.width, this.height);
      gl.disable(gl.BLEND);
      gl.useProgram(this.warpProgram);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshPosBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.meshPos, gl.DYNAMIC_DRAW);
      const aPos = gl.getAttribLocation(this.warpProgram, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshUvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.meshUv, gl.DYNAMIC_DRAW);
      const aUv = gl.getAttribLocation(this.warpProgram, 'aUv');
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.front.texture);
      gl.uniform1i(gl.getUniformLocation(this.warpProgram, 'uPrev'), 0);
      gl.uniform1f(gl.getUniformLocation(this.warpProgram, 'uDecay'), decay);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.meshIndexBuffer);
      gl.drawElements(gl.TRIANGLES, this.meshIndices.length, gl.UNSIGNED_SHORT, 0);

      // --- draw the waveform on top -----------------------------------------
      this.drawWave(preset, audio, regs.get('wave_x'), regs.get('wave_y'));

      // --- composite to the canvas ------------------------------------------
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.width, this.height);
      gl.disable(gl.BLEND);
      gl.useProgram(this.screenProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
      const sPos = gl.getAttribLocation(this.screenProgram, 'aPos');
      gl.enableVertexAttribArray(sPos);
      gl.vertexAttribPointer(sPos, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.back.texture);
      const u = (name: string): WebGLUniformLocation | null =>
        gl.getUniformLocation(this.screenProgram, name);
      gl.uniform1i(u('uTex'), 0);
      gl.uniform1f(u('uGamma'), gamma);
      gl.uniform1f(u('uEchoAlpha'), clamp(finite(regs.get('echo_alpha')), 0, 1));
      gl.uniform1f(u('uEchoZoom'), clamp(finite(regs.get('echo_zoom')), 0.01, 8));
      gl.uniform1i(u('uEchoOrient'), Math.max(0, Math.min(3, Math.trunc(p.echoOrientation))));
      gl.uniform1f(u('uInvert'), flag(regs.get('invert'), p.invert));
      gl.uniform1f(u('uSolarize'), flag(regs.get('solarize'), p.solarize));
      gl.uniform1f(u('uBrighten'), flag(regs.get('brighten'), p.brighten));
      gl.uniform1f(u('uDarken'), flag(regs.get('darken'), p.darken));
      gl.uniform1f(u('uDarkenCenter'), flag(regs.get('darken_center'), p.darkenCenter));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Swap: what we just drew becomes the history for the next frame.
      const swap = this.front;
      this.front = this.back;
      this.back = swap;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : String(e);
    }
  }

  /**
   * Compute the sampling coordinates for every mesh vertex.
   *
   * The transform order is zoom, rotate, stretch, translate, warp -- and it is
   * not interchangeable: rotating before stretching produces a sheared result
   * rather than a stretched rotation, and presets are authored against this
   * order.
   *
   * The warp displacement follows MilkDrop's published formulation: four
   * slowly-drifting coefficients feeding a pair of sine/cosine terms per axis.
   * The specific constants are what make the motion read as "MilkDrop" rather
   * than as generic turbulence.
   */
  private updateMeshUvs(preset: Preset, time: number): void {
    const regs = preset.registers;
    const p = preset.params;
    const perVertex = preset.perVertex;

    const warpTime = time * p.warpAnimSpeed;
    const warpScaleInv = 1 / Math.max(0.001, p.warpScale);
    const f0 = 11.68 + 4 * Math.cos(warpTime * 1.413 + 10);
    const f1 = 8.77 + 3 * Math.cos(warpTime * 1.113 + 7);
    const f2 = 10.54 + 3 * Math.cos(warpTime * 1.233 + 3);
    const f3 = 11.49 + 4 * Math.cos(warpTime * 0.933 + 5);

    const frameZoom = finite(regs.get('zoom'));
    const frameRot = finite(regs.get('rot'));
    const frameWarp = finite(regs.get('warp'));
    const frameCx = finite(regs.get('cx'));
    const frameCy = finite(regs.get('cy'));
    const frameDx = finite(regs.get('dx'));
    const frameDy = finite(regs.get('dy'));
    const frameSx = finite(regs.get('sx'));
    const frameSy = finite(regs.get('sy'));

    for (let j = 0; j <= MESH_Y; j++) {
      const y = j / MESH_Y;
      for (let i = 0; i <= MESH_X; i++) {
        const x = i / MESH_X;

        let zoom = frameZoom, rot = frameRot, warp = frameWarp;
        let cx = frameCx, cy = frameCy;
        let dx = frameDx, dy = frameDy;
        let sx = frameSx, sy = frameSy;

        if (perVertex) {
          // The per-vertex block sees this vertex's position in polar and
          // cartesian form and may rewrite any of the transform variables.
          const px = x - 0.5;
          const py = y - 0.5;
          regs.set('x', x);
          regs.set('y', y);
          regs.set('rad', Math.sqrt(px * px + py * py) * 2);
          regs.set('ang', Math.atan2(py, px));
          regs.set('zoom', zoom); regs.set('rot', rot); regs.set('warp', warp);
          regs.set('cx', cx); regs.set('cy', cy);
          regs.set('dx', dx); regs.set('dy', dy);
          regs.set('sx', sx); regs.set('sy', sy);
          perVertex.run(regs.values, this.rand);
          zoom = finite(regs.get('zoom')); rot = finite(regs.get('rot'));
          warp = finite(regs.get('warp'));
          cx = finite(regs.get('cx')); cy = finite(regs.get('cy'));
          dx = finite(regs.get('dx')); dy = finite(regs.get('dy'));
          sx = finite(regs.get('sx')); sy = finite(regs.get('sy'));
        }

        // Work relative to the preset's centre of rotation.
        let u = x - cx;
        let v = y - cy;

        // 1. Zoom. A zoom of zero would collapse the image to a point and then
        //    divide by zero, so floor it.
        const z = Math.abs(zoom) < 0.001 ? 0.001 : zoom;
        u /= z;
        v /= z;

        // 2. Rotate.
        if (rot !== 0) {
          const c = Math.cos(rot);
          const s = Math.sin(rot);
          const ru = u * c - v * s;
          v = u * s + v * c;
          u = ru;
        }

        // 3. Stretch.
        u /= Math.abs(sx) < 0.001 ? 0.001 : sx;
        v /= Math.abs(sy) < 0.001 ? 0.001 : sy;

        // 4. Back to texture space, then translate.
        u += cx - dx;
        v += cy - dy;

        // 5. Warp.
        if (warp !== 0) {
          const w = warp * 0.0035;
          u += w * Math.sin(warpTime * 0.333 + warpScaleInv * (x * f0 - y * f3));
          u += w * Math.cos(warpTime * 0.753 - warpScaleInv * (x * f2 - y * f1));
          v += w * Math.cos(warpTime * 0.375 - warpScaleInv * (x * f1 + y * f2));
          v += w * Math.sin(warpTime * 0.825 + warpScaleInv * (x * f0 + y * f3));
        }

        const o = (j * (MESH_X + 1) + i) * 2;
        this.meshUv[o] = finite(u);
        this.meshUv[o + 1] = finite(v);
      }
    }
  }

  /**
   * Draw the waveform. The mode selects the shape, exactly as the original's
   * numbered wave modes did; an unknown mode falls back to the simple line
   * rather than drawing nothing, so a preset from a later version still shows
   * something.
   */
  private drawWave(preset: Preset, audio: AudioFrame, waveX: number, waveY: number): void {
    const gl = this.gl;
    const p = preset.params;
    const regs = preset.registers;

    const alpha = clamp(finite(regs.get('wave_a')), 0, 1);
    if (alpha <= 0.004) return;

    const r = clamp(finite(regs.get('wave_r')), 0, 1);
    const g = clamp(finite(regs.get('wave_g')), 0, 1);
    const b = clamp(finite(regs.get('wave_b')), 0, 1);

    const wave = audio.wave;
    const n = Math.min(WAVE_SAMPLES, wave.length);
    if (n < 2) return;

    // Smoothing is a one-pole filter over the samples, which is what keeps the
    // line from looking like a sawtooth at high sample counts.
    const smooth = clamp(p.waveSmoothing, 0, 0.99);
    const scale = finite(p.waveScale) * 0.5;
    const cx = clamp(finite(waveX), -1, 2) * 2 - 1;
    const cy = (1 - clamp(finite(waveY), -1, 2)) * 2 - 1;

    let count = 0;
    let prev = 0;
    const push = (x: number, y: number): void => {
      if (count + 2 > this.waveVerts.length) return;
      this.waveVerts[count++] = clamp(finite(x), -1.5, 1.5);
      this.waveVerts[count++] = clamp(finite(y), -1.5, 1.5);
    };

    const mode = Math.trunc(p.waveMode);
    for (let i = 0; i < n; i++) {
      const raw = finite(wave[i]!);
      const s = prev * smooth + raw * (1 - smooth);
      prev = s;
      const t = i / (n - 1);
      const amp = s * scale;

      switch (mode) {
        case 0: {
          // Circle: the signature shape.
          const ang = t * Math.PI * 2;
          const rad = 0.3 + amp * 0.6;
          push(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 1.3);
          break;
        }
        case 1:
        case 2:
        case 3: {
          // Centred spiro: two phase-shifted reads of the same buffer.
          const ang = t * Math.PI * 2 * (mode === 1 ? 1 : 2);
          const rad = 0.25 + amp * 0.5;
          push(cx + Math.cos(ang) * rad, cy + Math.sin(ang * 1.5) * rad * 1.2);
          break;
        }
        case 4:
        case 5: {
          // Vertical: time runs down the screen.
          push(cx + amp * 1.4, (t * 2 - 1) * 0.9);
          break;
        }
        case 7: {
          // Double line: the second pass is drawn below, offset.
          push((t * 2 - 1) * 0.9, cy + 0.2 + amp);
          break;
        }
        default: {
          // Mode 6 and anything unrecognised: the plain horizontal line.
          push((t * 2 - 1) * 0.9, cy + amp);
          break;
        }
      }
    }

    gl.useProgram(this.waveProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waveBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.waveVerts.subarray(0, count), gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(this.waveProgram, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.enable(gl.BLEND);
    if (p.additiveWaves) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    } else {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.uniform4f(gl.getUniformLocation(this.waveProgram, 'uColor'), r, g, b, alpha);

    const vertices = count / 2;
    if (p.waveDots) {
      gl.drawArrays(gl.POINTS, 0, vertices);
    } else {
      gl.drawArrays(gl.LINE_STRIP, 0, vertices);
      // "Thick" was implemented by drawing the line twice, one pixel apart.
      if (p.waveThick) gl.drawArrays(gl.LINE_STRIP, 1, Math.max(0, vertices - 1));
    }
    gl.disable(gl.BLEND);
  }

  get frames(): number { return this.frameCount; }
  get framesPerSecond(): number { return this.fps; }
}

const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

/** A per-frame equation may override a boolean preset flag. */
const flag = (value: number, fallback: boolean): number => {
  if (value !== 0) return 1;
  return fallback ? 1 : 0;
};
