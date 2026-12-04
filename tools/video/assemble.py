"""Compose the final demo: recorded app + evidence cards + mixed audio."""
import json, subprocess, glob, sys

m = json.load(open('mix.json'))
TOTAL = m['total']
by = {s['name']: s for s in m['segments']}

src = sorted(glob.glob('video/*.webm'))
if not src:
    sys.exit('no recording found in video/')
SRC = src[0]

# Full-frame cuts to real evidence, timed to the narration that describes it.
CARDS = [
    ('cards/01-tests.png',    by['08-silent']['start'] - 0.25, by['09-poison']['start'] - 0.5),
    ('cards/02-property.png', by['09-poison']['start'] - 0.25, by['10-close']['start'] - 0.5),
    ('cards/03-kiro.png',     by['10-close']['start'] - 0.25, by['10-close']['start'] + 10.5),
]

inputs = ['-i', SRC]
for path, _, _ in CARDS:
    inputs += ['-loop', '1', '-i', path]
inputs += ['-i', 'audio.wav']

f = []
# Normalise the capture: fixed rate, exact length, gentle grade.
f.append(f"[0:v]fps=30,scale=1280:720:flags=lanczos,setsar=1,"
         f"trim=0:{TOTAL},setpts=PTS-STARTPTS,"
         f"eq=contrast=1.04:saturation=1.06[app]")

prev = 'app'
for i, (_, start, end) in enumerate(CARDS, start=1):
    # Two things that are easy to get wrong here, both of which look like a
    # rendering bug rather than a mistake in the filtergraph:
    #
    #   format=yuva420p  -- fade's alpha=1 needs a pixel format that HAS an
    #     alpha plane, or the fade silently does nothing useful.
    #
    #   setpts=...+start/TB  -- overlay aligns its inputs BY TIMESTAMP. A card
    #     trimmed to 0..18s has already ended by the time the main video
    #     reaches 107s, so overlay holds its final frame -- which, after the
    #     fade-out, is transparent. The card must be shifted onto the output
    #     timeline, not merely enabled on it.
    f.append(f"[{i}:v]fps=30,scale=1280:720,setsar=1,format=yuva420p,"
             f"trim=0:{end-start},setpts=PTS-STARTPTS,"
             f"fade=t=in:st=0:d=0.35:alpha=1,fade=t=out:st={end-start-0.35}:d=0.35:alpha=1,"
             f"setpts=PTS+{start}/TB[c{i}]")
    out = f'ov{i}'
    f.append(f"[{prev}][c{i}]overlay=0:0:enable='between(t,{start},{end})'[{out}]")
    prev = out

# Open from black, close to black.
f.append(f"[{prev}]fade=t=in:st=0:d=1.0,fade=t=out:st={TOTAL-2.0}:d=2.0[v]")

cmd = ['ffmpeg', '-y', '-v', 'error', '-stats', *inputs,
       '-filter_complex', ';'.join(f),
       '-map', '[v]', '-map', f'{len(CARDS)+1}:a',
       '-c:v', 'libx264', '-preset', 'slow', '-crf', '19',
       '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.0',
       '-g', '60', '-movflags', '+faststart',
       '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
       '-t', str(TOTAL), 'nullwave-demo.mp4']

print('encoding...')
subprocess.run(cmd, check=True)

info = subprocess.run(['ffprobe','-v','error','-show_entries',
                       'format=duration,size:stream=codec_name,width,height,r_frame_rate',
                       '-of','default=nw=1','nullwave-demo.mp4'],
                      capture_output=True, text=True).stdout
print(info)
