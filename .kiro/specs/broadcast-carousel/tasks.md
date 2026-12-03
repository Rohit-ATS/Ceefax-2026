# Spec: broadcast-carousel — tasks

- [x] 1. Carousel core
  - [x] 1.1 Magazine map keyed 1..8 with ordered pages (_R1.1, R1.2_)
  - [x] 1.2 Per-page dwell from the `CT` field, default 8 s (_R1.3_)
  - [x] 1.3 Single `tick(now)` advancing the cycle (_R1.4_)
- [x] 2. Page request and wait
  - [x] 2.1 Header shows the requested number before the body arrives (_R2.1, R2.2_)
  - [x] 2.2 Promote on arrival; immediate when already transmitting (_R2.3, R2.4_)
  - [x] 2.3 4-second deadline cap (_R2.5_)
  - [x] 2.4 Nearest-page fallback within the magazine (_R2.6_)
- [x] 3. Subpages
  - [x] 3.1 Automatic rolling at dwell interval with position display (_R3.1, R3.2_)
  - [x] 3.2 HOLD freezes the subpage and indicates held state (_R3.3, R3.4_)
- [x] 4. FASTEXT colour keys and the row 24 strip (_R4_)
- [x] 5. Live header clock, page number overwrite (_R5_)
- [x] 6. Reveal, reset on navigation (_R6_)
- [x] 7. Three-tier page source with offline fallback (_R7_)
- [x] 8. T42 and `.tti` serialisation both directions (_R8_)

## Remaining — for the Kiro session

- [ ] 9. Property-based tests for the transport round trips
  - [ ] 9.1 For any generated page, `fromTti(toTti(p))` reproduces every
        non-blank row byte for byte (_R8.1_)
  - [x] 9.2 For any generated page, `decodeT42(encodePageT42(p))` reproduces
        the page number, flags and all non-blank rows (_R8.1_)
  - [x] 9.3 `unham84(ham84(n)) === n` for all nibbles, and for every
        single-bit corruption of every codeword (_R8.1_)
  - [x] 9.4 Odd parity: every encoded text byte has an odd population count
  - [x] 9.5 Blank rows are never emitted (_R8.2_)
- [ ] 10. Deterministic carousel tests driven by a fake clock
  - [ ] 10.1 A request is never served faster than the cycle would allow,
        and never slower than the 4 s cap (_R2.3, R2.5_)
  - [ ] 10.2 HOLD freezes the subpage while other magazines keep advancing
        (_R3.3_)
- [ ] 11. `.t42` export from the UI, so a page composed by an agent can be
      downloaded and handed to a real VBI inserter (_R8.1; the proof that this
      is a resurrection and not a costume_)
