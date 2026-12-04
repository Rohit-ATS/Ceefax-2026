/**
 * The preset expression language: lexer, parser, compiler.
 * ----------------------------------------------------------------------------
 * A MilkDrop preset is not a configuration file. It is a small PROGRAM. Each
 * preset carries blocks of equations that run every frame, and in the advanced
 * presets, once per vertex of the warp mesh:
 *
 *     per_frame_1 = zoom = 1 + 0.02*sin(time*0.7);
 *     per_frame_2 = rot = rot + 0.003*(q1 - 0.5);
 *     per_vertex_1 = dx = dx + 0.01*sin(y*6.28 + time);
 *
 * The dialect is ns-eel, the expression evaluator Nullsoft used across its
 * products, and reproducing its SEMANTICS rather than merely its syntax is what
 * separates a preset that looks right from one that looks like someone else's
 * preset. The two that matter most:
 *
 *   1. **Division by zero yields zero**, it does not yield infinity and it does
 *      not raise. The same is true of modulo. Hundreds of presets rely on this
 *      accidentally -- they divide by a variable that is zero on the first
 *      frame, and in MilkDrop that frame simply renders flat.
 *   2. **Everything is a double, and assignment is an expression.** `a = b = 3`
 *      is legal and both become 3.
 *
 * ## Why this file is the most defensive code in the project
 *
 * Three independent sources of untrusted text land here: preset files a user
 * drops in, the preset corpus, and equations written by a language model. A
 * preset that fails must cost that preset and nothing else -- never the frame,
 * never the player.
 *
 * So the compiler is total in two distinct senses, and both are property-tested
 * in `tests/properties.test.ts`:
 *
 *   - `compile()` either returns a program or throws `ExprError`. It never
 *     throws anything else, never hangs, and never returns a program that
 *     throws at run time.
 *   - A compiled program, run against ANY register values including NaN and
 *     infinities, returns a FINITE double. Non-finite intermediates collapse to
 *     zero at every operation, exactly as ns-eel does.
 *
 * That second property is not pedantry. A single NaN reaching a GPU uniform
 * takes out the entire frame, and the symptom is a black screen with no error
 * anywhere -- the worst debugging experience this project could offer.
 */

export class ExprError extends Error {}

/* -------------------------------------------------------------------------- */
/* Registers                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Variables are resolved to indices into a flat Float64Array at compile time,
 * so the hot loop never touches a string or a hash map. A per-vertex block on a
 * 48x36 mesh runs 1,728 times per frame; a map lookup per variable reference
 * would dominate the frame budget.
 */
export class Registers {
  private readonly index = new Map<string, number>();
  readonly values: Float64Array;

  constructor(private readonly capacity = 512) {
    this.values = new Float64Array(capacity);
  }

  /** Index for a name, allocating on first use. */
  slot(name: string): number {
    const key = name.toLowerCase();
    const found = this.index.get(key);
    if (found !== undefined) return found;
    if (this.index.size >= this.capacity) {
      throw new ExprError(`too many variables (limit ${this.capacity})`);
    }
    const next = this.index.size;
    this.index.set(key, next);
    return next;
  }

  get(name: string): number {
    const i = this.index.get(name.toLowerCase());
    return i === undefined ? 0 : this.values[i]!;
  }

  set(name: string, value: number): void {
    this.values[this.slot(name)] = finite(value);
  }

  has(name: string): boolean {
    return this.index.has(name.toLowerCase());
  }

  names(): string[] {
    return [...this.index.keys()];
  }

  /** Zero every register. Between presets, nothing may carry over. */
  reset(): void {
    this.values.fill(0);
  }
}

/** Collapse anything that is not a finite double to zero. */
export function finite(v: number): number {
  return Number.isFinite(v) ? v : 0;
}

/* -------------------------------------------------------------------------- */
/* Lexer                                                                      */
/* -------------------------------------------------------------------------- */

type TokKind = 'num' | 'name' | 'op' | 'end';
interface Tok { kind: TokKind; text: string; value: number; pos: number }

const OPERATORS = [
  '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '%=',
  '+', '-', '*', '/', '%', '^', '=', '<', '>', '(', ')', ',', ';', '!', '&', '|',
];

function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i]!;

    // Whitespace.
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { i++; continue; }

    // Comments: ns-eel uses //, and preset files also carry /* */.
    if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      // An unterminated comment swallows the rest, rather than throwing: a
      // truncated preset should degrade, not explode.
      i = end < 0 ? src.length : end + 2;
      continue;
    }

    // Numbers, including `.5` and `1.` and hex, which some presets use.
    if (isDigit(ch) || (ch === '.' && isDigit(src[i + 1] ?? ''))) {
      const start = i;
      if (ch === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
        i += 2;
        while (i < src.length && /[0-9a-fA-F]/.test(src[i]!)) i++;
        const text = src.slice(start, i);
        toks.push({ kind: 'num', text, value: finite(Number.parseInt(text, 16)), pos: start });
        continue;
      }
      while (i < src.length && isDigit(src[i]!)) i++;
      if (src[i] === '.') { i++; while (i < src.length && isDigit(src[i]!)) i++; }
      if (src[i] === 'e' || src[i] === 'E') {
        const save = i;
        i++;
        if (src[i] === '+' || src[i] === '-') i++;
        if (isDigit(src[i] ?? '')) { while (i < src.length && isDigit(src[i]!)) i++; }
        else i = save;
      }
      const text = src.slice(start, i);
      toks.push({ kind: 'num', text, value: finite(Number.parseFloat(text)), pos: start });
      continue;
    }

    // Identifiers. Preset variables are alphanumeric with underscores.
    if (isNameStart(ch)) {
      const start = i;
      while (i < src.length && isNameChar(src[i]!)) i++;
      toks.push({ kind: 'name', text: src.slice(start, i).toLowerCase(), value: 0, pos: start });
      continue;
    }

    const op = OPERATORS.find((o) => src.startsWith(o, i));
    if (op) {
      toks.push({ kind: 'op', text: op, value: 0, pos: i });
      i += op.length;
      continue;
    }

    throw new ExprError(`unexpected character ${JSON.stringify(ch)} at ${i}`);
  }

  toks.push({ kind: 'end', text: '', value: 0, pos: src.length });
  return toks;
}

const isDigit = (c: string): boolean => c >= '0' && c <= '9';
const isNameStart = (c: string): boolean => /[A-Za-z_]/.test(c);
const isNameChar = (c: string): boolean => /[A-Za-z0-9_.]/.test(c);

/* -------------------------------------------------------------------------- */
/* Built-in functions                                                         */
/* -------------------------------------------------------------------------- */

type Fn = (args: number[], rand: () => number) => number;

/**
 * The ns-eel / MilkDrop function set. Arities are [min, max].
 *
 * `rand` is injected rather than reaching for Math.random, so a preset can be
 * replayed frame-for-frame in a test. Non-determinism in a renderer is a
 * debugging tax you pay forever.
 */
interface FnDef { arity: [number, number]; fn: Fn }

/*
 * These two tables are looked up with identifiers taken straight out of
 * untrusted preset text, so they are Maps and not object literals.
 *
 * As plain objects, `FUNCTIONS['__proto__']` returns Object.prototype rather
 * than undefined, and so do `constructor`, `toString` and `valueOf`. A preset
 * containing the single word `__proto__` then compiled to a program returning
 * an OBJECT where every caller expects a double -- straight through `finite()`,
 * which tests `Number.isFinite` and therefore says nothing about it -- and on
 * to a GPU uniform. `__proto__(1)` was worse: the lookup succeeded, `.arity`
 * was undefined, and destructuring it threw a TypeError rather than the
 * ExprError the compiler promises for every malformed input.
 *
 * A Map has no prototype chain to inherit through, so the whole class of bug
 * is gone rather than guarded at each call site. Found by the property test
 * in tests/properties.test.ts, which generates arbitrary ASCII; it reached
 * `__proto__` on about one run in three.
 */
const FUNCTION_TABLE: Record<string, FnDef> = {
  sin: { arity: [1, 1], fn: (a) => Math.sin(a[0]!) },
  cos: { arity: [1, 1], fn: (a) => Math.cos(a[0]!) },
  tan: { arity: [1, 1], fn: (a) => Math.tan(a[0]!) },
  asin: { arity: [1, 1], fn: (a) => Math.asin(a[0]!) },
  acos: { arity: [1, 1], fn: (a) => Math.acos(a[0]!) },
  atan: { arity: [1, 1], fn: (a) => Math.atan(a[0]!) },
  atan2: { arity: [2, 2], fn: (a) => Math.atan2(a[0]!, a[1]!) },
  sqrt: { arity: [1, 1], fn: (a) => Math.sqrt(Math.abs(a[0]!)) },
  invsqrt: { arity: [1, 1], fn: (a) => 1 / Math.sqrt(Math.abs(a[0]!)) },
  sqr: { arity: [1, 1], fn: (a) => a[0]! * a[0]! },
  pow: { arity: [2, 2], fn: (a) => Math.pow(a[0]!, a[1]!) },
  exp: { arity: [1, 1], fn: (a) => Math.exp(a[0]!) },
  log: { arity: [1, 1], fn: (a) => Math.log(Math.abs(a[0]!)) },
  log10: { arity: [1, 1], fn: (a) => Math.log10(Math.abs(a[0]!)) },
  abs: { arity: [1, 1], fn: (a) => Math.abs(a[0]!) },
  sign: { arity: [1, 1], fn: (a) => Math.sign(a[0]!) },
  min: { arity: [2, 2], fn: (a) => Math.min(a[0]!, a[1]!) },
  max: { arity: [2, 2], fn: (a) => Math.max(a[0]!, a[1]!) },
  int: { arity: [1, 1], fn: (a) => Math.trunc(a[0]!) },
  floor: { arity: [1, 1], fn: (a) => Math.floor(a[0]!) },
  ceil: { arity: [1, 1], fn: (a) => Math.ceil(a[0]!) },
  // ns-eel's rand(n) returns a value in [0, n).
  rand: { arity: [1, 1], fn: (a, rand) => rand() * a[0]!,  },
  // Comparison helpers. Presets use these constantly instead of operators.
  above: { arity: [2, 2], fn: (a) => (a[0]! > a[1]! ? 1 : 0) },
  below: { arity: [2, 2], fn: (a) => (a[0]! < a[1]! ? 1 : 0) },
  equal: { arity: [2, 2], fn: (a) => (a[0]! === a[1]! ? 1 : 0) },
  bnot: { arity: [1, 1], fn: (a) => (a[0]! === 0 ? 1 : 0) },
  band: { arity: [2, 2], fn: (a) => (a[0]! !== 0 && a[1]! !== 0 ? 1 : 0) },
  bor: { arity: [2, 2], fn: (a) => (a[0]! !== 0 || a[1]! !== 0 ? 1 : 0) },
  sigmoid: {
    arity: [2, 2],
    fn: (a) => {
      const t = 1 + Math.exp(-a[0]! * a[1]!);
      return t === 0 ? 0 : 1 / t;
    },
  },
  // if(cond, a, b) is lazily evaluated below, but declared here for arity.
  if: { arity: [3, 3], fn: (a) => (a[0]! !== 0 ? a[1]! : a[2]!) },
};

const FUNCTIONS = new Map<string, FnDef>(Object.entries(FUNCTION_TABLE));

export const FUNCTION_NAMES: readonly string[] = [...FUNCTIONS.keys()];

/** Constants a preset may reference without assigning them. */
const CONSTANTS = new Map<string, number>([
  ['pi', Math.PI],
  ['e', Math.E],
]);

/* -------------------------------------------------------------------------- */
/* Parser and compiler                                                        */
/* -------------------------------------------------------------------------- */

/** A compiled expression: reads and writes the register file, returns a double. */
type Node = (regs: Float64Array, rand: () => number) => number;

export interface Program {
  /** Run every statement; returns the value of the last one. */
  run(regs: Float64Array, rand?: () => number): number;
  /** Names referenced, for diagnostics and for the preset validator. */
  readonly referenced: readonly string[];
  /** Names assigned to. */
  readonly assigned: readonly string[];
}

const DEFAULT_RAND = (): number => 0.5;

/** Guard against a pathological preset producing a gigantic parse. */
const MAX_NODES = 20000;
const MAX_DEPTH = 200;

/**
 * Compile a block of semicolon-separated statements.
 *
 * Throws `ExprError` and nothing else. The returned program cannot throw.
 */
export function compile(source: string, registers: Registers): Program {
  const toks = lex(source);
  let at = 0;
  let nodes = 0;
  let depth = 0;

  const referenced = new Set<string>();
  const assigned = new Set<string>();

  const peek = (): Tok => toks[at]!;
  const isOp = (text: string): boolean => {
    const t = peek();
    return t.kind === 'op' && t.text === text;
  };
  const eat = (text: string): boolean => {
    if (!isOp(text)) return false;
    at++;
    return true;
  };
  const expect = (text: string): void => {
    if (!eat(text)) {
      const t = peek();
      throw new ExprError(`expected ${JSON.stringify(text)} at ${t.pos}, found ${JSON.stringify(t.text || '<end>')}`);
    }
  };
  const budget = (): void => {
    if (++nodes > MAX_NODES) throw new ExprError('expression too large');
  };

  /* Precedence climbing. Lowest binds loosest. */

  const parseExpression = (): Node => {
    if (++depth > MAX_DEPTH) throw new ExprError('expression nested too deeply');
    try {
      return parseAssign();
    } finally {
      depth--;
    }
  };

  const parseAssign = (): Node => {
    // An assignment target must be a bare name, so look ahead rather than
    // parsing and then rewriting.
    const t = peek();
    const next = toks[at + 1];
    if (t.kind === 'name' && next?.kind === 'op') {
      const compound = ['+=', '-=', '*=', '/=', '%='].includes(next.text);
      if (next.text === '=' || compound) {
        // `==` is comparison and was lexed as a single token, so this is safe.
        at += 2;
        const slot = registers.slot(t.text);
        assigned.add(t.text);
        const value = parseAssign();
        budget();
        if (!compound) {
          return (regs, rand) => {
            const v = finite(value(regs, rand));
            regs[slot] = v;
            return v;
          };
        }
        referenced.add(t.text);
        const op = next.text[0]!;
        return (regs, rand) => {
          const a = regs[slot]!;
          const b = finite(value(regs, rand));
          let v: number;
          switch (op) {
            case '+': v = a + b; break;
            case '-': v = a - b; break;
            case '*': v = a * b; break;
            case '/': v = b === 0 ? 0 : a / b; break;
            default: v = b === 0 ? 0 : a % b; break;
          }
          v = finite(v);
          regs[slot] = v;
          return v;
        };
      }
    }
    return parseOr();
  };

  const binary = (
    parseOperand: () => Node,
    ops: readonly string[],
    apply: (op: string, a: number, b: number) => number,
  ): Node => {
    let left = parseOperand();
    for (;;) {
      const t = peek();
      if (t.kind !== 'op' || !ops.includes(t.text)) return left;
      at++;
      const right = parseOperand();
      const op = t.text;
      const l = left;
      budget();
      left = (regs, rand) => finite(apply(op, l(regs, rand), right(regs, rand)));
    }
  };

  const parseOr = (): Node =>
    binary(parseAnd, ['||', '|'], (_o, a, b) => (a !== 0 || b !== 0 ? 1 : 0));

  const parseAnd = (): Node =>
    binary(parseCompare, ['&&', '&'], (_o, a, b) => (a !== 0 && b !== 0 ? 1 : 0));

  const parseCompare = (): Node =>
    binary(parseAdditive, ['==', '!=', '<', '>', '<=', '>='], (op, a, b) => {
      switch (op) {
        case '==': return a === b ? 1 : 0;
        case '!=': return a !== b ? 1 : 0;
        case '<': return a < b ? 1 : 0;
        case '>': return a > b ? 1 : 0;
        case '<=': return a <= b ? 1 : 0;
        default: return a >= b ? 1 : 0;
      }
    });

  const parseAdditive = (): Node =>
    binary(parseMultiplicative, ['+', '-'], (op, a, b) => (op === '+' ? a + b : a - b));

  const parseMultiplicative = (): Node =>
    binary(parsePower, ['*', '/', '%'], (op, a, b) => {
      // The ns-eel rule: dividing or modding by zero gives zero. Presets depend
      // on this on their first frame, before any variable has been set.
      if (op === '*') return a * b;
      if (b === 0) return 0;
      return op === '/' ? a / b : a % b;
    });

  const parsePower = (): Node => {
    const base = parseUnary();
    if (!isOp('^')) return base;
    at++;
    // Right-associative.
    const exponent = parsePower();
    budget();
    return (regs, rand) => finite(Math.pow(base(regs, rand), exponent(regs, rand)));
  };

  const parseUnary = (): Node => {
    if (eat('-')) {
      const operand = parseUnary();
      budget();
      return (regs, rand) => finite(-operand(regs, rand));
    }
    if (eat('+')) return parseUnary();
    if (eat('!')) {
      const operand = parseUnary();
      budget();
      return (regs, rand) => (operand(regs, rand) === 0 ? 1 : 0);
    }
    return parsePrimary();
  };

  const parsePrimary = (): Node => {
    const t = peek();

    if (t.kind === 'num') {
      at++;
      const v = t.value;
      return () => v;
    }

    if (t.kind === 'op' && t.text === '(') {
      at++;
      const inner = parseExpression();
      expect(')');
      return inner;
    }

    if (t.kind === 'name') {
      at++;
      const name = t.text;

      // Function call.
      if (isOp('(')) {
        at++;
        const args: Node[] = [];
        if (!isOp(')')) {
          do { args.push(parseExpression()); } while (eat(','));
        }
        expect(')');

        const def = FUNCTIONS.get(name);
        if (!def) throw new ExprError(`unknown function ${name}()`);
        const [lo, hi] = def.arity;
        if (args.length < lo || args.length > hi) {
          throw new ExprError(
            `${name}() takes ${lo === hi ? lo : `${lo}..${hi}`} arguments, got ${args.length}`,
          );
        }
        budget();

        // `if` must not evaluate the branch it does not take: presets use it to
        // guard division, and eager evaluation would defeat that.
        if (name === 'if') {
          const [c, a, b] = args as [Node, Node, Node];
          return (regs, rand) => (c(regs, rand) !== 0 ? a(regs, rand) : b(regs, rand));
        }

        const fn = def.fn;
        const buf = new Array<number>(args.length).fill(0);
        return (regs, rand) => {
          for (let i = 0; i < args.length; i++) buf[i] = args[i]!(regs, rand);
          return finite(fn(buf, rand));
        };
      }

      const constant = CONSTANTS.get(name);
      if (constant !== undefined) return () => constant;

      referenced.add(name);
      const slot = registers.slot(name);
      // The read is guarded, not just the arithmetic. The register file is a
      // public Float64Array that the render loop writes directly for speed, so
      // a single bad audio frame could otherwise seed a NaN that this preset
      // faithfully propagates all the way to a GPU uniform -- which blacks out
      // the frame with no error anywhere. One finite check per read is the
      // cheapest place to make the totality guarantee unconditional.
      return (regs) => {
        const v = regs[slot]!;
        return Number.isFinite(v) ? v : 0;
      };
    }

    throw new ExprError(`unexpected ${JSON.stringify(t.text || '<end>')} at ${t.pos}`);
  };

  /* Statements. */

  const statements: Node[] = [];
  while (peek().kind !== 'end') {
    if (eat(';')) continue;
    statements.push(parseExpression());
    if (!eat(';') && peek().kind !== 'end') {
      const t = peek();
      throw new ExprError(`expected ';' at ${t.pos}, found ${JSON.stringify(t.text)}`);
    }
  }

  const list = statements;
  return {
    run(regs: Float64Array, rand: () => number = DEFAULT_RAND): number {
      let last = 0;
      for (let i = 0; i < list.length; i++) last = list[i]!(regs, rand);
      return last;
    },
    referenced: [...referenced],
    assigned: [...assigned],
  };
}

/**
 * Compile without throwing. Returns null and the reason instead.
 *
 * This is the entry point every untrusted source uses -- dropped preset files
 * and model-written equations alike -- because at the call site the only
 * sensible response to a bad preset is to skip it.
 */
export function tryCompile(
  source: string,
  registers: Registers,
): { program: Program; error: null } | { program: null; error: string } {
  try {
    return { program: compile(source, registers), error: null };
  } catch (e) {
    return { program: null, error: e instanceof Error ? e.message : String(e) };
  }
}
