/**
 * The preset expression compiler.
 *
 * These tests target ns-eel SEMANTICS, not just parsing. The named risk in
 * .kiro/specs/milkdrop-engine/design.md is that a plausible-looking evaluator
 * silently disagrees with MilkDrop on edge cases, so presets from the real
 * corpus render subtly wrong and the cause is impossible to see.
 */

import { describe, expect, it } from 'vitest';
import { ExprError, Registers, compile, tryCompile } from '../src/milkdrop/expr.js';

const run = (src: string, seed: Record<string, number> = {}): number => {
  const regs = new Registers();
  for (const [k, v] of Object.entries(seed)) regs.set(k, v);
  return compile(src, regs).run(regs.values);
};

describe('arithmetic', () => {
  it('respects precedence', () => {
    expect(run('1 + 2 * 3')).toBe(7);
    expect(run('(1 + 2) * 3')).toBe(9);
    expect(run('2 ^ 3 ^ 2')).toBe(512);   // right-associative
  });

  it('binds unary minus tighter than the power operator', () => {
    /*
     * A DOCUMENTED CHOICE, not a discovery. Dialects disagree: Python reads
     * -2^2 as -(2^2) = -4, the C family binds unary minus tighter, giving
     * (-2)^2 = 4. We could not verify ns-eel's resolution against a primary
     * source, so we took the C reading -- the language is C-flavoured
     * throughout -- and pinned it with this test so it cannot drift silently.
     *
     * Exposure is low: presets in the corpus parenthesise, because their
     * authors could not remember the rule either.
     */
    expect(run('-2 ^ 2')).toBe(4);
    expect(run('-(2 ^ 2)')).toBe(-4);
  });

  it('parses the number forms presets actually use', () => {
    expect(run('.5')).toBe(0.5);
    expect(run('1.')).toBe(1);
    expect(run('1e3')).toBe(1000);
    expect(run('0xff')).toBe(255);
  });

  it('ignores both comment styles', () => {
    expect(run('1 + // nope\n 2')).toBe(3);
    expect(run('1 + /* nope */ 2')).toBe(3);
  });

  it('treats an unterminated block comment as end of input', () => {
    // A truncated preset must degrade, not throw.
    expect(run('3; /* and then the file was cut off')).toBe(3);
  });
});

describe('ns-eel division semantics', () => {
  /*
   * This is the single most important behavioural detail in the file. Real
   * presets divide by variables that are zero on the first frame and rely on
   * getting zero rather than infinity.
   */
  it('divides by zero to zero', () => {
    expect(run('1 / 0')).toBe(0);
    expect(run('5 % 0')).toBe(0);
  });

  it('divides by a zero variable to zero', () => {
    expect(run('1 / q1', { q1: 0 })).toBe(0);
  });

  it('still divides normally otherwise', () => {
    expect(run('7 / 2')).toBe(3.5);
  });
});

describe('assignment', () => {
  it('assigns and returns the value', () => {
    expect(run('zoom = 1.5')).toBe(1.5);
  });

  it('chains', () => {
    const regs = new Registers();
    compile('a = b = 3', regs).run(regs.values);
    expect(regs.get('a')).toBe(3);
    expect(regs.get('b')).toBe(3);
  });

  it('supports compound assignment', () => {
    const regs = new Registers();
    regs.set('x', 10);
    compile('x *= 3; x -= 5', regs).run(regs.values);
    expect(regs.get('x')).toBe(25);
  });

  it('reads back across statements', () => {
    expect(run('a = 2; b = a * 3; b + 1')).toBe(7);
  });

  it('is case-insensitive, as the original was', () => {
    const regs = new Registers();
    compile('Zoom = 2', regs).run(regs.values);
    expect(regs.get('zoom')).toBe(2);
  });
});

describe('functions', () => {
  it('evaluates the ns-eel comparison helpers', () => {
    expect(run('above(3, 1)')).toBe(1);
    expect(run('below(3, 1)')).toBe(0);
    expect(run('bnot(0)')).toBe(1);
    expect(run('band(1, 0)')).toBe(0);
    expect(run('bor(1, 0)')).toBe(1);
  });

  it('takes sqrt and log of magnitude, never NaN', () => {
    expect(run('sqrt(-4)')).toBe(2);
    expect(Number.isFinite(run('log(-1)'))).toBe(true);
  });

  it('does not evaluate the untaken branch of if()', () => {
    // Presets use if() to guard division. Eager evaluation would still be
    // finite here, so assert laziness through a side effect instead.
    const regs = new Registers();
    compile('if(0, touched = 1, 0)', regs).run(regs.values);
    expect(regs.get('touched')).toBe(0);
  });

  it('rejects an unknown function', () => {
    expect(() => run('frobnicate(1)')).toThrow(ExprError);
  });

  it('rejects the wrong argument count', () => {
    expect(() => run('sin(1, 2)')).toThrow(ExprError);
  });

  it('uses the injected random source, not Math.random', () => {
    const regs = new Registers();
    const program = compile('rand(10)', regs);
    expect(program.run(regs.values, () => 0.25)).toBe(2.5);
  });
});

describe('constants', () => {
  it('knows pi and e', () => {
    expect(run('pi')).toBeCloseTo(Math.PI);
    expect(run('e')).toBeCloseTo(Math.E);
  });
});

describe('tryCompile', () => {
  it('reports the reason instead of throwing', () => {
    const result = tryCompile('1 +', new Registers());
    expect(result.program).toBeNull();
    expect(result.error).toMatch(/unexpected/);
  });

  it('returns a program for valid source', () => {
    const result = tryCompile('zoom = 1', new Registers());
    expect(result.error).toBeNull();
    expect(result.program).not.toBeNull();
  });
});

describe('resource limits', () => {
  it('refuses a pathologically deep expression rather than blowing the stack', () => {
    const deep = `${'('.repeat(5000)}1${')'.repeat(5000)}`;
    expect(() => run(deep)).toThrow(ExprError);
  });
});

describe('a real preset fragment', () => {
  it('runs a per-frame block end to end', () => {
    const regs = new Registers();
    regs.set('time', 1.5);
    regs.set('bass', 0.8);
    const program = compile(
      `zoom = 1 + 0.02*sin(time*0.7);
       rot = rot + 0.003*(bass - 0.5);
       decay = 0.98;
       q1 = bass*2;`,
      regs,
    );
    program.run(regs.values);
    expect(regs.get('zoom')).toBeCloseTo(1 + 0.02 * Math.sin(1.05));
    expect(regs.get('decay')).toBe(0.98);
    expect(regs.get('q1')).toBeCloseTo(1.6);
    expect([...program.assigned].sort()).toEqual(['decay', 'q1', 'rot', 'zoom']);
  });
});

describe('identifiers that collide with Object.prototype', () => {
  /*
   * Found by the property test, not by anyone thinking of it. The lookup
   * tables for functions and constants used to be object literals, so a
   * preset containing the word `__proto__` compiled to a program returning
   * Object.prototype -- an object, where every caller expects a double, and
   * `finite()` cannot help because Number.isFinite says nothing useful about
   * an object. Preset text is untrusted by design: files a user drops in,
   * and equations a language model wrote.
   */
  const POISON = ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty'];

  it('reads as an ordinary register, not as an inherited property', () => {
    for (const name of POISON) {
      const regs = new Registers();
      const out = compile(name, regs).run(regs.values);
      expect(Number.isFinite(out), `${name} returned a non-number`).toBe(true);
      expect(out).toBe(0);
    }
  });

  it('is assignable like any other register', () => {
    for (const name of POISON) {
      const regs = new Registers();
      const program = compile(`${name} = 3; ${name} * 2`, regs);
      expect(program.run(regs.values), `${name} did not round-trip`).toBe(6);
    }
  });

  it('called as a function throws ExprError, not a TypeError', () => {
    for (const name of POISON) {
      // The old failure was worse than a wrong value: the lookup succeeded,
      // `.arity` was undefined, and destructuring it threw a TypeError --
      // breaking the compiler's promise that every malformed input raises
      // ExprError and nothing else.
      expect(() => compile(`${name}(1)`, new Registers()), name)
        .toThrowError(ExprError);
    }
  });
});
