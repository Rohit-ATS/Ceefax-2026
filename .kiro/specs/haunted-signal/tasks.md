# Spec: haunted-signal — tasks

- [x] 1. Degradation model
  - [x] 1.1 Single 0..1 value threaded to rasteriser and display (_R1.1_)
  - [x] 1.2 Cell dropout after background paint (_R1.2, R1.3_)
  - [x] 1.3 Row jitter in the rasteriser (_R1.1_)
  - [x] 1.4 Exponential ramp on entering/leaving magazine 6 (_R1.4_)
- [x] 2. Ghost packets
  - [x] 2.1 Previous-page row persistence above threshold (_R2.1_)
  - [x] 2.2 Bit-flip corruption of character codes, not pixels (_R2.2_)
  - [x] 2.3 Header clock stays accurate throughout (_R2.3_)
- [x] 3. Page 666 content, three subpages, all factual (_R3_)
- [x] 4. Synthesised audio
  - [x] 4.1 Line whistle, mains hum, key clicks, data burst (_R4.1, R4.2_)
  - [x] 4.2 Detune and noise driven by degradation (_R4.3_)
  - [x] 4.3 Muted by default, visible control (_R4.4_)
- [x] 5. Restraint review against R5 before shipping (_R5_)

## Remaining — for the Kiro session

- [x] 6. Property-based test: for any degradation in 0..1 and any page, the
      corrupting carousel still produces 25 rows of exactly 40 bytes, with
      every byte ≤ 0x7F. Corruption must never be able to crash the renderer
      or change the geometry (_R1.1, R2.2_)
- [ ] 7. Property-based test: at degradation 0, the pipeline is bit-identical
      to the uncorrupted page — no decay leaks into the sober service (_R5.2_)
- [ ] 8. Accessibility audit of magazine 6: confirm flash rate never exceeds
      the Level 1 duty cycle, and that the parallel text layer still reports
      concealed rows correctly after REVEAL (_R5.1_)
