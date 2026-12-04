---
inclusion: always
---

# Nullwave — what it is and what it must never become

## The pitch

A skinnable audio player and a MilkDrop-class visualiser, rebuilt from the
**file formats up**. It loads real `.wsz` skins and runs real `.milk` presets.

## Who it is for

Three audiences, in this order:

1. **Someone who used this software between 1998 and 2005.** They will know
   within two seconds whether we got it right, and they will not be able to
   articulate what is wrong — only that it is. Windowshade mode, the marquee
   gap, the seven-segment clock and the one-pixel bevels are for them.
2. **Someone who has a folder of skins or presets they cannot open.** The
   formats outlived the software. This is the only working reader some of
   those files have left.
3. **Someone who has never seen it.** For them it has to stand up as a piece
   of software on its own, which is why the visualiser is the page background
   rather than a 76-pixel window.

## The six non-negotiables

These outrank taste, deadlines and cleverness. If a change violates one, the
change is wrong, not the rule.

1. **The window is 275×116, always.** Never derived from the viewport. Scaling
   is by integer factors only, because a one-pixel bevel at 1.5× is mush.
2. **No web fonts, ever, inside a window.** Text in the player is a 5×6 bitmap
   cut from a sheet. A character outside the set becomes a space; there is no
   fallback font, because there was none.
3. **No HTML inside the picture.** Nothing is drawn over a window that is not
   a sprite from the skin. The tour's captions sit *below* the windows for
   exactly this reason.
4. **One sprite table, used in both directions.** The built-in skin is
   generated to satisfy the same atlas that reads a downloaded one. There is
   no privileged internal rendering path.
5. **Never ship art or audio we did not generate.** The skin is drawn from
   source, the music is synthesised, the presets are written here. No image
   and no audio file is an input: the repository's only images are the
   screenshots `npm run make:shots` renders, and no audio file ships at all.
6. **It works with nothing configured.** No API key, no server, no network.
   Anything that needs those is an addition, never a prerequisite.

## Tone

Dry and exact. The project is interesting because of what it *is*, not because
of adjectives. Nothing in the interface shouts. No emoji anywhere in the
product, the README or the commit log.

Nostalgia is the subject, not the mode. We are not sentimental about this
software; we are specific about it.

## What done looks like

- Someone drops a skin they made in 2001 on the window and it loads.
- Someone drops a `.milk` file and it runs.
- A judge opens the URL, presses one button, and understands the project in
  two and a half minutes without reading anything.
- Every claim in the README can be verified by running a command in it.
