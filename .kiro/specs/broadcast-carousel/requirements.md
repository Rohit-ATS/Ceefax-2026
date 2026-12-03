# Spec: broadcast-carousel — requirements

## Introduction

This is the spec that decides whether CEEFAX 2026 is a resurrection or a
costume. A website fetches the page you asked for. Teletext did not: pages were
transmitted in an endless cycle, and your decoder sat waiting for the one you
had requested to come past again. That wait — the `100` in the corner while the
page number flickered — is the defining experience of the medium.

We implement the transmission model, not a page router.

## Requirements

### R1 — Magazines and cycling

**User story:** As a viewer, I want to feel that pages are arriving rather than
being fetched, so that the medium is the real one.

1. THE SYSTEM SHALL organise pages into eight magazines addressed by the first
   digit of the page number, with magazine 8 travelling as 0 on the wire.
2. THE SYSTEM SHALL transmit pages in a repeating cycle in page-number order
   within each magazine.
3. THE SYSTEM SHALL transmit each page for a per-page dwell time, defaulting to
   8 seconds, configurable per page via the `.tti` `CT` field.
4. THE SYSTEM SHALL continue cycling with no viewer interaction.

### R2 — Page request and page wait

1. WHEN the viewer enters a three-digit page number THE SYSTEM SHALL display
   that number in the header immediately, before the page itself arrives.
2. WHILE the requested page has not yet come round THE SYSTEM SHALL continue
   displaying the previously received page and SHALL show a waiting indicator.
3. WHEN the requested page arrives in the cycle THE SYSTEM SHALL display it.
4. WHERE a requested page is already the page being transmitted THE SYSTEM
   SHALL display it without an artificial delay.
5. THE SYSTEM SHALL cap the worst-case wait so that no request takes more than
   4 seconds, because a viewer in 2026 will not wait 25 seconds for page 302
   however authentic that would be.
6. WHEN the viewer enters a page number that does not exist THE SYSTEM SHALL
   wait, then show the nearest existing page in that magazine, as a real
   decoder effectively did.

### R3 — Subpages

1. WHERE a page has multiple subpages THE SYSTEM SHALL roll them automatically
   at the page's dwell interval.
2. THE SYSTEM SHALL display the current subpage position on the page.
3. WHEN the viewer presses HOLD THE SYSTEM SHALL stop subpage rolling and
   SHALL indicate that the page is held.
4. WHEN the viewer releases HOLD THE SYSTEM SHALL resume rolling from the
   current subpage.

### R4 — FASTEXT

1. THE SYSTEM SHALL support four coloured links per page, as broadcast in the
   `FL` field.
2. WHEN the viewer presses a colour key THE SYSTEM SHALL request the
   corresponding page.
3. THE SYSTEM SHALL display the four link labels on row 24 in their key
   colours.

### R5 — Clock and header

1. THE SYSTEM SHALL update the header clock every second, on every page,
   including pages that are otherwise static.
2. THE SYSTEM SHALL overwrite columns 0–7 of row 0 with the page number
   currently being displayed, as a decoder does.

### R6 — Reveal and conceal

1. WHEN a page contains concealed cells THE SYSTEM SHALL hide them until the
   viewer presses REVEAL.
2. WHEN the viewer navigates away THE SYSTEM SHALL reset reveal to off.

### R7 — Resilience

1. WHEN the broadcast API is unreachable THE SYSTEM SHALL continue cycling the
   last pages it received, or the bundled pages if it has received none.
2. THE SYSTEM SHALL NOT display a loading state, an error page, a spinner or an
   empty screen at any time. A decoder with no signal shows the last field it
   received.
3. THE SYSTEM SHALL refresh live pages in the background without interrupting
   the page on screen.

### R8 — Wire format

1. THE SYSTEM SHALL be able to serialise any page to T42 packets and to `.tti`,
   and to reconstruct it from either.
2. THE SYSTEM SHALL NOT transmit rows that are entirely blank.
