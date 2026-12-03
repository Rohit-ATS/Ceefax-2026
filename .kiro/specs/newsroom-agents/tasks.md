# Spec: newsroom-agents — tasks

- [x] 1. Feed layer in the Worker
  - [x] 1.1 Keyless fetchers for HN, Wikipedia, Open-Meteo, USGS, ISS, CoinGecko (_R1.1, R1.2_)
  - [x] 1.2 Last-good-page cache; failures never surface (_R1.3_)
  - [x] 1.3 Source attribution on every page (_R1.4_)
- [x] 2. Deterministic typesetter
  - [x] 2.1 Word wrap to 39 columns, house-style colouring (_R3.1, R2.6_)
  - [x] 2.2 Used whenever the model is absent or invalid (_R3.2, R3.3_)
- [x] 3. Sub-editor agent
  - [x] 3.1 Prompt assembled from steering plus token table (_R2.1_)
  - [x] 3.2 Markup-only output contract (_R2.2_)
  - [x] 3.3 Per-row validation through the markup compiler (_R2.3_)
  - [x] 3.4 Row-level fallback substitution (_R2.4_)
  - [x] 3.5 No-new-facts constraint in the prompt (_R2.5_)
- [x] 4. Graphics agent
  - [x] 4.1 Bar charts in separated mosaics (_R5.1_)
  - [x] 4.2 Weather map in contiguous mosaics (_R5.2_)
  - [x] 4.3 ASCII-bitmap intermediate, reviewable in source (_R5.3_)
- [x] 5. The Oracle, page 401
  - [x] 5.1 Question entry and page-wait answer delivery (_R4.1, R4.4_)
  - [x] 5.2 14-row typeset answer (_R4.2_)
  - [x] 5.3 Bundled corpus fallback (_R4.3_)
- [x] 6. Cadence and cache; zero-key operation (_R6_)

## Remaining — for the Kiro session

- [ ] 7. Property-based tests for the markup compiler, which is the referee for
      every agent output
  - [x] 7.1 For arbitrary strings, `row()` in lenient mode always returns
        exactly 40 bytes and never throws (_R2.3_)
  - [x] 7.2 For arbitrary token sequences, every emitted byte is ≤ 0x7F
  - [ ] 7.3 `widthOf(m) <= 40` for all m; and for any m that compiles, the
        compiled bytes re-rendered through `resolveRow` never exceed the grid
  - [x] 7.4 `art()` is total: any 3n lines of any width produce n valid rows
- [ ] 8. A golden-file test asserting the deterministic typesetter's output for
      a fixed feed payload, so the fallback cannot silently regress (_R3.3_)
- [ ] 9. Adversarial agent-output tests: feed the validator prompt-injected and
      over-wide model responses and assert the page still compiles (_R2.4_)

## Findings from 7.1

Task 7.1 failed on its fourteenth generated input and shrank the counterexample
to a single character: `"{"`.

`row(markup, lenient)` is contracted to be total when `lenient` is true — that
is the entire reason the agent pipeline calls it that way, per _R2.3_ and _R2.4_:
a model's bad line must cost that line, never the page. But three malformed-token
paths (unterminated `{`, unknown token, bad `{~n}`/`{xHH}`) threw regardless of
the flag. A sub-editor agent emitting one stray brace would have thrown inside
the Worker and taken the whole page off air.

Fixed in `src/mode7/markup.ts`: malformed markup now routes through a single
`malformed(message, fallback)` helper — it throws in strict mode, and in lenient
mode degrades (an unterminated `{` becomes the literal character, an unknown
token is dropped rather than spelled across six columns).

Eleven example-based tests covered this compiler and none of them found it,
because nobody writes `"{"` as a test case on purpose.
