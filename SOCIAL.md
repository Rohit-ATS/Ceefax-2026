# Social posts

**Rules reminder: `#KiroweenHackathon26` must be the FIRST thing in the post, or
the Social Blitz entry does not count. Not in the middle, not at the end.**

Attach media. A post with the page 666 screenshot or a short screen capture of
the autopilot tour is worth several times a text-only post. Screenshots are
generated in `docs/preview/`.

---

## X / Twitter — primary

```
#KiroweenHackathon26

Ceefax died at 23:30 on 23 Oct 2012.

I rebuilt it. Not a CSS theme — the actual medium: hand-cut SAA5050 character ROM, full ETS 300 706 Level 1 decoder, Hamming 8/4 packets, real transmission carousel.

Then I taught an AI to sub-edit it.

🧵
```

**Thread continuation (post these as replies):**

```
2/ The test for whether a teletext tribute is real:

In teletext a colour change isn't markup. It's a BYTE. It sits in the stream and OCCUPIES A COLUMN on screen.

You can't style a span. You can't measure text. A row is 40 cells, full stop.
```

```
3/ So don't ask a model for "teletext news" — you get prose with colour tags on it, 60 columns wide.

Reframe: sub-editing is constrained TYPESETTING. And typesetting is machine-checkable.

The markup compiler is the referee. Every generated line compiles or it's replaced.
```

```
4/ Which means the service runs with ZERO model calls.

Not a safety net — a requirement. Nobody's going to configure an API key, and a teletext decoder has no way to display an error.
```

```
5/ Property-based testing found a bug 11 unit tests missed.

The property: the compiler is total in lenient mode. Never throws.

fast-check shrank the counterexample to one character:

"{"

One stray brace from an agent would have taken the whole page off air.
```

```
6/ It's Kiroween, so magazine 6 is the dead channel. Nothing in it is drawn.

I already had a correct decoder. A correct decoder FAILING is unsettling for free.

Bit flips hit the character codes, not the pixels — so the ROM renders a real glyph and the text decays into other text.

NEWS → NGWS → N␦WS
```

```
7/ Rows that fail to arrive keep the PREVIOUS page's content. A half-replaced page is the most uncanny artefact of the medium.

The header clock stays perfectly accurate through all of it.

The service is fine. It's still transmitting. There's just nobody there.
```

```
8/ Why it matters, and this part isn't nostalgia:

News homepage: 3-6 MB
Teletext page: under 1 kB
This entire app: 24 kB gzipped

No DNS. No TLS. No account. Works offline. Reads aloud losslessly. Nothing to seize.

Blackouts. Disasters. Censorship. Ships. Remote clinics.
```

```
9/ Teletext wasn't beaten. It was evicted — the transmission medium it rode on got reallocated.

Built with Kiro: 5 steering docs, 4 specs, 5 agent hooks, 3 custom agents.

The column-budget hook found 40 over-budget rows the first time it ran.

🔗 [LIVE URL]
💻 [GITHUB URL]
```

---

## LinkedIn

```
#KiroweenHackathon26

Ceefax went off the air at 23:30 on 23 October 2012. It had run for 38 years and was, at its peak, read by more than twenty million people a week.

It was also the fastest and most accessible information service anyone has ever built — and we switched it off.

For Kiroween 2026 I rebuilt it. Not as a CSS theme over a web page: as the actual medium, from the standard up. A hand-cut SAA5050 character ROM (all 96 glyphs as 5×9 bitmaps in source, with the original character rounding). The full ETS 300 706 Level 1 attribute state machine. Hamming 8/4 T42 packets, so a page composed today can be handed to a 1980s VBI inserter unmodified. And a real transmission carousel — you type a page number and wait for it to come round.

Then I fed it live 2026 data using language models as sub-editors.

That reframe is the part I'd defend technically. Ask a model for "teletext news" and you get unverifiable prose, 60 columns wide. But a Ceefax sub-editor never wrote stories — they received copy and fitted it: 40 columns, house style, one screen. That's a different job, and unlike writing, it's mechanically checkable. The input is a fixed set of facts. The output must compile to exactly 40 bytes per row. Control codes consume columns, so the model has to count while composing.

So the markup compiler became the referee. There is no gap between "accepted" and "displays correctly" — they're the same function call. A line that fails costs that line, not the page. Which means the service works with zero model calls, because nobody evaluating it will configure an API key and a teletext decoder cannot display an error message.

Why it matters beyond the nostalgia: a modern news homepage is 3-6 MB. A teletext page is under a kilobyte. The whole application is 24 kB gzipped. No DNS, no TLS, no account, works with the network off, and because it's a literal character grid it reads aloud losslessly. Blackouts, disasters, censorship, ships, remote clinics, deep rural.

Teletext wasn't beaten on information architecture. It was evicted when the transmission medium it rode on was reallocated.

Live: [LIVE URL]
Code: [GITHUB URL]
```

---

## Instagram / threads (short, image-led)

```
#KiroweenHackathon26

Ceefax died in 2012. I rebuilt the actual standard — hand-cut character ROM, real packet encoding, real transmission carousel — and then let the signal rot.

Nothing in the broken page is drawn. The bit flips hit the character codes, so the text decays into other text.

NEWS → NGWS → N␦WS

The clock stays accurate. The service is fine. There's just nobody there.

[LIVE URL]
```

---

## Before posting

- [ ] `#KiroweenHackathon26` is the **first** text in the post
- [ ] `[LIVE URL]` and `[GITHUB URL]` replaced with the real links
- [ ] Media attached (`docs/preview/666-dead.png` is the strongest single image;
      a screen capture of the autopilot tour is stronger still)
- [ ] Post is **public**
