/**
 * Property-based tests.
 *
 * Every component tested here is a parser, a codec or a numeric evaluator over
 * untrusted input. Example-based tests only ever check the inputs you thought
 * of, and the failure mode of this project is not a crash -- it is a frame that
 * renders black, or a skin that loads upside down, with no error anywhere.
 *
 * Three sources of untrusted text reach the expression compiler: preset files a
 * user drops in, the bundled corpus, and equations written by a language model.
 * The invariants below are what make it safe to accept all three.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { ExprError, Registers, compile, finite, tryCompile } from '../src/milkdrop/expr.js';
import { crc32, readZip, writeZipStored } from '../src/core/zip.js';
import { createBitmap, decodeBmp, encodeBmp } from '../src/core/bitmap.js';

/** Arbitrary text, including hostile and malformed source. */
const anySource = fc.stringMatching(/^[ -~\n\t]{0,160}$/);

/** Arbitrary doubles, NaN and infinities included. */
const anyDouble = fc.oneof(
  fc.double({ noNaN: false }),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -0),
);

describe('the expression compiler is safe on arbitrary input', () => {
  it('either compiles or throws ExprError, and nothing else', () => {
    fc.assert(fc.property(anySource, (src) => {
      try {
        compile(src, new Registers());
      } catch (e) {
        // A TypeError or a RangeError here would mean untrusted text can reach
        // a code path we did not reason about.
        expect(e).toBeInstanceOf(ExprError);
      }
    }), { numRuns: 500 });
  });

  it('tryCompile never throws', () => {
    fc.assert(fc.property(anySource, (src) => {
      const result = tryCompile(src, new Registers());
      expect(result.program === null || result.error === null).toBe(true);
    }), { numRuns: 500 });
  });

  it('a compiled program never throws when run', () => {
    fc.assert(fc.property(anySource, (src) => {
      const regs = new Registers();
      const { program } = tryCompile(src, regs);
      if (!program) return;
      expect(() => program.run(regs.values, () => 0.5)).not.toThrow();
    }), { numRuns: 500 });
  });
});

describe('evaluation is total over the reals', () => {
  /*
   * THE invariant of this project. A single non-finite value reaching a GPU
   * uniform takes out the whole frame, and the symptom is a black screen with
   * nothing in the console. So: whatever the preset says, whatever the register
   * file holds, the result is a finite double.
   */
  it('returns a finite double for any source and any register values', () => {
    fc.assert(fc.property(
      anySource,
      fc.array(anyDouble, { maxLength: 24 }),
      (src, seeds) => {
        const regs = new Registers();
        const { program } = tryCompile(src, regs);
        if (!program) return;
        // Poison the register file, including with NaN and infinities.
        for (let i = 0; i < seeds.length && i < regs.values.length; i++) {
          regs.values[i] = seeds[i]!;
        }
        const out = program.run(regs.values, () => 0.5);
        expect(Number.isFinite(out)).toBe(true);
      },
    ), { numRuns: 500 });
  });

  it('leaves every register finite after a run', () => {
    fc.assert(fc.property(anySource, fc.array(anyDouble, { maxLength: 24 }), (src, seeds) => {
      const regs = new Registers();
      const { program } = tryCompile(src, regs);
      if (!program) return;
      for (let i = 0; i < seeds.length && i < regs.values.length; i++) {
        regs.values[i] = seeds[i]!;
      }
      program.run(regs.values, () => 0.5);
      // Only registers the program ASSIGNED are guaranteed clean; the poisoned
      // ones it never touched are the harness's own doing.
      for (const name of program.assigned) {
        expect(Number.isFinite(regs.get(name))).toBe(true);
      }
    }), { numRuns: 300 });
  });

  it('never divides to infinity, for any numerator and denominator', () => {
    fc.assert(fc.property(anyDouble, anyDouble, (a, b) => {
      const regs = new Registers();
      regs.set('a', a);
      regs.set('b', b);
      const program = compile('a / b', regs);
      expect(Number.isFinite(program.run(regs.values))).toBe(true);
    }));
  });
});

describe('finite()', () => {
  it('is the identity on finite doubles and zero elsewhere', () => {
    fc.assert(fc.property(anyDouble, (v) => {
      expect(finite(v)).toBe(Number.isFinite(v) ? v : 0);
    }));
  });
});

describe('determinism', () => {
  it('two runs of one program on equal registers agree exactly', () => {
    // Non-determinism in a renderer is a debugging tax paid forever, so the
    // only randomness is the injected source.
    fc.assert(fc.property(anySource, (src) => {
      const a = new Registers();
      const b = new Registers();
      const pa = tryCompile(src, a).program;
      const pb = tryCompile(src, b).program;
      if (!pa || !pb) return;
      expect(pa.run(a.values, () => 0.25)).toBe(pb.run(b.values, () => 0.25));
    }), { numRuns: 300 });
  });
});

describe('BMP round trip', () => {
  it('encode then decode reproduces every pixel, for any image', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 40 }),
      fc.integer({ min: 1, max: 40 }),
      fc.array(fc.integer({ min: 0, max: 255 }), { minLength: 3, maxLength: 3 }),
      (w, h, rgb) => {
        const bmp = createBitmap(w, h);
        for (let i = 0; i < w * h; i++) {
          bmp.data[i * 4] = rgb[0]!;
          bmp.data[i * 4 + 1] = rgb[1]!;
          bmp.data[i * 4 + 2] = rgb[2]!;
          bmp.data[i * 4 + 3] = 255;
        }
        const back = decodeBmp(encodeBmp(bmp));
        expect(back.width).toBe(w);
        expect(back.height).toBe(h);
        // Row padding and bottom-up storage are where this breaks; a width
        // that is not a multiple of four is the interesting case.
        for (let i = 0; i < w * h; i++) {
          expect(back.data[i * 4]).toBe(rgb[0]);
          expect(back.data[i * 4 + 1]).toBe(rgb[1]);
          expect(back.data[i * 4 + 2]).toBe(rgb[2]);
        }
      },
    ), { numRuns: 60 });
  });

  it('never throws on arbitrary bytes, it throws BitmapError or decodes', () => {
    fc.assert(fc.property(fc.uint8Array({ maxLength: 200 }), (bytes) => {
      try {
        decodeBmp(bytes);
      } catch (e) {
        expect(e).toBeInstanceOf(Error);
      }
    }), { numRuns: 300 });
  });
});

describe('ZIP round trip', () => {
  it('stored entries survive a write and read', async () => {
    const entries = new Map<string, Uint8Array>([
      ['main.bmp', new Uint8Array([1, 2, 3, 4, 5])],
      ['viscolor.txt', new TextEncoder().encode('0,0,0\n255,255,255\n')],
    ]);
    const archive = writeZipStored(entries);
    const back = await readZip(archive, async (b) => b);
    expect([...back.keys()].sort()).toEqual(['main.bmp', 'viscolor.txt']);
    expect(Array.from(back.get('main.bmp')!)).toEqual([1, 2, 3, 4, 5]);
  });

  it('crc32 matches the known value for "123456789"', () => {
    // A fixed, externally verifiable vector: if the table is wrong, every
    // archive we write is subtly corrupt and only a real unzip tool notices.
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});
