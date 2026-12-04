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

Lead with the invisible-skin bug. It is the one detail in this project that
lands on someone who has never heard of Winamp, because every engineer has
shipped a change that broke nothing and fixed nothing visible.

Two rules this post is built around:

* **The hashtag is the first line.** Competition rule.
* **The first two lines are the whole post** until someone taps "see more".
  Everything before the fold has to earn the tap.

### Post

> #KiroweenHackathon26
>
> I changed one line of code and my entire app went invisible.
>
> No error. No warning. The window rendered at exactly the right size, in
> exactly the right place, and you could see straight through it.
>
> The line was this:
>
> a = bytes[o + 3]
>
> A 32-bit bitmap has four bytes per pixel. Blue, green, red, and a fourth
> one. Obviously the fourth one is alpha.
>
> It isn't.
>
> In Winamp skins from 1999 that byte is almost always zero. It's padding.
> The authoring tools of the era wrote 32-bit BMPs and left it alone, because
> the header format has no alpha channel and nobody was reading it as one.
> Honour it and every pixel in the skin becomes fully transparent.
>
> I spent this hackathon rebuilding a 1998 media player. Not the look of it —
> the file formats underneath. Winamp skins and MilkDrop presets. People made
> hundreds of thousands of both, and they're sitting on hard drives right now
> with nothing left that opens them.
>
> Neither format was ever specified. There's no document anywhere. What
> exists is the files people actually made between 1998 and 2005, with every
> accident of the tools of that era baked in.
>
> But the thing I'll take to the next project isn't about bitmaps.
>
> Nothing in this codebase crashes.
>
> The bugs are a black frame. A skin loaded upside down. A control that looks
> right and is clickable two pixels to the left. A visualiser that renders a
> still image instead of moving.
>
> Not one of them produces a stack trace. Three of the four look like a
> design decision.
>
> I had STEREO rendering as STEREC for a full day and walked straight past
> it, because six glyphs at five pixels is thirty and the cell was
> twenty-nine — and the result still looks like a word.
>
> If your bugs announce themselves, you can write the tests afterwards.
>
> If your bugs are invisible, you have to decide how you'll see a failure
> before you write the code, because you won't be able to tell when you
> needed it.
>
> So the renderer is a pure function. State in, pixels out, no clock and no
> DOM. A script renders the real interface to a PNG with no browser running,
> and then I open the file and look at it.
>
> Every layout bug in this project was found that way. Not one of them would
> have been caught by a unit test.
>
> There's no substitute for looking.
>
> Built with Kiro. MIT, zero runtime dependencies, 34 kB.

### Shorter version

Use this one if the long post feels like too much for your feed. Same hook,
no second act.

> #KiroweenHackathon26
>
> I changed one line of code and my entire app went invisible.
>
> No error. No warning. The window rendered at exactly the right size, in
> exactly the right place, and you could see straight through it.
>
> A 32-bit bitmap has four bytes per pixel: blue, green, red, and a fourth
> one. Obviously the fourth one is alpha.
>
> It isn't. In Winamp skins from 1999 that byte is padding, and it's almost
> always zero. Honour it as alpha and every pixel goes fully transparent.
>
> I spent this hackathon rebuilding a 1998 media player from its file formats
> up — real .wsz skins, real .milk MilkDrop presets, zero runtime
> dependencies, nothing borrowed.
>
> The lesson wasn't about bitmaps. Nothing in this codebase crashes. The bugs
> are a black frame, a skin upside down, a control that's clickable two
> pixels to the left. No stack traces, and most of them look deliberate.
>
> If your bugs are invisible, you have to decide how you'll see a failure
> before you write the code. You won't be able to tell when you needed it.
>
> Built with Kiro. MIT, 34 kB.

### Posting notes

These are about reach, not copy, and they matter at least as much:

* **Upload `nullwave-demo.mp4` natively.** Do not post a YouTube link as the
  media — LinkedIn is widely reported to suppress posts whose main payload
  sends people off-platform, and it pushes native video hard. The YouTube URL
  belongs in the Devpost form, not in this post.
* **Put the repo link in the first comment**, not the post body, for the same
  reason. Then edit the post to say "link in the comments" if you like.
* **Answer every comment in the first hour.** Replies are the single
  strongest signal you control.
* Post Tuesday–Thursday morning in your own timezone, not at night.

One honest caveat: copy is the part you control, but reach on LinkedIn is
mostly a function of who already follows you and who engages in the first
hour. A good post in a small network does not out-perform a mediocre post in
a large one. Send it to a handful of people who will actually reply.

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
