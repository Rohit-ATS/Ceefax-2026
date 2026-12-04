# Nullwave 2.91 — Kiroween 2026 submission

Field-by-field copy for the Devpost form. Everything below is paste-ready;
the only blanks are the three URLs at the end.

**Before you paste anything, read the video rule.** Devpost's own wording on
the form is *"Visibility: Set to public. Private, unlisted and
password-protected videos aren't accepted."* Unlisted is **not** accepted —
set the YouTube video to Public.

---

## Field: Project name

```
Nullwave 2.91
```

## Field: Elevator pitch (200 characters)

```
A skinnable player and MilkDrop visualiser rebuilt from the file formats up. Loads real .wsz skins, runs real .milk presets, zero runtime dependencies, and no borrowed pixel or sample.
```

*(184 characters.)*

---

## Field: Project Story — "About the project"

Paste everything between the rules. It is Markdown, which the field accepts.

---

### Inspiration

Two file formats outlived the software that read them. There are folders of
`.wsz` skins and `.milk` presets on hard drives all over the world that
nothing opens any more.

Neither format was ever specified. What exists is the set of files people
actually made between 1998 and 2005, with every accident of the authoring
tools of that era baked in. That makes "just read the format" a genuinely hard
problem, and a much more interesting one than drawing something that looks
like the old software.

So Nullwave is not a tribute skin over a modern player. It is the formats,
implemented.

### What it does

**Loads real Winamp 2.x skins.** Drop a `.wsz` on the window. Underneath it is
a ZIP of BMPs at fixed sprite coordinates, and it is a mess: mixed-case
filenames within one archive, bottom-up rows, four-byte row padding, BGRA
palettes, 12-byte `BITMAPCOREHEADER`s, and 32-bit sheets whose fourth byte is
zero and is *not* alpha — honour it and the entire skin goes invisible. All of
that is handled, and a missing sheet falls back **per sheet**, so a skin that
only ever shipped four files out of thirteen still works.

**Runs real MilkDrop presets.** Drop a `.milk` file on the page. Its ns-eel
equations are lexed, parsed and compiled to closures over a `Float64Array`,
then run per frame and per vertex across a 48×36 warp mesh with frame
feedback.

**Generates its own default skin.** `npm run make:skin` writes a genuine
12.8 kB `.wsz` from 582.8 kB of procedurally painted bitmaps, then reads it
back through the same loader a downloaded skin goes through and asserts 13
sheets, 24 colours, zero warnings.

**Composes presets from a phrase.** "Slow underwater drift" becomes a preset
that runs. Claude if a key is bound, Workers AI if that binding exists, and a
seeded deterministic generator if neither — so it works with no key, no
account and no network.

**Contains no borrowed assets at all.** No image and no audio file is an
*input*. The skin is generated, the 67-glyph font is hand-cut as `'#'`/`'.'`
strings, the music is synthesised, the eight presets were written here. The
repository's only images are the screenshots `npm run make:shots` renders
from the generated skin, and no audio file ships at all.

### How I built it

TypeScript in strict mode, Vite, Vitest, fast-check, Cloudflare Workers.
**Zero runtime dependencies** — the BMP codec, the ZIP container reader and
writer, the
PNG writer, the ns-eel compiler and the synthesiser are all written in this
repository. A project whose claim is that it reads the real format cannot
outsource reading the real format.

The architectural decision everything else follows from: **the sprite atlas is
data, used in both directions** — to cut sprites out of a downloaded skin, and
to place them when generating the built-in one. The built-in skin is therefore
not a privileged internal path. It is an ordinary `.wsz` that goes through
`Skin.fromArchive` exactly as a stranger's does, so the format reader is
exercised on every page load instead of only when somebody drops a file in.

### Challenges

**Every failure in this project is silent.** Nothing crashes. The bugs are a
frame that renders black, a skin that loads upside down, a control that looks
right and is clickable two pixels to the left, a preset that renders as a
still image. Three of those four produce a picture that looks deliberate.

Two things follow.

*Layout is verified by rendering and looking.* `src/ui/render.ts` is pure —
state in, blits out, no clock and no DOM — specifically so a Node process can
render the real interface to PNG with no browser. That is how every layout bug
here was found, and none would have been caught by a unit test: a ghost digit
from a previous frame; `STEREO` rendering as `STEREC`, because six glyphs at
five pixels is thirty and the cell was twenty-nine; equaliser labels merging
into `170310600`; `1411` truncating to `141`.

*Semantics are verified by properties, not examples.* Four sources of
untrusted text reach the expression compiler. The key property — a compiled
program returns a finite double for **any** register contents — is tested by
poisoning the register file with NaN and infinities before every run. That
immediately showed that guarding every variable *write* was not enough,
because the register file is shared mutable state. Every *read* is guarded
too. Written as "handle NaN properly", that would have been a passing test and
a false claim.

And the one that decided whether anything moved at all: `bass`, `mid`, `treb`
and `vol` are divided by a twelve-second running average, so typical music
sits near **1.0**, not in 0..1. Every preset ever written assumes it — it is
why they are full of `max(0, bass - 1)`, reacting to the delta from normal
rather than to the volume knob. The entire bundled corpus had to be rewritten
once I understood this, because presets written for a 0..1 range render as a
still image, with no error anywhere.

### What I learned

That a format with no specification has no invalid files — only files some
readers rejected. And that when a subsystem has no visible failures, the test
strategy has to be chosen before the code, not after.

### What's next

Reading the `.wal` and modern skin variants; a playlist editor window; and an
honest attempt at MilkDrop 2 HLSL, which Nullwave currently parses, reports,
and deliberately does not execute.

---

## Field: Built with

25 tags, which is the maximum the form allows. Paste them one at a time.

```
typescript
javascript
html5
vite
vitest
fast-check
webgl2
webgl
canvas
web-audio-api
dsp
cloudflare-workers
cloudflare
workers-ai
claude
kiro
zero-dependencies
property-based-testing
file-formats
reverse-engineering
bitmap
zip
audio-visualization
winamp
milkdrop
```

---

## Field: "Try it out" links

| Link | URL |
|---|---|
| Live app | `[APP URL]` |
| Repository | `[REPO URL]` |

---

## Field: Image gallery

Seven stills in `gallery/`, all 1200x800 — which is the 3:2 ratio the form
asks for — and all well under the 5 MB limit. Upload them in this order; the
first is the thumbnail.

| # | File | Caption to paste |
|---|---|---|
| 1 | `1-player-and-visualiser.png` | The player and the visualiser, running. Every pixel of that window is painted by code at build time and read back out of a real `.wsz` archive. |
| 2 | `2-fullscreen-visualiser.png` | A preset composed from the phrase "deep underwater drift", running full-screen across a 48x36 warp mesh with frame feedback. |
| 3 | `3-composer-from-a-phrase.png` | Describe a preset in words and it is written, compiled by the same code the renderer uses, and run. With no API key the deterministic composer does it in the browser — which is what happened here. |
| 4 | `4-equaliser.png` | The equaliser. Those band labels — 60, 170, 310, 600 — once rendered as `170310600`, because the cells were a pixel too narrow. No test caught it; a screenshot did. |
| 5 | `5-playlist.png` | The playlist window, drawn from the skin's own chrome and `PLEDIT.TXT` colours. |
| 6 | `6-preset-warp-mesh.png` | One of eight bundled presets, all written for this project. Their equations are lexed, parsed and compiled to closures over a `Float64Array`. |
| 7 | `7-generated-skin-sheets.png` | The built-in skin: 13 BMP sheets painted from source, written to a real 12.8 kB `.wsz`, then read back through the same loader a downloaded skin goes through. |

---

## Field: Demo video URL

```
[YOUTUBE URL]
```

**Public.** Not unlisted — the form rejects unlisted.

The file is `nullwave-demo.mp4`: 2:42, 1280x720, H.264 + AAC. Title,
description and tags to paste into YouTube are in [docs/VIDEO.md](docs/VIDEO.md).

---

## Field: "Explain how your project meets the main technology requirement"

Paste the block between the rules. Every count in it is checkable by
`find .kiro -type f`, which returns 27.

---

Nullwave was specified and built in Kiro. `/.kiro` is in the repository root
and is not gitignored: **6 steering documents, 4 specs, 5 agent hooks, 3
custom agents and an MCP configuration — 27 files**, which `find .kiro -type f`
confirms. The full write-up is in `docs/KIRO.md`.

Taking each product in turn:

| Product | Used | Where |
|---|---|---|
| Kiro IDE / spec-driven workflow | Yes | The whole project; requirements → design → tasks before code |
| Steering | Yes, 6 docs | `.kiro/steering/` — 3 `always`, 3 `fileMatch` |
| Specs | Yes, 4 × 3 docs | `.kiro/specs/` — cited **by path** from the test suite |
| Agent hooks | Yes, 5 | `.kiro/hooks/*.kiro.hook` |
| Custom agents | Yes, 3 | `.kiro/agents/*.json` |
| MCP | Yes, 3 servers | `.kiro/settings/mcp.json` |
| Property-based testing | Yes, 12 properties | `tests/properties.test.ts`, specified in steering |
| Powers | **No** | Not used; everything above is the honest list |

**Steering — `.kiro/steering/`, 6 documents.**
Three load on every interaction (`inclusion: always`): `product.md` (what the
project must never become), `tech.md` (the stack and the layering rules),
`structure.md` (repository conventions).

Three load only when a matching file is open (`inclusion: fileMatch`), and
those are the ones that earned their keep:

* `skin-format.md` → `src/{skin,core}/**|tools/make-skin.ts`
* `preset-language.md` → `src/milkdrop/**|worker/**`
* `testing.md` → `tests/**|src/milkdrop/compose.ts`

They carry the rules an assistant gets wrong **by default, because the
default is sensible and these formats are not**: division by zero yields zero
rather than erroring; audio bands normalise to ≈1.0 rather than 0–1; the
fourth byte of a 32-bit skin bitmap is zero and is *not* alpha. Each rule is
written with its symptom attached, because the symptom is the part you need —
get the band convention wrong and there is no error, there is a still image.
Attaching those to a `fileMatchPattern` means they arrive with the file
instead of being re-explained, which is the difference between a correct
engine and a plausible one.

**Specs — `.kiro/specs/`, 4 features × 3 documents.**
`skin-engine`, `milkdrop-engine`, `audio-engine`, `preset-composer`, each in
requirements → design → tasks form with EARS acceptance criteria. Every
design opens with a **named risk** and justifies its decisions against it,
rejected alternatives included.

These are not documentation written afterwards. **The test suite cites them
by path**, because the named risk is the reason those tests exist:

> The named risk in `.kiro/specs/skin-engine/design.md` is a control that
> LOOKS right and is clickable two pixels to the left.
> — `tests/layout.test.ts`

> The named risk in `.kiro/specs/milkdrop-engine/design.md` is that a
> plausible-looking evaluator silently disagrees with MilkDrop on edge cases.
> — `tests/expr.test.ts`

**Agent hooks — `.kiro/hooks/`, 5.**
Each guards one class of silent failure, and each fires on a real trigger:

| Hook | Fires on | Guards |
|---|---|---|
| `sprite-atlas-guard` | edit to `src/skin/sprites.ts` | the atlas is used in both directions — to cut sprites out of a downloaded skin and to draw them into the generated one |
| `preset-semantics-guard` | edit to `src/milkdrop/{expr,preset,compose}.ts` | the ns-eel edge cases whose failures are a black frame |
| `no-borrowed-assets` | any file created | the no-borrowed-assets claim, plus the zero-dependency rule |
| `spec-drift` | edit to `.kiro/specs/**/*.md` | a spec that confidently describes an older version of the code |
| `claims-audit` | edit to `README.md`, `SUBMISSION.md`, `BLOG.md`, `docs/*.md` | every published number being reproducible by a command |

The atlas guard refuses to let a passing test count as evidence about layout:

> Run `npm run make:shots`, then read the PNGs and describe what you actually
> see. Do not report success from the tests alone — every layout bug in this
> project was invisible to the tests and obvious in the screenshot.

The claims audit exists because of a real failure: a "19 kB gzipped" figure
was once published here that covered JavaScript only, against a real total of
24.0 kB. The hook names that mistake so it cannot repeat — and it caught a
second one on submission day, a claim that the repository contains "no image
files" when it ships 20 generated screenshots. The true claim is that no
image is an *input*. That correction is in the commit history.

**Custom agents — `.kiro/agents/`, 3.**
Each is a working posture with a narrow tool set and a scoped resource list,
not a persona:

* **`format-archaeologist`** — reads undocumented binary formats as they
  actually occur rather than as a specification would describe them. Scoped
  to `src/core/bitmap.ts`, `src/core/zip.ts`, `src/skin/sprites.ts`. Its rule:
  *a format with no specification has no invalid files, only files some
  readers rejected.*
* **`preset-wright`** — writes and audits ns-eel equations against the house
  grammar and the ≈1.0 band convention. Rejects rather than repairs: a line
  referencing an unknown register is discarded with the reason recorded, and
  the reason is the interesting output.
* **`pixel-inspector`** — the only part of the project that looks at the
  output. Renders the real interface headlessly to PNG and describes what it
  sees. Its rule: *if you cannot describe it, you have not looked.*

**MCP — `.kiro/settings/mcp.json`, 3 servers.**
`fetch` (reading archived format notes during design), `filesystem`, and
`git`. The auto-approve lists are the deliberate part: **reads are
auto-approved and writes are not.** `filesystem` auto-approves `read_file`,
`list_directory` and `search_files` but prompts on writes, so a spec-driven
run cannot quietly rewrite the sprite atlas. `git` auto-approves `git_status`,
`git_diff`, `git_log` and `git_show` — which the `spec-drift` and
`claims-audit` hooks need in order to tell spec-wrong from code-wrong — but
never `commit` or `push`.

**Property-based testing.**
Specified in `.kiro/steering/testing.md`, implemented in
`tests/properties.test.ts`: **12 properties at 300–500 runs each**, over
arbitrary ASCII and a deliberately poisoned register file. The central
invariant is that a compiled program returns a **finite double for any
register contents**, with NaN and both infinities written into the registers
before every run. That immediately showed that guarding every variable
*write* was not enough, because the register file is shared mutable state —
so every *read* is guarded too. Written as "handle NaN properly", it would
have been a passing test and a false claim.

It also caught a bug on submission day that nobody would have thought to
look for. The property failed on roughly one run in three with the
counterexample `"__proto__"`. The compiler's lookup tables for functions and
constants were object literals, so `CONSTANTS['__proto__']` returned
`Object.prototype` rather than undefined — and a preset containing that one
word compiled to a program returning an **object** where every caller expects
a double. `finite()` could not help, because `Number.isFinite` says nothing
useful about an object. `__proto__(1)` was worse: the lookup succeeded,
`.arity` was undefined, and destructuring it threw a `TypeError`, breaking
the compiler's promise that every malformed input raises `ExprError` and
nothing else. Preset text is untrusted by design — files a user drops in, and
equations a language model wrote — so this was reachable. Both tables are now
`Map`s, which have no prototype chain to inherit through, and
`tests/expr.test.ts` pins it for `__proto__`, `constructor`, `toString`,
`valueOf` and `hasOwnProperty`. 71 tests pass in total.

**Powers:** not used. Everything above is specs, steering, hooks, custom
agents, MCP and property-based testing.

---

## Field: "Disclose any pre-existing code or work you used"

Paste the block between the rules. Everything in it is checkable against the
git history of the repository you are submitting.

---

**Nullwave is a new project, written for Kiroween 2026.** It was not
scaffolded from a starter kit, template or boilerplate — no `create-vite`, no
Workers starter. `package.json` declares **zero runtime dependencies**, so
nothing third-party ships in the 34.3 kB bundle.

Standard tooling, which this question exempts but which I will list anyway:
TypeScript, Vite, Vitest, fast-check, esbuild, Wrangler and
`@cloudflare/workers-types`, all dev dependencies.

Three disclosures:

**1. This repository previously held a different project of mine.** Its first
commit, `5e604fe` on 2026-12-03, is *CEEFAX 2026*, a separate Kiroween entry.
I built Nullwave in the same repository instead of starting a new one.

No CEEFAX code survives — `git grep -il "ceefax\|teletext\|mode7"` against
`HEAD` returns nothing, and that project's specs, steering documents, hooks
and agents were all deleted. But I did **reuse my own scaffolding from it and
then rewrite it**: `tsconfig.json`, `tsconfig.worker.json`, `vite.config.ts`,
`wrangler.jsonc`, the `package.json` scripts, `index.html`, the Worker entry
point, and the shape of `src/ui/autopilot.ts` — the guided-tour module, whose
`Step` interface and `TOUR` array structure are carried over, though every
step and caption in it is new. `LICENSE` is byte-identical, being the
unmodified MIT text. All of it is my own prior work and all of it is visible
in the history: `git diff 5e604fe HEAD -- <file>` shows every line.

**2. DEFLATE is the platform's, not mine.** The ZIP *container* — central
directory parsing, local headers, the writer, and CRC-32 — is implemented in
`src/core/zip.ts`. The compression itself is delegated to
`DecompressionStream('deflate-raw')` in the browser and `node:zlib` in the
build tool. The CRC-32 table is generated at runtime from the standard
polynomial `0xedb88320` rather than copied from anywhere. I would rather say
this than let "the ZIP reader is written here" be read as a claim about the
compression algorithm.

**3. No code, artwork or audio from Winamp, Nullsoft or MilkDrop.** Both file
formats are read from the observed behaviour of the files themselves, not from
any source or specification of those projects. Nullwave is an independent
tribute, unaffiliated with and unendorsed by any of them.

**No borrowed assets.** No image and no audio file is an *input*: the skin is
painted from source at build time and written out as a real `.wsz`, the
67-glyph bitmap font is hand-cut as `'#'`/`'.'` strings, the music is
synthesised, and all eight presets were written for this project. The only
images in the repository are screenshots `npm run make:shots` generates, and
no audio file ships at all.

---

## Field: Bonus Blog Prize — blog post URL

The prize requires a post **about Kiro**, published **during the submission
period** (so: publish it today, before you submit, and paste the live URL).

`BLOG.md` does not qualify. It is about rebuilding the file formats, with
Kiro as one section near the end — the prize asks for a post about Kiro.

**`BLOG-KIRO.md` is the one to publish.** It is written for dev.to, with the
front matter already in place; flip `published: false` to `true`. Tags are
`kiro, ai, testing, webdev` — dev.to allows four.

```
[BLOG POST URL]
```

---

## Field: Best Kiro Crew Bonus Prize

**Not entered.** This project does not include a Kiro Crew app — `git ls-files`
returns no match for "crew", and there is nothing of the kind in `/.kiro`.

The prize states that all items are required to qualify, so leave this field
blank rather than pointing it at the main repository. Submitting the Nullwave
repo here would be claiming something the repo does not contain, and the first
judge to open it would find that out.

---

## Field: Kiroween category

Nullwave is a **resurrection**: two file formats whose software is gone,
implemented again rather than imitated.

---

## How Kiro was used

**`/.kiro` contains 6 steering documents, 4 specs, 5 agent hooks, 3 custom
agents and an MCP configuration.** The full write-up is at
[docs/KIRO.md](docs/KIRO.md).

**Steering.** Three documents load always; three load only when a matching
file is open. The conditional ones carry the rules that an assistant gets
wrong by default, because the default is sensible and these formats are not —
division by zero yields zero; bands normalise to ~1.0 and not 0..1;
`parseFloat('0.97*bass')` silently returns `0.97`. Putting those in a file
that loads automatically whenever anyone opens `src/milkdrop/` is the
difference between a correct engine and a plausible one.

**Specs.** Four features in requirements → design → tasks form, EARS
acceptance criteria, and each design opens with a **named risk** and justifies
its decisions against it, rejected alternatives included.

These are not documentation written afterwards. The test suite cites them *by
path*, because the named risk is why those tests exist:

> The named risk in `.kiro/specs/skin-engine/design.md` is a control that
> LOOKS right and is clickable two pixels to the left.
> — `tests/layout.test.ts`

**Hooks.** Five, each guarding a class of silent failure. The atlas guard
refuses to let a passing test count as evidence about layout:

> Run `npm run make:shots`, then read the PNGs and describe what you actually
> see. Do not report success from the tests alone — every layout bug in this
> project was invisible to the tests and obvious in the screenshot.

The claims audit exists because of a real failure: a "19 kB gzipped" figure
was once published here that covered JavaScript only, against a real total of
24.0 kB. The hook now names that mistake so it cannot repeat.

**Agents.** `format-archaeologist`, `preset-wright`, `pixel-inspector` — each
a working posture with a narrow tool set and a scoped resource list.

**Property-based testing**, which the judging guidance asks about
specifically, is specified in `.kiro/steering/testing.md` and implemented in
`tests/properties.test.ts`: twelve properties at 300–500 runs each, over
arbitrary ASCII and a poisoned register file.

---

## Verifiable claims

Every figure below is reproduced by the command next to it.

| Claim | Command | Value |
|---|---|---|
| Tests | `npm test` | 71 passing |
| Bundle, gzipped | `npm run build` | 34.3 kB total |
| Runtime dependencies | `cat package.json` | 0 |
| Generated skin | `npm run make:skin` | 12.8 kB `.wsz` from 582.8 kB of bitmaps |
| Round trip | `npm run make:skin` | 13 sheets, 24 colours, 0 warnings |
| Presets | — | 8, all original |
| Font | — | 67 glyphs, 5×6, hand-cut |

The generated `.wsz` has also been verified externally with Python's
`zipfile`: 16 of 16 CRCs valid, `MAIN.BMP` reads as 275×116 24bpp.

---

## Links

- **Live:** `[APP URL]`
- **Repository:** `[REPO URL]`
- **Video:** `[YOUTUBE URL]`

## Licence

MIT.

---

## Trademark note

Nullwave is an independent tribute, unaffiliated with and unendorsed by
Nullsoft, Winamp, Llama Group, or Ryan Geiss, who wrote MilkDrop. No code,
artwork or audio from those projects appears in this repository. The formats
are read from the public behaviour of the files themselves. This note is in
the README and in the application's own colophon.
