# CEEFAX 2026

**Broadcast teletext, resurrected as a live AI information service.**
*The signal never died.*

Built for **Kiroween 2026** · Category: **Resurrection**

![Page 100, the index](docs/preview/100-index.png)

---

## What this is

Ceefax ended at 23:30 on 23 October 2012, when Northern Ireland became the last
UK region to lose its analogue television signal. It had run for 38 years and
was, at its peak, read by more than twenty million people a week.

It was also the fastest, cheapest and most accessible information service ever
built — and we switched it off.

CEEFAX 2026 switches it back on. Not as a CSS theme over a web page: as the
actual medium, rebuilt from the standard up, and then fed with 2026 data by a
newsroom of language models working the sub-editor's desk.

- A hand-cut **SAA5050 character ROM** — all 96 glyphs as 5×9 bitmaps in
  source, with the original **character rounding** that makes teletext capitals
  look curved. No webfont. No images. No HTML text inside the frame.
- The full **ETS 300 706 Level 1** attribute state machine, including the two
  rules almost every teletext tribute skips: set-at vs set-after, and **hold
  mosaic**.
- A real **transmission carousel**. You type a page number and *wait for it to
  come round*, with the number flickering in the header. Nothing is fetched.
- **Hamming 8/4 T42 packets** and **`.tti` page files**, both directions. The
  `.t42` files this exports are the real wire format: a page composed by an
  agent in 2026 can be handed to a 1980s VBI inserter unmodified.
- **Agents as sub-editors**, not as writers — which turns out to be a far more
  interesting problem (see below).
- A signal that can **rot**, modelled in the decoder rather than filtered over
  the top.

## Try it

| | |
|---|---|
| **Live** | _(add your deployed URL here)_ |
| **Start here** | Press **“Play the tour”** — the service demonstrates itself, with captions, in about two and a half minutes. |
| **Or explore** | Type `100` for the index. `900` is the engineering test page. `666` is the dead channel. |

Keys: `0`–`9` page · `R` `G` `Y` `C` FASTEXT · `Space` reveal · `H` hold ·
`→` next subpage · `A` ask the Oracle · `M` sound.

### Page guide

| Page | |
|---|---|
| `100` | Index |
| `101` | News headlines — sub-edited into the grid by an agent |
| `102` | Technology, one story per subpage |
| `201` `202` | Markets and digital assets, with bar charts in separated mosaics |
| `301` | Weather, in the Ceefax city-list style |
| `302` | **World monitor** — live USGS earthquakes plotted on a block-mosaic world map |
| `401` | **The Oracle** — ask it a question; the answer is typeset into teletext and transmitted |
| `501` | Space — live ISS position |
| `700` | How and why this was built (3 subpages) |
| `888` | Subtitles |
| `900` | **Engineering test page** — the entire G0 set and all 64 mosaics on one screen |
| `666` | *The dead channel.* |

## Why it matters

This is the part that is not nostalgia.

A modern news homepage is 3–6 MB and needs a browser from the last four years.
A teletext page is **under one kilobyte**. This entire application — renderer,
carousel, codecs, every page — is **24 kB gzipped** (19 kB of that is the
JavaScript).

That difference is not aesthetics, it is reach:

| | |
|---|---|
| **Low bandwidth** | ~1 kB a page, no images, no fonts, no third-party anything |
| **Broadcast** | One signal, any number of receivers, no uplink from the viewer |
| **Offline** | The carousel keeps cycling with the network gone |
| **Accessible** | A literal character grid. It reads aloud losslessly — the text layer below the screen is derived from the same 40-byte rows as the picture, never maintained separately |
| **Unblockable** | No DNS, no TLS, no account, nothing to seize |

Blackouts. Disasters. Censorship. Ships. Remote clinics. Deep rural.

---

## The interesting technical claim

### Sub-editing is constrained typesetting, and that is machine-checkable

Ask a model for "teletext news" and you get prose with colour tags sprinkled
on: unverifiable, and usually 60 columns wide.

Reframed as *typesetting*, every part becomes checkable:

- the input is a fixed set of facts from a feed;
- the output is markup that must compile to exactly 40 bytes per row;
- **control codes consume columns**, so the model has to count while composing;
- house style is a finite rule set.

So **the markup compiler is the referee.** Every generated line goes through
the same `row()` the renderer uses before it is allowed near a page. There is
no gap between "accepted" and "displays correctly". A line that fails costs
that line, not the page, and the deterministic typesetter fills the hole.

The service therefore works with **zero model calls**. That is not a safety
net, it is a requirement: a judge will not configure a secret, and a teletext
decoder cannot display an error.

### The haunting is an engineering effect, not an art effect

Magazine 6 is the only part of the service allowed to be frightening, and
nothing in it is drawn. We already have a correct decoder; a correct decoder
*failing* is unsettling for free:

- **Packet dropout** discards cells *after* their background has painted —
  because a decoder loses data, not pixels.
- **Ghost rows**: a row that fails to arrive keeps the *previous page's*
  content. A half-replaced page is the most uncanny artefact of the medium.
- **Bit flips hit the character codes**, not the pixels — so the ROM renders a
  real glyph and text decays into other text. `NEWS` → `NGWS` → `N␦WS`. No
  drawn glitch effect can do that.
- The header clock stays accurate through all of it.

Every factual claim on page 666 is true. That is the actual source of the
dread.

![Page 666, degraded](docs/preview/666-dead.png)

### The world map is a data table, not ASCII art

`src/pages/live.ts` stores coastlines as longitude spans per latitude band, so
a coastline is corrected by editing a number rather than counting characters.
Earthquake markers are drawn by **inverting** pixels rather than setting them —
a teletext row carries one mosaic colour, and changing it mid-row would cost a
column and shift every coastline east of the marker. So a marker at sea is a
cross of land, and a marker on land is a cross-shaped hole.

![Page 302, the world monitor](docs/preview/302-world.png)

---

## Running it

```bash
npm install
npm run dev          # http://localhost:5173
```

The dev server works immediately. With no Worker running it serves the bundled
carousel — which is the intended behaviour, not a degraded mode.

```bash
npm run build          # -> dist/, a complete static site, deployable anywhere
npm run typecheck      # client and worker, separately
npm test               # unit + property-based tests
npm run preview:pages  # render every page to docs/preview/*.png, headless
```

### `npm run preview:pages`

The rasteriser only ever calls `fillStyle` and `fillRect`, so it does not need
a browser: `tools/preview.ts` gives it a thirty-line buffer context and a small
PNG writer. Every screenshot in this README is generated by the real renderer.

It also runs the page library in **strict column mode**, where a row over 40
columns is reported instead of silently clipped. That is the single most
valuable tool in the repo — it caught 40 over-budget rows the first time it
ran.

### Deploying the full service

```bash
npx wrangler deploy
```

Everything beyond the static site is optional and degrades cleanly:

| | |
|---|---|
| **Live feeds** | Keyless. Hacker News, Wikipedia current events, Open-Meteo, USGS, wheretheiss.at, CoinGecko, Frankfurter. No configuration. |
| **Agent newsroom** | Uses the Workers AI binding if the account has one, or `ANTHROPIC_API_KEY` if you set it (`npx wrangler secret put ANTHROPIC_API_KEY`). With neither, the deterministic typesetter runs and the service is fully functional. |
| **KV cache** | Optional. See the commented block in `wrangler.jsonc`. |

`/api/health` reports which newsroom tier is live.

---

## How Kiro was used

The `/.kiro` directory is the record of how this was specified and built.

```
.kiro/
  steering/     5 documents, always or conditionally in context
  specs/        4 features × requirements / design / tasks
  hooks/        5 agent hooks
  agents/       3 custom agent definitions
  settings/     MCP servers
```

**Steering** carried the decisions that are easy to erode under time pressure:
`teletext-authenticity.md` is scoped to `src/mode7/**` and restates the clauses
of ETS 300 706 this codebase depends on, so set-at/set-after and the hold-mosaic
reset rules are in context exactly when the renderer is being edited and never
otherwise. `product.md` lists six non-negotiables (40 columns, no webfonts, no
HTML text in the picture, pages are bytes, never fake a packet we cannot
encode, works with the network off) — the project's whole argument is those
constraints, so they had to outrank taste.

**Specs** were written before the code. Requirements are in EARS form with
explicit acceptance criteria; each `design.md` carries a *rejected
alternatives* table, which is where the real work happened — the decision to
keep the transmission carousel but bound the worst-case page wait to four
seconds is recorded in `broadcast-carousel/design.md` as a deliberate deviation
with a reason, rather than discovered later as a bug.

**Hooks** automate the things that fail silently: the column-budget guard
recounts every row in a page diff including control codes; the authenticity
check re-reads the standard whenever `src/mode7/` changes; "keep specs honest"
reconciles task checkboxes against the implementation.

See `docs/KIRO.md` for the full write-up, including which tasks were executed
through Kiro's spec runner and what property-based testing found.

---

## Repository layout

```
src/mode7/      charset · level1 · render · crt · markup · transport
src/pages/      page builders: common · static · live
src/broadcast/  carousel · client
src/ui/         keypad · a11y · audio · autopilot · style
worker/         feeds · agents · index
tools/          preview (headless renderer + PNG writer + column linter)
tests/          unit and property-based
```

`src/mode7/` imports from nothing else in the project. It is a standalone
teletext library that happens to live here.

## Credits and honesty

- Teletext presentation follows **ETS 300 706**; the character generator
  follows the **Mullard SAA5050** data sheet. Glyphs were re-cut by hand from
  those references, not copied from a font.
- All audio is **synthesised** in the Web Audio API — the CRT whistle is the
  15.625 kHz PAL line frequency dropped three octaves. There are no media
  files in this repository and no third-party copyrighted material.
- The offline bundle contains **no invented news**. When the feed is
  unreachable the service transmits facts about teletext itself, because a
  service that fabricates headlines to fill a demo is a service that lies.
- Live data belongs to its sources, each credited on the page that uses it.

## Licence

MIT — see [LICENSE](LICENSE).
