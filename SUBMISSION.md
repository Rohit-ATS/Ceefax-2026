# Devpost submission copy

Paste-ready text for the Kiroween 2026 submission form. **Deadline: 4 December
2026, 2:00 PM PST.**

---

## Project name

```
CEEFAX 2026
```

## Tagline / elevator pitch

```
Broadcast teletext, rebuilt from the standard up and resurrected as a live AI information service. The signal never died.
```

## Category

**Resurrection** — bring something old back to life.

## Bonus prize categories to also enter

Tick everything you actually qualify for. Do not tick what you don't.

- [x] **Best Ghost of Kiroween Past** — this is the strongest secondary fit: the
      project resurrects a dead medium and magazine 6 is literally a haunting.
- [ ] **Best Student** — tick only if you are currently a student and can
      verify it.
- [ ] **Best Startup** — leave unticked unless this is attached to a real
      company.
- [ ] **Best Kiro Crew App** — tick **only** if you actually ran a Kiro Crew
      session and §7 of `docs/KIRO.md` records it.
- [x] **Best Demo** — the project demonstrates itself; the autopilot tour is
      built for this.
- [x] **Social Blitz** — see `SOCIAL.md`. The hashtag must be the **first thing**
      in the post.
- [x] **Bonus Blog** — see `BLOG.md`.

---

## About the project

> Devpost usually splits this into "what inspired you", "what it does", "how you
> built it", "challenges", "accomplishments", "what you learned", "what's next".
> If the form is a single free-text box, paste the whole thing.

### What inspired it

Ceefax ended at 23:30 on 23 October 2012, when Northern Ireland became the last
UK region to lose its analogue signal. It had run for 38 years and was, at its
peak, read by more than twenty million people a week.

It was also the fastest, cheapest and most accessible information service ever
built — and we switched it off. Every teletext tribute since has been a CSS
theme: a web page wearing teletext as a costume. I wanted to know what it would
take to rebuild the actual medium, and then find out whether the constraints
that made it extraordinary still buy you anything in 2026.

They do. That turned out to be the interesting part.

### What it does

CEEFAX 2026 is a working teletext service. You type a page number on a keypad
and **wait for the page to come round in a transmission carousel** — nothing is
fetched. It is fed live 2026 data by a newsroom of language models working the
sub-editor's desk.

- **A hand-cut SAA5050 character ROM.** All 96 glyphs are 5×9 bitmaps in source,
  with the original character rounding that makes teletext capitals look curved.
  No webfont, no images, no HTML text anywhere inside the picture.
- **The full ETS 300 706 Level 1 attribute state machine**, including the two
  rules almost every tribute skips: set-at versus set-after, and hold mosaic.
- **A real broadcast carousel.** Page requests flicker in the header until the
  page arrives.
- **Hamming 8/4 T42 packets and `.tti` page files, both directions.** The files
  this exports are the real wire format — a page composed by an agent in 2026 can
  be handed to a 1980s VBI inserter unmodified.
- **Live keyless feeds**: Hacker News, Wikipedia current events, Open-Meteo,
  USGS, wheretheiss.at, CoinGecko, Frankfurter.
- **Page 401, the Oracle** — a page teletext could never have had, because
  teletext was broadcast-only. Ask it a question and the answer is typeset into
  the grid and transmitted.
- **Magazine 6, the dead channel**, where the signal rots.
- **An autopilot tour** — press play and the service demonstrates itself in two
  and a half minutes.

### The technical claim worth reading

**Sub-editing is constrained typesetting, and constrained typesetting is
machine-checkable.**

Ask a model for "teletext news" and you get prose with colour tags sprinkled on:
unverifiable, and usually 60 columns wide. Reframed as *typesetting*, every part
becomes checkable — the input is a fixed set of facts from a feed; the output is
markup that must compile to exactly 40 bytes per row; **control codes consume
columns**, so the model has to count while it composes; and house style is a
finite rule set.

So the markup compiler is the referee. Every generated line goes through the
same `row()` function the renderer uses before it is allowed near a page. There
is no gap between "accepted" and "displays correctly". A line that fails costs
that line, not the page, and a deterministic typesetter fills the hole.

Which means **the service works with zero model calls.** That is not a safety
net, it is a requirement: a judge will not configure a secret, and a teletext
decoder cannot display an error message.

### The haunting is an engineering effect, not an art effect

Magazine 6 is the only part allowed to be frightening, and nothing in it is
drawn. We already have a correct decoder; a correct decoder *failing* is
unsettling for free:

- Packet dropout discards cells **after** their background has painted, because
  a decoder loses data, not pixels.
- Ghost rows: a row that fails to arrive keeps the **previous page's** content.
- Bit flips hit the **character codes**, not the pixels — so the ROM renders a
  real glyph and text decays into other text. `NEWS` → `NGWS` → `N␦WS`. No drawn
  glitch effect can do that.
- The header clock stays accurate through all of it.

Every factual claim on page 666 is true. That is the actual source of the dread.

### Why it matters

A modern news homepage is 3–6 MB and needs a browser from the last four years. A
teletext page is **under one kilobyte**. This entire application — renderer,
carousel, codecs, every page — is **24 kB gzipped** (19 kB of that is the
JavaScript).

That difference is not aesthetics, it is reach: ~1 kB a page with no images and
no third-party anything; one signal serving any number of receivers with no
uplink from the viewer; the carousel keeps cycling with the network gone; it is a
literal character grid so it reads aloud losslessly; and there is no DNS, no TLS,
no account and nothing to seize.

Blackouts. Disasters. Censorship. Ships. Remote clinics. Deep rural.

### How I built it with Kiro

Full write-up: **`docs/KIRO.md`**. In short — this project's whole argument is a
set of constraints, and every one of them is the kind that erodes quietly under
time pressure. A teletext codec does not crash when it is wrong; it renders a
page that is slightly incorrect and nobody notices.

- **5 steering documents**, 3 always in context and 2 scoped by file glob.
  `teletext-authenticity.md` restates the clauses of ETS 300 706 this codebase
  depends on and is scoped to `src/mode7/**`, so the standard is in context
  exactly when the decoder is being edited and never otherwise.
- **4 specs** × requirements / design / tasks, written before the code.
  Requirements are in EARS form, so the `(_R4.6_)` annotations in the tests trace
  to clauses. The part that earned its keep was each design's **rejected
  alternatives** table — the decision to keep the transmission carousel but cap
  the worst-case page wait at four seconds is recorded there as a deliberate
  deviation with a reason, instead of being discovered on submission day as "the
  demo feels broken".
- **5 agent hooks**, all aimed at failures that are *invisible*. The
  column-budget guard recounts every row in a page diff **including control
  codes** — because in teletext `{r}` is not markup that disappears, it is a byte
  that occupies a column. It found **40 over-budget rows** the first time it ran.
- **3 custom agents** mirroring a real newsroom: sub-editor, graphics operator,
  continuity.
- **MCP**: fetch (for reading the ETS and SAA5050 references while cutting the
  ROM) and time (a service whose header clock is its most-watched element should
  not get timezones from vibes).

### Did property-based testing catch something unit tests missed?

Yes. The property says `row(markup, lenient=true)` is **total** — for any string
at all it returns exactly 40 bytes and never throws. That matters because lenient
mode is precisely what guards the service against model output: a bad line from
an agent must cost that line, never the page.

fast-check failed it after fourteen generated inputs and shrank the
counterexample to a single character: `"{"`.

Three malformed-token paths in the compiler called `throw` without ever
consulting the `lenient` flag. A sub-editor agent emitting one stray brace would
have thrown inside the Worker and taken the whole page off air. Eleven
example-based tests already covered that compiler and none of them found it,
because nobody writes `"{"` as a test case on purpose — and a model producing a
truncated control token is not an exotic input, it is Tuesday.

### Challenges

- **Character rounding was inverted on the first attempt.** The rule is not "fill
  the quadrant when the diagonal is set" — it is the opposite: fill it when two
  orthogonal neighbours are set and the diagonal beyond them is clear. Getting it
  backwards produces glyphs that look *almost* right, which is the worst
  possible failure mode.
- **No browser to check the output in.** The rasteriser only ever calls
  `fillStyle` and `fillRect`, so I gave it a thirty-line buffer context and a
  hand-written PNG encoder and rendered every page headlessly. That tool
  (`tools/preview.ts`) then became the column-budget linter and the source of
  every screenshot in the README.
- **Workers types and DOM types collide.** Split into two tsconfigs, where the
  worker config includes only the DOM-free half of `src/` — which doubles as a
  standing check that page builders never acquire a browser dependency.

### What I'm proudest of

That the haunting and the authenticity are the *same* piece of work. The scary
page is not an effect layered on a correct renderer; it is the correct renderer,
failing accurately. Build the decoder properly and the horror is free.

### What's next

National option character sets beyond English (the C12–C14 language bits are
already parsed in `transport.ts`), `.t42` export from the UI, and an actual VBI
inserter test on real hardware.

---

## Testing instructions for judges

```
npm install
npm run dev          # http://localhost:5173
```

Then press **"Play the tour"** — the service demonstrates itself with captions
in about two and a half minutes.

Or explore: `100` index · `900` the engineering test page · `401` the Oracle ·
`666` the dead channel. Keys: `0`–`9` page, `R`/`G`/`Y`/`C` FASTEXT, `Space`
reveal, `H` hold, `→` next subpage, `A` ask, `M` sound.

**No configuration, no API keys and no network are required.** With no Worker
running it serves the bundled carousel, which is the intended behaviour and not
a degraded mode. `/api/health` reports which newsroom tier is live.

```
npm test               # 46 tests: unit + property-based
npm run typecheck      # client and worker, separately
npm run preview:pages  # render every page to docs/preview/*.png, headless
```

---

## Required links checklist

- [ ] **Public GitHub repo URL** — must be GitHub, public, with the LICENSE
      showing in the About panel
- [ ] **Live app URL** — paste into the README's "Try it" table as well
- [ ] **YouTube video URL** — public, under 3 minutes
- [ ] Confirm `/.kiro` is present at the repo root **and not in `.gitignore`**
- [ ] Confirm the repo was created during the submission period
