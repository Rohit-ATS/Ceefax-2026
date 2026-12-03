# I rebuilt a dead television standard, and a language model learned to sub-edit

*Built for the **Kiroween 2026** hackathon. Category: Resurrection.*

Ceefax went off the air at 23:30 on 23 October 2012, when Northern Ireland
became the last UK region to lose its analogue television signal. It had run for
thirty-eight years. At its peak more than twenty million people a week read it.

It was also, by a distance, the fastest and most accessible information service
anyone has ever built — and we switched it off.

Every teletext tribute I have ever seen is a CSS theme: a web page wearing
teletext as a costume, with a monospace font and some chunky colours. I wanted to
know what it would take to rebuild the *medium*, and then whether the constraints
that made it extraordinary still buy you anything in 2026.

They do. That turned out to be the whole story.

---

## Part one: the costume problem

Here is the test for whether a teletext tribute is real. In teletext, a colour
change is not markup. It is a **byte**, it sits in the stream between your
characters, and it **occupies a column on screen** where it is normally drawn as
a space.

That one fact invalidates almost everything you would naturally build. You cannot
style a `<span>`; the colour change is a character. You cannot centre text by
measuring it; a row is forty cells, full stop. You cannot have a font, because
the glyphs are a 5×9 pixel ROM.

So I started where the standard starts: the **Mullard SAA5050** character
generator. All 96 glyphs, cut by hand as binary literals in a TypeScript source
file, which looks like this and is more fun than it sounds:

```ts
// 'A'
0b01110,
0b10001,
0b10001,
0b11111,
0b10001,
0b10001,
0b10001,
```

Then **character rounding** — the thing that makes teletext capitals look
subtly curved on a CRT rather than blocky. The chip doubles each glyph to 10×18
and fills in the diagonal notches. I implemented the rule backwards on the first
attempt. I had it as *"fill the quadrant when the diagonal pixel is set"*. It is
the opposite: fill it when two orthogonal neighbours are set and the diagonal
beyond them is **clear** — you are smoothing the notch, not thickening the
corner.

Get it backwards and the letters look *almost right*. Which is the worst
available outcome, and a theme I will come back to.

Then the **ETS 300 706 Level 1** attribute state machine, including the two rules
every tribute skips:

**Set-at versus set-after.** Some control codes take effect on the cell they
occupy; others on the next one. Colour is set-after. New-background is set-at.
Invert them and every colour boundary in the service shifts by exactly one
column — which looks fine, and therefore ships.

**Hold mosaic.** In graphics mode, a colour-change byte would punch a one-cell
hole through your picture. So the standard lets you say "while holding, render
the previously-displayed mosaic in the attribute cell instead of a space". This
is why 1980s teletext graphics have smooth colour transitions. It is six lines of
code and almost nobody implements it.

My renderer keeps set-at and set-after as two deliberately unmerged switch
statements, with a comment explaining that the ordering **is** the spec and that
merging them for elegance would be a bug.

---

## Part two: the actual idea

Now the project has a working decoder and a transmission carousel — you type a
page number and *wait for it to come round*, with the number flickering in the
header, because that is what teletext was. Nothing is fetched.

What do you put on it?

The obvious answer is to ask a language model for "teletext news". Don't. What
you get is prose with colour tags sprinkled on it: unverifiable, and reliably
sixty columns wide.

The reframe that made the project work:

> **Sub-editing is constrained typesetting, and constrained typesetting is
> machine-checkable.**

A Ceefax sub-editor did not write stories. They received copy and *fitted* it:
forty columns, house style, one screen. That is a completely different job from
writing, and it has a property writing does not — **you can check it
mechanically.**

- The input is a fixed set of facts from a feed. The agent may introduce none of
  its own.
- The output is markup that must compile to exactly 40 bytes per row.
- Control codes consume columns, so the model has to *count while composing*.
- House style is a finite rule set.

So the markup compiler became the referee. Every line a model produces goes
through the same `row()` function the renderer uses, before it is allowed near a
page. There is no gap between "accepted" and "displays correctly" — they are the
same function call. A line that fails to compile costs that line, not the page,
and a deterministic typesetter fills the hole.

Which produces the property I actually care about: **the service works with zero
model calls.** Not as a safety net — as a requirement. Nobody evaluating this is
going to configure an API key, and a teletext decoder has no way to display an
error message.

---

## Part three: the bug a machine found and eleven tests didn't

I used Kiro's spec workflow for this project, and the specs left a block of
property-based testing tasks unfinished on purpose, because that is the part
most likely to get skipped under time pressure and the part most likely to pay.

Nearly every component here is a codec or a state machine over a byte alphabet,
and example-based tests only ever check the bytes you thought of.

One property: `row(markup, lenient=true)` is **total**. For any string at all it
returns exactly 40 bytes and never throws. This is not a nicety — lenient mode is
the thing standing between a language model and the page. The spec requirement
says a bad agent line must cost that line and never the page.

fast-check failed it after fourteen generated inputs and shrank the
counterexample to one character:

```
Counterexample: ["{"]
```

A single opening brace. Three malformed-token paths in my compiler — unterminated
token, unknown token, malformed numeric token — called `throw` without ever
checking the `lenient` flag. A sub-editor agent emitting one stray brace would
have thrown inside the Worker and taken the entire page off air.

Eleven example-based tests covered that compiler. None of them found it, because
**nobody writes `"{"` as a test case on purpose.** And a language model emitting
a truncated control token is not an exotic input. It is Tuesday.

The other property I like is the one guarding the haunted part of the service:
*transmission damage may make the picture wrong, but never impossible.* At any
corruption level and any seed, forty frames later it still produces 25 rows of 40
seven-bit bytes. If corruption could change a row length, the renderer would
index out of bounds on a page nobody had tested.

---

## Part four: the haunting is an engineering effect

It is Kiroween, so magazine 6 is the dead channel. Here is the thing I am
proudest of: **nothing in it is drawn.**

I already had a correct decoder. A correct decoder *failing* is unsettling for
free, and far more unsettling than any filter:

- **Packet dropout discards cells after their background has painted** — because
  a decoder loses data, not pixels. A dropped cell leaves a coloured block, not
  a hole.
- **Ghost rows**: a row that fails to arrive keeps the *previous page's* content.
  A half-replaced page is the single most uncanny artefact of the medium, and
  anyone who used teletext will feel it in their stomach before they identify it.
- **Bit flips hit the character codes, not the pixels.** So the ROM renders a
  real, correct glyph and the *text* decays into other text. `NEWS` → `NGWS` →
  `N␦WS`. No drawn glitch effect can do that, because a drawn effect damages the
  picture and this damages the *message*.
- The header clock stays perfectly accurate throughout. The service is fine. It
  is still transmitting. There is just nobody there.

Every factual claim on page 666 is true. That is where the dread actually comes
from.

Build the decoder properly and the horror is free. The authenticity work and the
Halloween work turned out to be the same work, which I did not expect and still
find slightly eerie.

---

## Part five: why any of this matters in 2026

This is the part that is not nostalgia.

A modern news homepage is 3–6 MB and needs a browser from the last four years. A
teletext page is **under one kilobyte**. The entire application — renderer,
carousel, codecs, every page — is **24 kB gzipped**, of which 19 kB is the
JavaScript.

That gap is not aesthetics. It is reach:

- **Low bandwidth.** About a kilobyte a page. No images, no fonts, no
  third-party anything.
- **Broadcast.** One signal, any number of receivers, no uplink from the viewer.
  The receiver never identifies itself, which is also a privacy property.
- **Offline.** The carousel keeps cycling with the network gone.
- **Accessible.** It is a literal character grid, so it reads aloud losslessly.
  The text layer under the screen is derived from the same 40-byte rows as the
  picture, never maintained separately — so it cannot drift out of sync, which
  is how most accessibility layers eventually fail.
- **Unblockable.** No DNS, no TLS, no account, nothing to seize.

Blackouts. Disasters. Censorship. Ships. Remote clinics. Deep rural.

We did not switch teletext off because something better arrived for those
situations. We switched it off because the *transmission medium* it rode on was
reallocated. The information architecture was never beaten. It was evicted.

---

## What the spec workflow was actually for

A note on process, because it is the reason this got finished.

This project's entire argument is a set of constraints — forty columns, no
webfonts, no HTML text inside the picture, pages are bytes, never fake a packet
you cannot encode, works with the network off — and every one of them is the kind
that erodes quietly at 3am. Crucially, **a teletext codec does not crash when it
is wrong.** It renders a page that is slightly incorrect, and nobody notices.

So the constraints went into steering documents that are in context when the
relevant file is open, rather than into a README nobody re-reads. The
authenticity document — sixty lines of ETS 300 706 clauses — is scoped by glob to
the renderer directory, so the standard is present exactly when the decoder is
being edited and is noise nowhere else.

And the hooks all target failures that are **invisible**. Nobody needs a hook to
tell them the build is broken. The one with teeth recounts every row in a page
diff *including control codes*, because a human reviewing that diff counts
visible characters and gets the wrong answer every single time. It found **forty
over-budget rows** the first time it ran — forty rows that would have silently
clipped a word off the right-hand edge.

The most valuable artefact, though, was not the requirements. It was the
**rejected alternatives** table in each design document. The transmission
carousel is simultaneously the most authentic and the most user-hostile decision
in the project; on real Ceefax, requesting page 450 could take thirty seconds.
Writing down the alternatives forced the real question — *which part of the
carousel is the point?* — and the answer is the waiting and the flickering
header, not the duration. So: keep the carousel, cap the worst case at four
seconds, and write down that this is a deliberate deviation from history and why.

Now nobody can "fix" it into an instant fetch, and nobody can restore
thirty-second waits in the name of authenticity. That is a whole class of
argument that simply never happens.

---

## Try it

The service demonstrates itself. Press **"Play the tour"** and it works its own
remote control for two and a half minutes, with captions outside the picture —
because the claim of the project is that what is *inside* the frame is real
teletext and nothing else.

Then type `900` for the engineering test page: the entire character ROM and all
64 block mosaics on one screen. `401` for a page teletext could never have had,
because teletext was broadcast-only and there was no way to ask it anything.

And `666`, if you want to see what a correct decoder looks like when there is
nobody left transmitting.

*The signal never died.*
