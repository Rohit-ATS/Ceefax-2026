/**
 * The bundled preset corpus.
 * ----------------------------------------------------------------------------
 * These are ORIGINAL presets, written for this project in the .milk format.
 * None is copied from the MilkDrop distribution or from any preset pack: the
 * historical corpus is other people's creative work, much of it still under
 * copyright, and shipping it would be taking art rather than reviving a format.
 *
 * What we revive is the FORMAT. Drop a real `.milk` file on the window and it
 * runs -- that is the resurrection, and it is why the parser matters more than
 * the presets.
 *
 * NOTE ON BAND VALUES. `bass`, `mid`, `treb` and `vol` arrive NORMALISED, so
 * typical music sits at 1.0 and a kick reaches 2 or 3 -- the convention the
 * historical corpus is written against (see `src/audio/engine.ts`). Reactive
 * lines are therefore written against the DELTA, `0.05*(bass - 1)`, not against
 * the level. An early draft of this file used `0.09*bass`, which with a
 * normalised input is a constant: the preset loaded, ran, and rendered a still
 * image.
 *
 * Each one below is also a readable example of the dialect, which is the other
 * reason to hand-write them: a generated preset is validated against the same
 * compiler these go through, so the corpus doubles as the reference for what
 * good output looks like.
 */

export interface CorpusEntry {
  name: string;
  /** One line on what it is doing, shown in the preset browser. */
  note: string;
  source: string;
}

export const CORPUS: readonly CorpusEntry[] = [
  {
    name: 'Geiss - Tunnel of Hope',
    note: 'Pure inward zoom. The simplest preset that still reads as MilkDrop.',
    source: `[preset00]
fRating=5
fDecay=0.970
fGammaAdj=1.300
nWaveMode=0
bAdditiveWaves=1
fWaveAlpha=0.900
fWaveScale=1.300
fWaveSmoothing=0.750
wave_r=0.900
wave_g=0.600
wave_b=1.000
zoom=1.018
rot=0.002
warp=0.200
sx=1.000
sy=1.000
per_frame_1=zoom = 1.018 + 0.014*(bass_att - 1)
per_frame_2=rot = 0.002 + 0.004*sin(time*0.21)
per_frame_3=wave_r = 0.6 + 0.4*sin(time*0.41)
per_frame_4=wave_g = 0.6 + 0.4*sin(time*0.33 + 2)
per_frame_5=wave_b = 0.6 + 0.4*sin(time*0.27 + 4)
per_frame_6=decay = min(0.990, 0.962 + 0.012*treb_att)
`,
  },
  {
    name: 'Rotary Phase',
    note: 'Per-vertex rotation that increases with radius, so the image shears into a spiral.',
    source: `[preset00]
fRating=4
fDecay=0.982
fGammaAdj=1.150
nWaveMode=2
bAdditiveWaves=1
fWaveAlpha=0.700
fWaveScale=1.000
fWaveSmoothing=0.800
wave_r=1.000
wave_g=0.850
wave_b=0.400
zoom=1.004
warp=0.600
fWarpAnimSpeed=0.700
per_frame_1=q1 = 0.5 + 0.5*sin(time*0.17)
per_frame_2=q2 = bass_att - 1
per_frame_3=wave_g = 0.5 + 0.5*sin(time*0.6)
per_frame_4=decay = min(0.992, 0.972 + 0.008*mid_att)
per_vertex_1=rot = rot + 0.06*rad*(q1 - 0.5)
per_vertex_2=zoom = zoom + 0.02*sin(rad*8 - time*1.4)*q2
`,
  },
  {
    name: 'Bass Bloom',
    note: 'Zoom driven entirely by the low band. Silence holds still; a kick punches a hole.',
    source: `[preset00]
fRating=4
fDecay=0.955
fGammaAdj=1.400
nWaveMode=0
bAdditiveWaves=1
bDarkenCenter=1
fWaveAlpha=1.000
fWaveScale=1.800
fWaveSmoothing=0.650
wave_r=1.000
wave_g=0.300
wave_b=0.200
zoom=1.000
warp=0.100
per_frame_1=zoom = 1.0 + 0.05*max(0, bass - 1)
per_frame_2=wave_r = min(1, 0.5 + 0.3*bass)
per_frame_3=wave_b = min(1, 0.2 + 0.3*treb)
per_frame_4=rot = 0.01*sin(time*0.4)
per_frame_5=decay = max(0.930, 0.975 - 0.030*max(0, bass - 1))
per_frame_6=echo_alpha = min(0.5, 0.25*max(0, bass_att - 1))
per_frame_7=echo_zoom = 1.3
`,
  },
  {
    name: 'Octopus Drift',
    note: 'An angular warp field: eight arms that rotate independently of the zoom.',
    source: `[preset00]
fRating=5
fDecay=0.988
fGammaAdj=1.200
nWaveMode=3
bAdditiveWaves=1
bWaveThick=1
fWaveAlpha=0.600
fWaveScale=0.900
fWaveSmoothing=0.850
wave_r=0.400
wave_g=1.000
wave_b=0.800
zoom=1.002
warp=1.400
fWarpScale=1.800
fWarpAnimSpeed=0.450
per_frame_1=q1 = time*0.3
per_frame_2=q2 = 0.5 + 0.5*sin(time*0.11)
per_frame_3=wave_r = 0.3 + 0.3*sin(time*0.7)
per_frame_4=warp = 1.2 + 0.5*(mid_att - 1)
per_vertex_1=dx = dx + 0.004*sin(ang*8 + q1)*rad
per_vertex_2=dy = dy + 0.004*cos(ang*8 + q1)*rad
per_vertex_3=zoom = zoom + 0.006*q2*cos(ang*4)
`,
  },
  {
    name: 'Slow Burn',
    note: 'Very high decay: the image barely fades, so motion accumulates into long trails.',
    source: `[preset00]
fRating=4
fDecay=0.996
fGammaAdj=1.050
nWaveMode=6
bAdditiveWaves=1
fWaveAlpha=0.350
fWaveScale=2.200
fWaveSmoothing=0.900
wave_r=1.000
wave_g=0.700
wave_b=0.100
zoom=1.001
rot=0.0008
warp=0.350
per_frame_1=zoom = 1.0008 + 0.003*(vol_att - 1)
per_frame_2=rot = 0.0008*sin(time*0.09)
per_frame_3=dx = 0.0012*sin(time*0.23)
per_frame_4=dy = 0.0012*cos(time*0.19)
per_frame_5=wave_g = 0.5 + 0.5*sin(time*0.13)
`,
  },
  {
    name: 'Checkerboard Collapse',
    note: 'Per-vertex zoom alternating on a grid, which folds the image into tiles.',
    source: `[preset00]
fRating=3
fDecay=0.975
fGammaAdj=1.250
nWaveMode=4
bAdditiveWaves=1
fWaveAlpha=0.800
fWaveScale=1.100
fWaveSmoothing=0.700
wave_r=0.200
wave_g=0.900
wave_b=1.000
zoom=1.000
warp=0.200
bBrighten=1
per_frame_1=q1 = 4 + 2*sin(time*0.14)
per_frame_2=decay = min(0.990, 0.962 + 0.012*treb_att)
per_frame_3=wave_b = 0.6 + 0.4*sin(time*0.5)
per_vertex_1=q2 = sin(x*q1*6.283)*sin(y*q1*6.283)
per_vertex_2=zoom = zoom + 0.014*q2
per_vertex_3=rot = rot + 0.01*sign(q2)
`,
  },
  {
    name: 'Mono No Aware',
    note: 'Solarised, desaturating, and slowly losing the plot. The sad one.',
    source: `[preset00]
fRating=5
fDecay=0.990
fGammaAdj=1.100
nWaveMode=0
bAdditiveWaves=0
bSolarize=1
fWaveAlpha=0.500
fWaveScale=1.400
fWaveSmoothing=0.880
wave_r=0.700
wave_g=0.700
wave_b=0.750
zoom=0.998
rot=-0.0015
warp=0.800
fWarpAnimSpeed=0.300
per_frame_1=zoom = 0.998 - 0.003*(bass_att - 1)
per_frame_2=rot = -0.0015 + 0.002*sin(time*0.07)
per_frame_3=warp = 0.8 + 0.4*sin(time*0.05)
per_frame_4=echo_alpha = 0.25
per_frame_5=echo_zoom = 0.985
per_frame_6=echo_orient = 3
`,
  },
  {
    name: 'The Llama Is Not Well',
    note: 'The haunted preset. Inverts on the beat and drifts off centre. For October.',
    source: `[preset00]
fRating=5
fDecay=0.968
fGammaAdj=1.350
nWaveMode=7
bAdditiveWaves=1
bWaveThick=1
fWaveAlpha=0.900
fWaveScale=1.600
fWaveSmoothing=0.600
wave_r=0.800
wave_g=0.100
wave_b=0.150
zoom=1.010
warp=1.100
cx=0.500
cy=0.500
per_frame_1=q1 = above(bass, 1.45)
per_frame_2=invert = q1
per_frame_3=zoom = 1.010 + 0.03*q1
per_frame_4=cx = 0.5 + 0.06*sin(time*0.31)
per_frame_5=cy = 0.5 + 0.06*cos(time*0.23)
per_frame_6=rot = 0.004*sin(time*0.6) + 0.02*q1
per_frame_7=wave_r = 0.6 + 0.4*q1
per_frame_8=decay = 0.96 + 0.03*(1 - q1)
per_vertex_1=warp = warp + 0.6*sin(rad*12 - time*2)
`,
  },
];

/** Names only, for the preset browser's initial render. */
export const CORPUS_NAMES: readonly string[] = CORPUS.map((p) => p.name);
