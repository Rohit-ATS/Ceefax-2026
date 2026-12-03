---
inclusion: always
---

# Repository structure

```
.kiro/
  steering/     these documents — always in context
  specs/        requirements / design / tasks, per feature
  hooks/        agent hooks, triggered on save and on demand
  agents/       custom agent definitions for the newsroom
  settings/     MCP server configuration
src/
  mode7/
    charset.ts    hand-cut SAA5050 ROM, mosaic generation, rounding
    level1.ts     palette, control codes, the attribute state machine
    render.ts     resolved cells -> 480x500 raster
    crt.ts        raster -> screen: barrel, phosphor, bloom, scanlines
    markup.ts     authoring markup -> exact 40-byte rows
    transport.ts  Hamming 8/4, T42 packets, .tti read/write
  pages/
    common.ts     header, FASTEXT bar, page assembly, word wrap
    static.ts     index, test page, colophon, page 666, subtitles
    live.ts       pages built from live data
  broadcast/
    carousel.ts   magazines, cycle order, page wait, subpage rolling
    client.ts     talks to the Worker, caches, degrades to offline
  ui/
    keypad.ts     three-digit entry, colour keys, hold/reveal
    chrome.ts     the television set around the picture
    a11y.ts       parallel text layer, live region announcements
    audio.ts      CRT hum, data burst, key clicks
    autopilot.ts  the self-driving demo
  main.ts
worker/
  index.ts      /api/pages, /api/oracle, feed fetching, agent typesetting
tests/
  *.test.ts     unit and property-based tests
```

## Conventions

- File names are lowercase, one concept per file, no `index.ts` barrels except
  where a directory is genuinely a single public surface.
- Every exported function that encodes or decodes a wire format carries a
  comment naming the standard and the clause it follows.
- Comments explain *why this is the way teletext worked*, not what the line
  does. Future readers need the broadcast context; they can read TypeScript.
- Page numbers are written in hex in code (`0x101`) and decimal on screen
  (`101`), because a teletext magazine number is a nibble. There is a helper
  for each direction; never hand-roll the conversion.
