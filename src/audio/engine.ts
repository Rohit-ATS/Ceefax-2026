/**
 * The audio graph: sources, the ten-band equaliser, and band analysis.
 * ----------------------------------------------------------------------------
 *   source -> preamp -> [10 peaking filters in series] -> balance -> volume
 *                                                            |
 *                                                        analyser -> visualiser
 *
 * The filters are a genuine series chain of `BiquadFilterNode`s at the ten
 * frequencies printed on the original equaliser window, not a cosmetic control
 * surface. Moving a slider changes the sound.
 *
 * ## The one number that decides whether real presets work
 *
 * MilkDrop does not hand the visualiser raw band energy. It divides each band
 * by a long-running average of itself, so `bass` sits around **1.0** for music
 * at any volume, and a kick pushes it to 2 or 3. Every preset in the historical
 * corpus is written against that convention:
 *
 *     zoom = 1.0 + 0.04*(bass - 1)
 *
 * If we handed over a 0..1 level instead, that line would be a constant and
 * thousands of presets would render as a still image. The normalisation below
 * is therefore not a nicety -- it is the difference between a player that runs
 * the format and a player that merely parses it.
 */

import { EQ_BANDS } from '../skin/sprites.js';
import { WAVE_SAMPLES, type AudioFrame } from '../milkdrop/engine.js';
import { composeTrack, DEFAULT_TRACK, type Track } from './compose.js';

export type TransportState = 'stopped' | 'playing' | 'paused';

export interface TrackInfo {
  title: string;
  /** Seconds, or 0 when unknown. */
  duration: number;
  /** Nominal kbps for the display. Synthesised sources report their own rate. */
  kbps: number;
  khz: number;
  channels: number;
}

/** A band's smoothed state. */
interface Band {
  /** Long-run average of raw energy, the normalisation denominator. */
  average: number;
  /** Current normalised value. */
  value: number;
  /** Attenuated (slower) normalised value. */
  att: number;
}

const newBand = (): Band => ({ average: 0.08, value: 1, att: 1 });

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private buffer: AudioBuffer | null = null;

  private preamp!: GainNode;
  private filters: BiquadFilterNode[] = [];
  private balanceNode!: StereoPannerNode;
  private volumeNode!: GainNode;
  private analyser!: AnalyserNode;

  private freqData = new Uint8Array(0);
  private timeData = new Float32Array(0);
  private waveOut = new Float32Array(WAVE_SAMPLES);

  private bands = { bass: newBand(), mid: newBand(), treb: newBand(), vol: newBand() };

  private state: TransportState = 'stopped';
  /** Context time at which the current playback started. */
  private startedAt = 0;
  /** Offset into the buffer that playback started from. */
  private offset = 0;

  private eqGains = new Array(EQ_BANDS.length).fill(0) as number[];
  private eqEnabled = false;
  private preampGain = 0;

  info: TrackInfo = { title: 'Nullwave', duration: 0, kbps: 0, khz: 0, channels: 2 };

  /**
   * The graph is built lazily: browsers refuse to start an AudioContext before
   * a user gesture, and constructing one on page load leaves it suspended with
   * no obvious way back.
   */
  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    this.ctx = ctx;

    this.preamp = ctx.createGain();
    this.preamp.gain.value = 1;

    this.filters = EQ_BANDS.map((frequency, i) => {
      const filter = ctx.createBiquadFilter();
      // Peaking at every band, including the ends. Shelving filters at the
      // extremes would be better engineering and worse history: the original
      // was ten peaking bands and its sound comes from that.
      filter.type = 'peaking';
      filter.frequency.value = frequency;
      // Q chosen so adjacent bands overlap rather than comb.
      filter.Q.value = i === 0 || i === EQ_BANDS.length - 1 ? 0.7 : 1.1;
      filter.gain.value = 0;
      return filter;
    });

    this.balanceNode = ctx.createStereoPanner();
    this.volumeNode = ctx.createGain();
    this.volumeNode.gain.value = 0.78;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.55;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Float32Array(this.analyser.fftSize);

    // Chain the filters in series, then split to output and analysis.
    let node: AudioNode = this.preamp;
    for (const filter of this.filters) {
      node.connect(filter);
      node = filter;
    }
    node.connect(this.balanceNode);
    this.balanceNode.connect(this.volumeNode);
    this.volumeNode.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    return ctx;
  }

  get transportState(): TransportState { return this.state; }
  get hasMedia(): boolean { return this.buffer !== null; }
  get sampleRate(): number { return this.ctx?.sampleRate ?? 0; }

  /** Load the synthesised built-in track. */
  async loadBuiltIn(): Promise<void> {
    const ctx = this.ensureContext();
    const track: Track = composeTrack({ ...DEFAULT_TRACK, sampleRate: ctx.sampleRate });
    const buffer = ctx.createBuffer(2, track.left.length, track.sampleRate);
    buffer.copyToChannel(track.left, 0);
    buffer.copyToChannel(track.right, 1);
    this.buffer = buffer;
    this.offset = 0;
    this.info = {
      title: track.title,
      duration: track.duration,
      // Synthesised, so there is no bitrate. Reporting the true PCM rate is
      // more honest than inventing an MP3 number for the display.
      kbps: Math.round((track.sampleRate * 2 * 32) / 1000),
      khz: Math.round(track.sampleRate / 1000),
      channels: 2,
    };
  }

  /** Load a file the user dropped in. Never uploaded anywhere. */
  async loadFile(file: File): Promise<void> {
    const ctx = this.ensureContext();
    const bytes = await file.arrayBuffer();
    const buffer = await ctx.decodeAudioData(bytes);
    this.buffer = buffer;
    this.offset = 0;
    this.info = {
      title: file.name.replace(/\.[^.]+$/, ''),
      duration: buffer.duration,
      kbps: Math.round((file.size * 8) / Math.max(1, buffer.duration) / 1000),
      khz: Math.round(buffer.sampleRate / 1000),
      channels: buffer.numberOfChannels,
    };
  }

  /** Use the microphone as the source, for visualising the room. */
  async loadMicrophone(): Promise<void> {
    const ctx = this.ensureContext();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.stopSource();
    this.buffer = null;
    const mic = ctx.createMediaStreamSource(stream);
    mic.connect(this.preamp);
    this.state = 'playing';
    this.info = {
      title: 'Line in', duration: 0,
      kbps: 0, khz: Math.round(ctx.sampleRate / 1000), channels: 1,
    };
  }

  private stopSource(): void {
    if (this.source) {
      try { this.source.stop(); } catch { /* already stopped */ }
      this.source.disconnect();
      this.source = null;
    }
  }

  async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') await ctx.resume();
    if (!this.buffer) return;
    if (this.state === 'playing') return;

    this.stopSource();
    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    source.loop = true;
    source.connect(this.preamp);
    source.start(0, this.offset % this.buffer.duration);
    this.source = source;
    this.startedAt = ctx.currentTime;
    this.state = 'playing';
  }

  pause(): void {
    if (this.state !== 'playing' || !this.ctx) return;
    this.offset = this.position;
    this.stopSource();
    this.state = 'paused';
  }

  stop(): void {
    this.stopSource();
    this.offset = 0;
    this.state = 'stopped';
  }

  async togglePlay(): Promise<void> {
    if (this.state === 'playing') this.pause();
    else await this.play();
  }

  /** Seek to a fraction of the track. */
  async seekFraction(fraction: number): Promise<void> {
    if (!this.buffer) return;
    const target = Math.max(0, Math.min(1, fraction)) * this.buffer.duration;
    this.offset = target;
    if (this.state === 'playing') {
      this.state = 'paused';
      await this.play();
    }
  }

  /** Current playback position in seconds. */
  get position(): number {
    if (!this.ctx || !this.buffer) return 0;
    if (this.state !== 'playing') return this.offset;
    const elapsed = this.ctx.currentTime - this.startedAt;
    return (this.offset + elapsed) % this.buffer.duration;
  }

  get duration(): number { return this.buffer?.duration ?? 0; }

  /* ------------------------------------------------------------------ */
  /* Mixer                                                              */
  /* ------------------------------------------------------------------ */

  /** 0..1 */
  setVolume(value: number): void {
    this.ensureContext();
    // Perceptual rather than linear: a linear gain slider spends most of its
    // travel in a range that sounds identical.
    const v = Math.max(0, Math.min(1, value));
    this.volumeNode.gain.value = v * v;
  }

  get volume(): number {
    if (!this.ctx) return 0.78;
    return Math.sqrt(this.volumeNode.gain.value);
  }

  /** -1..1 */
  setBalance(value: number): void {
    this.ensureContext();
    this.balanceNode.pan.value = Math.max(-1, Math.min(1, value));
  }

  get balance(): number { return this.ctx ? this.balanceNode.pan.value : 0; }

  /** Band gain in decibels, -12..+12, as the original's travel allowed. */
  setBandGain(index: number, db: number): void {
    this.ensureContext();
    const clamped = Math.max(-12, Math.min(12, db));
    this.eqGains[index] = clamped;
    const filter = this.filters[index];
    if (filter) filter.gain.value = this.eqEnabled ? clamped : 0;
  }

  getBandGain(index: number): number { return this.eqGains[index] ?? 0; }

  setPreamp(db: number): void {
    this.ensureContext();
    this.preampGain = Math.max(-12, Math.min(12, db));
    this.preamp.gain.value = this.eqEnabled ? Math.pow(10, this.preampGain / 20) : 1;
  }

  get preampDb(): number { return this.preampGain; }

  setEqEnabled(on: boolean): void {
    this.ensureContext();
    this.eqEnabled = on;
    this.filters.forEach((filter, i) => {
      filter.gain.value = on ? this.eqGains[i] ?? 0 : 0;
    });
    this.preamp.gain.value = on ? Math.pow(10, this.preampGain / 20) : 1;
  }

  get equaliserEnabled(): boolean { return this.eqEnabled; }

  resetEq(): void {
    this.eqGains = this.eqGains.map(() => 0);
    this.setPreamp(0);
    this.filters.forEach((f) => { f.gain.value = 0; });
  }

  /* ------------------------------------------------------------------ */
  /* Analysis                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Sample the analyser and produce one frame for the visualiser.
   *
   * `dt` seconds since the last call; the smoothing is time-based so the
   * visuals do not change character with frame rate.
   */
  frame(dt: number): AudioFrame {
    if (!this.ctx) {
      return {
        wave: this.waveOut, bass: 1, mid: 1, treb: 1,
        bassAtt: 1, midAtt: 1, trebAtt: 1, vol: 1, volAtt: 1,
      };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getFloatTimeDomainData(this.timeData);

    // Decimate the time-domain data to the visualiser's sample count.
    const step = this.timeData.length / WAVE_SAMPLES;
    for (let i = 0; i < WAVE_SAMPLES; i++) {
      this.waveOut[i] = this.timeData[Math.floor(i * step)] ?? 0;
    }

    const nyquist = this.ctx.sampleRate / 2;
    const bins = this.freqData.length;
    const binFor = (hz: number): number =>
      Math.max(0, Math.min(bins - 1, Math.round((hz / nyquist) * bins)));

    const energy = (lo: number, hi: number): number => {
      const a = binFor(lo);
      const b = Math.max(a + 1, binFor(hi));
      let sum = 0;
      for (let i = a; i < b; i++) sum += this.freqData[i]! / 255;
      return sum / (b - a);
    };

    // The band edges MilkDrop used.
    const raw = {
      bass: energy(20, 250),
      mid: energy(250, 2000),
      treb: energy(2000, 10000),
      vol: energy(20, 10000),
    };

    const out: Record<keyof typeof raw, { value: number; att: number }> =
      { bass: { value: 1, att: 1 }, mid: { value: 1, att: 1 }, treb: { value: 1, att: 1 }, vol: { value: 1, att: 1 } };

    for (const key of Object.keys(raw) as Array<keyof typeof raw>) {
      const band = this.bands[key];
      const r = raw[key];

      // Long-run average: slow enough to survive a quiet passage, fast enough
      // to adapt between tracks. This is the normalisation denominator.
      const averageRate = 1 - Math.exp(-dt / 12);
      band.average += (r - band.average) * averageRate;
      const denominator = Math.max(0.02, band.average);

      // Normalised so that typical material sits at 1.0, and clamped: a preset
      // multiplying by an unbounded value produces geometry off the screen.
      band.value = Math.max(0, Math.min(8, r / denominator));

      const attRate = 1 - Math.exp(-dt / 0.25);
      band.att += (band.value - band.att) * attRate;

      out[key] = { value: band.value, att: band.att };
    }

    return {
      wave: this.waveOut,
      bass: out.bass.value, bassAtt: out.bass.att,
      mid: out.mid.value, midAtt: out.mid.att,
      treb: out.treb.value, trebAtt: out.treb.att,
      vol: out.vol.value, volAtt: out.vol.att,
    };
  }

  /** Spectrum for the classic bar visualiser, 0..1 per bar. */
  spectrum(bars: number): Float32Array {
    const out = new Float32Array(bars);
    if (!this.ctx) return out;
    const bins = this.freqData.length;
    for (let i = 0; i < bars; i++) {
      // Logarithmic bar spacing: linear bins put almost everything in the
      // first two bars and look broken.
      const lo = Math.floor(Math.pow(i / bars, 2.1) * bins);
      const hi = Math.max(lo + 1, Math.floor(Math.pow((i + 1) / bars, 2.1) * bins));
      let peak = 0;
      for (let b = lo; b < hi && b < bins; b++) peak = Math.max(peak, this.freqData[b]! / 255);
      out[i] = peak;
    }
    return out;
  }

  /** Time-domain samples for the oscilloscope. */
  oscilloscope(points: number): Float32Array {
    const out = new Float32Array(points);
    if (!this.ctx) return out;
    const step = this.timeData.length / points;
    for (let i = 0; i < points; i++) out[i] = this.timeData[Math.floor(i * step)] ?? 0;
    return out;
  }
}
