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
> dependencies. No borrowed art and no audio file in the repo — the skin is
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

A launch post: what you built, what is good about it, where to try it. The
hashtag is the first line — competition rule — and the first two lines are
the whole post until someone taps "see more", so they have to earn the tap.

One line in it is not optional. You claim no affiliation with Winamp or
Nullsoft in the README, in the app's colophon and in the Devpost entry, so
the claim has to be in the post that reaches the most people too.

### Post

> #KiroweenHackathon26
>
> I rebuilt Winamp.
>
> Not a lookalike — it opens the real files.
>
> Drag a .wsz skin from 2001 onto the window and it loads. Drag a .milk
> MilkDrop preset on and it runs: the equations get lexed, parsed, compiled
> and executed across a 48×36 warp mesh, sixty times a second.
>
> It's called Nullwave. It runs in a browser tab. [LINK]
>
> Three things I'm proud of.
>
> Zero runtime dependencies. The BMP decoder, the ZIP reader, the expression
> compiler and the synthesiser are all written in the repository. A project
> whose entire claim is that it reads the real format can't outsource reading
> the real format.
>
> Nothing in it is borrowed. The skin is painted from source at build time
> and written out as a genuine 12.8 kB .wsz, then loaded back through the
> same reader a stranger's skin goes through. The 67-glyph bitmap font is
> hand-cut as '#' and '.' strings. The music is synthesised in the browser.
> The eight presets were written for this.
>
> The whole thing is 34 kB gzipped.
>
> You can also just describe a preset. Type "a slow underwater drift, deep
> and cold" and it writes one, compiles it with the same code the renderer
> uses, and runs it. No API key, no account, no network — there's a
> deterministic composer that does it in the browser.
>
> Built with Kiro for Kiroween. MIT licensed, source in the comments.
>
> Not affiliated with Winamp or Nullsoft. It's an independent
> reimplementation of two file formats that outlived their software.

### Shorter version

> #KiroweenHackathon26
>
> I rebuilt Winamp.
>
> Not a lookalike — it opens the real files. Drag a .wsz skin from 2001 onto
> the window and it loads. Drag a .milk MilkDrop preset on and its equations
> get compiled and run across a warp mesh, sixty times a second.
>
> Zero runtime dependencies — the BMP decoder, the ZIP reader and the
> expression compiler are all written in the repo. Nothing in it is borrowed:
> the skin is generated, the font is hand-cut, the music is synthesised. The
> whole thing is 34 kB.
>
> It's called Nullwave and it runs in a browser tab. MIT, built with Kiro.
>
> Not affiliated with Winamp or Nullsoft — it's an independent
> reimplementation of the file formats.
>
> [LINK]

### Posting notes

Reach is decided here more than in the wording:

* **Upload `nullwave-demo.mp4` natively.** Do not post a YouTube link as the
  media. LinkedIn is widely reported to suppress posts whose payload sends
  people off-platform, and it pushes native video hard. The YouTube URL
  belongs in the Devpost form.
* **Repo link in the first comment**, same reason. The post says "source in
  the comments", so put it there within a minute of posting.
* **Answer every comment in the first hour.** Replies are the strongest
  signal you actually control.
* Post Tuesday–Thursday morning in your own timezone.

One honest caveat: the copy is the part you control, the reach mostly isn't.
A good post in a small network doesn't beat a mediocre one in a large
network. Send it directly to a dozen people who will actually reply — that
does more than any rewrite.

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
