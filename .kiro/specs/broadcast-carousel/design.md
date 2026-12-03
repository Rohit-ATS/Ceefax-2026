# Spec: broadcast-carousel — design

## The central decision: real transmission, compressed time

A faithful carousel is unusable. On real Ceefax, a page in a large magazine
could take 25 seconds to come round, and that is a demo-killing, user-hostile
wait that no judge will sit through.

The resolution is not to abandon the model but to compress it. We keep the
whole mechanism — cycle order, dwell, page wait, the number flickering in the
header — and bound the worst case to 4 seconds (R2.5). The *experience* of
waiting for a broadcast is preserved; the tedium is not. This is the one place
we knowingly deviate from authenticity, and it is recorded here so that it is
a decision rather than a bug.

## Structure

```
Carousel
  magazines: Map<number, Page[]>     keyed 1..8, page order within
  cursor:    { magazine, index, subpage, since }
  requested: number | null           what the viewer has asked for
  displayed: Page                    what is on the glass right now
```

`tick(now)` is the only mutating entry point and is called once per frame:

1. Advance `cursor` if the current page's dwell has elapsed.
2. If `requested` is set and the cursor has reached it, promote it to
   `displayed`, clear `requested`, reset reveal.
3. If `requested` has been outstanding longer than the cap, promote it anyway —
   the compression in R2.5, implemented as a deadline rather than a shortcut,
   so short waits stay genuinely variable and only long ones are clipped.
4. If nothing is requested, promote the cursor's page (the attract cycle).

Keeping all timing in one `tick` driven by the render loop means there are no
timers to leak, the carousel pauses when the tab is hidden, and the whole thing
is deterministic under test by passing a fake `now`.

## Page wait, precisely

The authentic artefact is that the header shows your page number while the
*body* is still the old page. We get that for free by compositing: the header
row is regenerated every frame from `requested ?? displayed.number`, while rows
1–24 come from `displayed`. No special case, no flicker hack.

The waiting indicator is the flashing page number itself, as it was. We do not
add a progress bar; that would be a modern affordance smuggled in.

## Where pages come from

`client.ts` owns three tiers, tried in order and cached forward:

1. The Worker's `/api/pages` — live, agent-typeset, refreshed on a cycle.
2. `localStorage` — the last successful fetch, so a cold start offline still
   has yesterday's news rather than nothing.
3. Bundled static pages compiled into the client.

Tier 3 guarantees R7.2: there is no code path that can produce an empty screen,
because the bundle is always present. Live pages replace bundled ones by page
number as they arrive, mid-cycle, without disturbing the displayed page.

## Subpage rolling vs page dwell

Both use the same dwell value, which is what real services did — a three-part
page rolled at the same rate it was transmitted. HOLD freezes `cursor.subpage`
but does *not* stop the cycle, so other magazines keep updating behind it.

## Rejected alternatives

| Option | Why not |
|---|---|
| Fetch page on request | Removes the medium. This is the whole argument of the project. |
| Fully authentic 25 s waits | Unusable, and fatal in a three-minute video. |
| WebSocket packet stream from a Durable Object | Genuinely correct, and the right answer with more time; adds a stateful service, a reconnect path and a failure mode for no visible gain over local cycling. The T42 encoder already exists, so this is a transport swap, not a redesign. |
| `setInterval` per page | Timer leaks, drift, and breaks determinism in tests. |
