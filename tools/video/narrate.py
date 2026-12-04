"""Render narration.json to vo/*.mp3 with a neural voice.

The endpoint is flaky in a specific way: it intermittently returns a 200 with
no audio at all, and it does so regardless of the text -- during development
the longest segment succeeded on the first try and the shortest failed. So
every request retries with backoff, and a file under 2 kB counts as a failure
even when no exception was raised. Without that check you get a silent gap in
the finished video and no indication of why.
"""

import asyncio
import json
import os
import sys

import edge_tts

VOICE = "en-US-AndrewNeural"   # warm and documentary; not a sales read
OUT = "vo"
MIN_BYTES = 2000


async def render(name: str, text: str, attempts: int = 8) -> bool:
    path = os.path.join(OUT, f"{name}.mp3")
    for i in range(attempts):
        try:
            await edge_tts.Communicate(text, VOICE).save(path)
            if os.path.getsize(path) > MIN_BYTES:
                return True
        except Exception:
            pass
        await asyncio.sleep(1.5 * (i + 1))
    return False


async def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    segments = json.load(open("narration.json", encoding="utf-8"))
    failed = []
    for name, text in segments:
        ok = await render(name, text)
        print(("  ok   " if ok else "  FAIL ") + name)
        if not ok:
            failed.append(name)
        await asyncio.sleep(0.8)

    words = sum(len(t.split()) for _, t in segments)
    print(f"\n{len(segments)} segments, {words} words")
    if failed:
        print("failed:", ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
