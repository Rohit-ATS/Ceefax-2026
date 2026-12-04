"""
Lay the narration on a timeline, duck the music under it, write audio.wav.

This is the step between `narrate.py` and `assemble.py`, and it is also where
the video's timing is decided: `assemble.py` places the evidence cards from
the segment start times written here, so the cards land on the sentences that
describe them without anybody holding a stopwatch.

The music is the player's own generator (`npm run make:track`), not a track
from anywhere. That is the whole reason this video cannot be claimed.
"""
import json
import os
import subprocess
import sys

VOICE_DIR, PROC_DIR = 'vo', 'proc'
MUSIC = 'music.wav'
OUT = 'audio.wav'

LEAD = 2.0      # silence before the first word, so it does not start abruptly
GAP = 0.556     # between segments: a breath, not a pause
TAIL = 3.0      # music alone under the closing fade
TEMPO = 1.08    # the stock voice reads a little slowly for a 3-minute limit

# Loudness targets. -18 LUFS integrated leaves room for the music underneath
# without either of them clipping once they are summed.
VOICE_NORM = 'loudnorm=I=-18:TP=-2.0:LRA=11'


def duration(path: str) -> float:
    out = subprocess.run(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
         '-of', 'csv=p=0', path],
        capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def main() -> int:
    segments = json.load(open('narration.json', encoding='utf-8'))
    os.makedirs(PROC_DIR, exist_ok=True)

    # 1. Each segment to 48 kHz stereo WAV, sped up slightly and normalised.
    records, cursor = [], LEAD
    for name, _text in segments:
        src = os.path.join(VOICE_DIR, f'{name}.mp3')
        if not os.path.exists(src):
            sys.exit(f'missing {src} -- run narrate.py first')
        dst = os.path.join(PROC_DIR, f'{name}.wav')
        subprocess.run(
            ['ffmpeg', '-y', '-v', 'error', '-i', src,
             '-af', f'atempo={TEMPO},{VOICE_NORM}',
             '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', dst], check=True)
        d = duration(dst)
        records.append({'name': name, 'file': dst.replace(os.sep, '/'),
                        'start': round(cursor, 3), 'dur': round(d, 3)})
        cursor += d + GAP
        print(f'  {name:16} {d:6.2f}s  at {records[-1]["start"]:7.2f}s')

    total = round(cursor - GAP + TAIL, 2)

    # 2. One voice bus: every segment delayed to its start, then summed.
    #    amix would divide by the input count and duck the whole bus every
    #    time another input appears, so the segments are summed instead --
    #    they never overlap, so there is nothing to average.
    inputs, parts = [], []
    for i, r in enumerate(records):
        inputs += ['-i', r['file']]
        ms = int(r['start'] * 1000)
        parts.append(f"[{i}:a]adelay={ms}|{ms}[v{i}]")
    n = len(records)
    parts.append(''.join(f'[v{i}]' for i in range(n)) +
                 f'amix=inputs={n}:duration=longest:normalize=0,'
                 f'apad,atrim=0:{total},asetpts=N/SR/TB[voice]')

    # 3. The music, looped to length and pulled down, then ducked by the
    #    voice through a sidechain. Ducking rather than a fixed low level:
    #    at a fixed level it is either audible under speech or inaudible
    #    in the gaps, and there is no setting that is both.
    inputs += ['-stream_loop', '-1', '-i', MUSIC]
    parts.append(f"[{n}:a]atrim=0:{total},asetpts=N/SR/TB,volume=0.34,"
                 f"afade=t=in:st=0:d=2,afade=t=out:st={total-3.0}:d=3.0[bed]")
    parts.append("[voice]asplit=2[voice_out][key]")
    parts.append("[bed][key]sidechaincompress="
                 "threshold=0.04:ratio=9:attack=12:release=420:makeup=1[ducked]")
    parts.append("[voice_out][ducked]amix=inputs=2:duration=first:normalize=0,"
                 "alimiter=limit=0.85,aresample=48000[out]")

    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-stats', *inputs,
                    '-filter_complex', ';'.join(parts),
                    '-map', '[out]', '-ac', '2', '-ar', '48000',
                    '-c:a', 'pcm_s16le', '-t', str(total), OUT], check=True)

    json.dump({'segments': records, 'total': total},
              open('mix.json', 'w', encoding='utf-8'), indent=1)

    # The video is capped at three minutes and only the first three are
    # reviewed, so a mix that runs over is a submission failure, not a
    # cosmetic one.
    assert total < 175, f'{total}s leaves no room under the 180s limit'
    print(f'\n{OUT}  {duration(OUT):.2f}s   mix.json written (total {total}s)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
