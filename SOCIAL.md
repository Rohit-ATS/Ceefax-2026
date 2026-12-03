# Social posts

**The hashtag must be the FIRST thing in the post.** Competition rule for the
Social Blitz prize — not at the end, not in a reply.

---

## X / Twitter — main post

> #KiroweenHackathon26
>
> I rebuilt a 1998 media player from the file formats up.
>
> It loads real .wsz skins and runs real .milk MilkDrop presets. Zero runtime
> dependencies. No image files and no audio files in the repo — the skin is
> generated, the font is hand-cut, the music is synthesised.
>
> [LINK]

Attach: `docs/shots/stacked.png`

---

## Thread (optional, post under the above)

**2/**
> The hardest bug: in a 32-bit skin bitmap the fourth byte is zero, and it is
> NOT alpha. Read it as alpha and the entire skin loads perfectly — and is
> completely invisible. No error, no warning. The window is exactly right and
> you can see straight through it.

**3/**
> Second hardest: MilkDrop's bass/mid/treb aren't 0–1. They're divided by a
> 12-second running average, so normal music sits at 1.0.
>
> That's why presets are full of max(0, bass - 1) — they react to the delta
> from normal. It's what makes a visualiser move with the kick drum instead
> of with the volume knob.
>
> Pass 0–1 and every preset renders as a still image. Silently.

**4/**
> Nothing in this project crashes. The bugs are: black frame, skin upside
> down, a control that looks right and is clickable two pixels to the left, a
> preset that doesn't move.
>
> So the renderer is a pure function and a Node script renders the real UI to
> PNG with no browser. Then I open it and look at it.
>
> That's how every layout bug was found.

**5/**
> And the expression compiler is property-tested over arbitrary ASCII.
>
> The key property: a compiled program returns a finite double for ANY
> register contents — and the test poisons the registers with NaN first.
>
> That's what showed me guarding every write wasn't enough. The register file
> is shared, so every read needs guarding too.

**6/**
> Built with @kirodotdev. 6 steering docs, 4 specs, 5 agent hooks, 3 custom
> agents.
>
> The steering docs load conditionally — the ns-eel rules arrive whenever you
> open src/milkdrop/, with the symptom attached, because the symptom is the
> part you need.
>
> Code: [REPO]

---

## LinkedIn

> #KiroweenHackathon26
>
> I spent this hackathon rebuilding a 1998 media player — not the look of it,
> the file formats underneath it.
>
> Two formats outlived their software. A .wsz skin is a ZIP of bitmaps at
> fixed sprite coordinates; a .milk preset is a few dozen lines of equations
> in a small C-flavoured language. People made hundreds of thousands of both,
> and they're sitting on hard drives with nothing left that opens them.
>
> Neither was ever specified. What exists is the files people actually made
> between 1998 and 2005, with every quirk of the authoring tools baked in.
>
> Nullwave reads both. TypeScript, zero runtime dependencies — the BMP codec,
> the ZIP reader, the expression compiler and the synthesiser are all written
> from scratch, because a project whose claim is that it reads the real format
> can't outsource reading the real format. No image files and no audio files
> in the repository: the skin is generated at build time, the 67-glyph font is
> hand-cut, the music is synthesised.
>
> The engineering lesson was about testing. Nothing in this codebase crashes.
> The failures are a black frame, a skin loaded upside down, a control that
> looks right and is clickable two pixels to the left. No stack traces, and
> most of them look deliberate.
>
> So: the renderer is a pure function, and a Node script renders the real
> interface to PNG with no browser, which I then open and look at. Every
> layout bug was found that way. And the expression compiler is
> property-tested over arbitrary input, with the register file deliberately
> poisoned with NaN before each run — which is what revealed that guarding
> every write wasn't enough, because the registers are shared state.
>
> If your failures are silent, you have to choose the verification strategy
> before you write the code. You won't be able to tell when you needed it.
>
> Built with Kiro. Full write-up and source: [LINK]

---

## Reddit — r/webdev, r/typescript

**Title:** I rebuilt a 1998 media player from the file formats up — real .wsz
skins, real .milk presets, zero dependencies

**Body:** post the blog, lightly trimmed. Lead with the fourth-byte bug; that
is the part people respond to. Put the hashtag in a comment rather than the
title — it reads as spam in a Reddit title and the subreddits will remove it.

---

## Checklist

- [ ] Hashtag is the **first** text in the post
- [ ] `docs/shots/stacked.png` attached
- [ ] Live URL works in a logged-out incognito window
- [ ] Repository is public and the LICENSE shows in the About panel
- [ ] No personal email, no file paths from your machine in any screenshot
