# The fourth byte is not alpha

*Rebuilding a 1998 media player from the file formats up, and what a codebase
with no visible failures does to the way you have to test.*

---

There is a particular kind of file that outlives its software. A `.wsz` is a
Winamp 2 skin: a ZIP of bitmaps at fixed sprite coordinates. A `.milk` is a
MilkDrop preset: a few dozen lines of equations in a small C-flavoured
language. People made hundreds of thousands of both, and they are sitting on
hard drives right now with nothing left that opens them.

Neither format was ever specified. There is no document. What exists is the
set of files people actually made between 1998 and 2005, and every accident of
the authoring tools of that era is baked into them.

That is a much more interesting problem than drawing something that looks like
the old software, so I built **Nullwave**: a player and a MilkDrop-class
visualiser, in TypeScript, with zero runtime dependencies, that reads both
formats for real.

Three things surprised me.

---

## 1. The fourth byte is not alpha

A 32-bit BMP has four bytes per pixel. Blue, green, red, and then a fourth.
The obvious reading is BGRA, and the obvious implementation is:

```ts
a = bytes[o + 3];
```

Do that and the skin loads perfectly and is completely invisible.

In skin sheets that fourth byte is almost always zero. It is padding — the
authoring tools of the time wrote 32-bit BMPs and left it alone, because the
header format has no alpha channel and nobody was reading it as one. Honouring
it sets every pixel to fully transparent.

```ts
const v = bytes[o + 3]!;
a = v === 0 ? 255 : v;  // zeroed 4th byte is not alpha; treating it as
                        // alpha makes the whole skin invisible
```

One line. No error. No warning. Nothing in the console. The window renders at
exactly the right size, in exactly the right place, and you can see straight
through it.

That is the shape of every bug in this project.

---

## 2. Nothing crashes, which is much worse

Here is the full list of what goes wrong in a codebase like this:

- a frame renders black
- a skin loads upside down
- a control looks right and is clickable two pixels to the left
- a preset renders as a still image

Not one of them produces a stack trace. Three of them produce output that
looks like a design decision. `STEREO` rendered as `STEREC` for a while and I
looked straight past it, because six glyphs at five pixels is thirty and the
cell was twenty-nine, and the result still looks like a word.

If your bugs announce themselves, you can write tests afterwards. If your bugs
are invisible, you have to choose the verification strategy *before* the code,
because you will not be able to tell when you need it.

Two strategies, and they are both slightly unusual.

### Render it and look at it

The renderer is a pure function. State in, blits out — no clock, no DOM, no
state of its own. Sprites go through a `Blitter` interface with two
implementations: one draws to a canvas, the other to an in-memory bitmap.

So a Node script can render the real interface to PNG with no browser at all.
Not a snapshot test — an actual picture, which I then open and look at.

Every single layout bug in this project was found that way, and not one of
them would have been caught by a unit test: a ghost digit left from a previous
frame; the kbps and kHz readouts drawn over bare chrome because their cells
were two pixels too narrow; the equaliser labels merging into `170310600`; the
response curve missing entirely; `1411` truncating to `141`.

Tests pin them afterwards, so they cannot come back. But the screenshot is
what found them. There is no substitute for looking.

### Test properties, not examples

The expression compiler for `.milk` presets takes untrusted text from four
directions: files a user drops in, the bundled corpus, equations written by a
language model, and whatever is in a preset downloaded from the internet.
Example-based tests check the inputs you thought of. These are all inputs you
did not think of.

So the specification is a set of properties, checked with `fast-check` over
arbitrary ASCII:

1. `compile` returns a program or throws `ExprError` — never any other error
   type, for any input string.
2. A compiled program returns a **finite double** for any register contents.
3. Division and modulo by zero yield zero, at every level of the grammar.

Property 2 is the one that matters, because a single non-finite value reaching
a GPU uniform takes out the whole frame, silently.

And it taught me something. The test poisons the register file with NaN and
both infinities *before* running the program:

```ts
for (let i = 0; i < seeds.length && i < regs.values.length; i++) {
  regs.values[i] = seeds[i]!;
}
expect(Number.isFinite(program.run(regs.values, () => 0.5))).toBe(true);
```

I had guarded every arithmetic node and every variable *write*. That is the
natural reading of "results are always finite", and it passes an ordinary
test. It is not enough. The register file is shared mutable state — other
equation blocks write to it, the host writes to it — so a *read* can return a
value this program never produced.

Written as "handle NaN properly", that is a passing test and a false claim.
Written as "for **any** register contents", the test poisons the registers,
and the gap shows up in thirty seconds.

---

## 3. The number that decides whether anything moves

MilkDrop presets react to `bass`, `mid`, `treb` and `vol`. I passed them in
normalised to 0..1, which is what you would do.

Every preset rendered as a still image.

No error. The equations compiled, the mesh ran at sixty frames a second, and
the picture did not move. It took an embarrassingly long time to work out why,
and the answer is that the convention is not 0..1 at all:

```ts
const averageRate = 1 - Math.exp(-dt / 12);
band.average += (r - band.average) * averageRate;
band.value = Math.max(0, Math.min(8, r / Math.max(0.02, band.average)));
```

Each band is divided by a **twelve-second running average of itself**, so
typical programme material sits at about **1.0** and the range runs to roughly
8.

That changes what the number *means*. It is no longer "how much bass is
there"; it is "how much bass is there compared to normal". Which is why real
presets are full of this:

```
per_frame_1 = zoom = 1.0 + 0.05*max(0, bass - 1)
```

They react to the delta from normal. That is the whole trick, and it is why a
MilkDrop visualiser moves with the kick drum instead of with the volume knob.
Hand it a 0..1 level and every one of those expressions sits at a constant.

I had to rewrite the entire bundled preset corpus once I understood it.

---

## Making the format reader test itself

One structural decision I would repeat anywhere.

The sprite atlas — every rectangle, for every control, in every sheet — is a
single data module. It is used in **both directions**: to cut sprites out of a
skin somebody downloaded, and to decide where to *draw* each sprite when
generating the default skin.

The build therefore writes a genuine `.wsz` — 12.8 kB, deflated from 582.8 kB
of procedurally painted bitmaps — and then **reads it back through the same
loader a downloaded skin goes through**, asserting 13 sheets, 24 colours and
zero warnings.

The consequence is the good bit. The default skin is not a privileged internal
rendering path. It is an ordinary archive going through the ordinary reader,
which means the ZIP parser and the BMP decoder are exercised on **every page
load**, not only when a user happens to drop a file in. A regression in the
format code breaks the default skin immediately and loudly, instead of lying
in wait for the first person with a real archive.

A caveat I had to take seriously: a reader tested only against its own writer
proves that the two agree, and nothing else. So the generated archive is also
verified with Python's `zipfile` — 16 of 16 CRCs valid, `MAIN.BMP` reading as
a 275×116 24bpp bitmap. If your encoder and decoder share a misunderstanding,
only a tool that did not come from your repository will tell you.

---

## Writing the rules down where they load themselves

I built this with [Kiro](https://kiro.dev), and the part that earned its keep
was steering documents that load conditionally.

The rules above — division by zero yields zero, bands normalise to ~1.0, the
fourth byte is not alpha — are all rules an assistant will get wrong by
default, because the default is sensible and these formats are not. Dividing
by zero *should* be an error. A fourth byte in a 32-bit pixel *should* be
alpha.

So `.kiro/steering/preset-language.md` is marked to load whenever a file under
`src/milkdrop/` is open, and `skin-format.md` whenever one under `src/skin/`
is. The rules arrive with the file instead of having to be re-explained, and
they are written with the *symptom* attached, because that is the part you
need:

> Get this wrong in either direction and the symptom is not an error. It is a
> still image.

The hooks follow from the same observation. One of them fires on the sprite
atlas and says, in as many words: run the screenshot tool, open the PNG, and
describe what you see — **do not report success from the tests alone**,
because every layout bug in this project was invisible to the tests and
obvious in the picture.

That is not a process rule. It is the thing I actually had to learn, written
down where it fires.

---

## What I'd tell you

If you are building something where the failures are silent — a renderer, a
codec, a parser for a format nobody documented — the ordinary order is
backwards. You cannot write the code and then test it, because you will not
know which parts were wrong.

Decide first how you will *see* a failure. Render it to a file and open the
file. Write the invariant as "for any input" and then actually generate the
inputs, including the hostile ones. Verify your writer with somebody else's
reader.

And when you meet something that makes no sense — a fourth byte that is not
alpha, a division by zero that yields zero, a band value that is 1.0 instead
of 0.5 — write it down with the symptom attached. In a year you will not
remember the rule, but you will recognise the symptom immediately.

---

*Nullwave is MIT-licensed. It is an independent tribute, unaffiliated with
Nullsoft, Winamp, Llama Group, or Ryan Geiss, who wrote MilkDrop. No code,
artwork or audio from those projects appears in it.*

*Built for Kiroween 2026.*
