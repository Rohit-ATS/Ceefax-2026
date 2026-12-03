# MilkDrop engine — tasks

- [x] 1. Lexer
  - [x] 1.1 numbers, identifiers, operators, comments, `;`
  - _R1.1_

- [x] 2. Parser — precedence climbing
  - [x] 2.1 assignment, `||`, `&&`, comparison, additive, multiplicative, power
  - [x] 2.2 unary minus and `!` binding tighter than `^` (document R1.9)
  - [x] 2.3 function calls with arity checking
  - [x] 2.4 `ExprError` with position for every failure path
  - _R1.1, R1.4, R1.9_

- [x] 3. Registers
  - [x] 3.1 name → index, one `Float64Array`
  - [x] 3.2 unknown identifier allocates a slot reading zero
  - _R1.5, non-functional_

- [x] 4. Compiler
  - [x] 4.1 closures capturing indices; no map access in the hot path
  - [x] 4.2 divide and mod by zero → zero
  - [x] 4.3 `finite()` clamp at every arithmetic node
  - [x] 4.4 **guarded variable reads**, because the register file is shared
  - [x] 4.5 assignment as an expression
  - [x] 4.6 the 24-function library
  - [x] 4.7 `tryCompile` → `{ program, error }`
  - _R1, R2_

- [x] 5. Property tests for totality
  - [x] 5.1 only `ExprError` escapes (500 runs)
  - [x] 5.2 `tryCompile` never throws (500 runs)
  - [x] 5.3 finite output over a poisoned register file (500 runs)
  - [x] 5.4 assigned registers stay finite after a run
  - [x] 5.5 `a / b` finite for arbitrary doubles
  - [x] 5.6 determinism: two runs agree exactly
  - _R2.6_

- [x] 6. `.milk` parser
  - [x] 6.1 lenient `key=value`; never throws
  - [x] 6.2 **numeric** block sort
  - [x] 6.3 `Number()` not `parseFloat` — comment the reason
  - [x] 6.4 report `hasShaders` without executing
  - [x] 6.5 `writePreset` round trip
  - _R3_

- [x] 7. WebGL2 renderer
  - [x] 7.1 48×36 mesh, ping-pong framebuffers
  - [x] 7.2 warp, zoom, rotate, stretch, translate — in that order
  - [x] 7.3 decay feedback
  - [x] 7.4 512-sample waveform overlay
  - [x] 7.5 `lastError` instead of throwing; keep the last good frame
  - [x] 7.6 silence vector so the field decays instead of freezing
  - _R5_

- [x] 8. Audio band analysis
  - [x] 8.1 biquad split into bass/mid/treb
  - [x] 8.2 12-second running average, floored divisor, clamp to [0,8]
  - [x] 8.3 document the ~1.0 convention at the top of the file
  - _R4_

- [x] 9. Corpus — eight original presets
  - [x] 9.1 cover zoom, rotation, warp, wave, high and low decay, near-static
  - [x] 9.2 rewrite every reactive line for the ~1.0 convention
        (`0.05*max(0, bass - 1)`, not `0.05*bass`)
  - [x] 9.3 CI asserts 0 warnings and 0 compile errors for all eight
  - _R6_

- [x] 10. Drop-to-load a `.milk` file in the browser
  - _R3_
