import type { GlobalVariable } from '../types/cad';

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const BUILTIN_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  PI: Math.PI,
  e: Math.E,
};

const BUILTIN_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  min: (...args) => {
    if (args.length === 0) throw new Error('min() expects at least 1 argument');
    return Math.min(...args);
  },
  max: (...args) => {
    if (args.length === 0) throw new Error('max() expects at least 1 argument');
    return Math.max(...args);
  },
  abs: (x) => Math.abs(x),
  sqrt: (x) => {
    if (x < 0) throw new Error('sqrt() domain error');
    return Math.sqrt(x);
  },
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
};

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      let dotCount = 0;
      while (i < input.length && /[0-9.]/.test(input[i])) {
        if (input[i] === '.') dotCount++;
        i++;
      }
      if (dotCount > 1) {
        throw new Error(`Invalid number near "${input.slice(start, i)}"`);
      }
      // Support scientific notation like 1e-3
      if (i < input.length && (input[i] === 'e' || input[i] === 'E')) {
        const expStart = i;
        i++;
        if (i < input.length && (input[i] === '+' || input[i] === '-')) {
          i++;
        }
        const digitsStart = i;
        while (i < input.length && /[0-9]/.test(input[i])) i++;
        if (i === digitsStart) {
          i = expStart;
        }
      }
      const num = Number(input.slice(start, i));
      if (!Number.isFinite(num)) {
        throw new Error(`Invalid number "${input.slice(start, i)}"`);
      }
      tokens.push({ type: 'number', value: num });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        i++;
      }
      tokens.push({ type: 'ident', name: input.slice(start, i) });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}"`);
  }

  return tokens;
}

class Parser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly scope: Record<string, number>,
    private readonly onIdent?: (name: string) => number,
  ) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  parse(): number {
    if (this.tokens.length === 0) {
      throw new Error('Empty expression');
    }
    const val = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      throw new Error('Unexpected trailing tokens');
    }
    if (!Number.isFinite(val)) {
      throw new Error('Result is not a finite number');
    }
    return val;
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        this.consume();
        const right = this.parseMulDiv();
        left = tok.op === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): number {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        this.consume();
        const right = this.parseUnary();
        if (tok.op === '/') {
          if (right === 0) throw new Error('Division by zero');
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const tok = this.peek();
    if (tok?.type === 'op' && (tok.op === '+' || tok.op === '-')) {
      this.consume();
      const val = this.parseUnary();
      return tok.op === '-' ? -val : val;
    }
    return this.parsePower();
  }

  private parsePower(): number {
    const base = this.parsePrimary();
    const tok = this.peek();
    if (tok?.type === 'op' && tok.op === '^') {
      this.consume();
      // Right-associative power
      const exp = this.parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  private parsePrimary(): number {
    const tok = this.peek();
    if (!tok) {
      throw new Error('Unexpected end of expression');
    }

    if (tok.type === 'number') {
      this.consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      this.consume();
      const inner = this.parseAddSub();
      const close = this.peek();
      if (close?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      this.consume();
      return inner;
    }

    if (tok.type === 'ident') {
      this.consume();
      const next = this.peek();
      if (next?.type === 'lparen') {
        const fn = BUILTIN_FUNCTIONS[tok.name];
        if (!fn) {
          throw new Error(`Unknown function "${tok.name}()"`);
        }
        this.consume(); // '('
        const args: number[] = [];
        if (this.peek()?.type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek()?.type === 'comma') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        const close = this.peek();
        if (close?.type !== 'rparen') {
          throw new Error(`Missing ')' in call to ${tok.name}()`);
        }
        this.consume();
        return fn(...args);
      }

      if (Object.prototype.hasOwnProperty.call(this.scope, tok.name)) {
        return this.scope[tok.name];
      }
      if (this.onIdent) {
        return this.onIdent(tok.name);
      }
      if (Object.prototype.hasOwnProperty.call(BUILTIN_CONSTANTS, tok.name)) {
        return BUILTIN_CONSTANTS[tok.name];
      }
      throw new Error(`Unknown variable "${tok.name}"`);
    }

    throw new Error('Expected number, variable, or "("');
  }
}

export function evaluateExpression(
  expr: string,
  scope: Record<string, number>,
): { value: number } | { error: string } {
  try {
    const tokens = tokenize(expr.trim());
    const parser = new Parser(tokens, scope);
    return { value: parser.parse() };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

export function evaluateGlobalVariables(vars: GlobalVariable[]): {
  resolvedVars: GlobalVariable[];
  scope: Record<string, number>;
} {
  const byName = new Map<string, GlobalVariable>();
  const duplicateNames = new Set<string>();

  for (const v of vars) {
    const trimmed = v.name.trim();
    if (trimmed) {
      if (byName.has(trimmed)) {
        duplicateNames.add(trimmed);
      } else {
        byName.set(trimmed, v);
      }
    }
  }

  const scope: Record<string, number> = { ...BUILTIN_CONSTANTS };
  const resolvedValues = new Map<string, number>();
  const errors = new Map<string, string>();
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const resolveVar = (v: GlobalVariable): number => {
    const trimmedName = v.name.trim();
    if (!trimmedName) {
      errors.set(v.id, 'Variable name cannot be empty');
      return v.value;
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(trimmedName)) {
      errors.set(v.id, 'Name must match [a-zA-Z_][a-zA-Z0-9_]*');
      return v.value;
    }
    if (duplicateNames.has(trimmedName)) {
      errors.set(v.id, `Duplicate variable name "${trimmedName}"`);
      return v.value;
    }

    if (visited.has(v.id)) {
      if (errors.has(v.id)) {
        throw new Error(errors.get(v.id));
      }
      return resolvedValues.get(v.id) ?? v.value;
    }

    if (visiting.has(v.id)) {
      const msg = 'Circular reference';
      errors.set(v.id, msg);
      throw new Error(msg);
    }

    visiting.add(v.id);
    try {
      const tokens = tokenize(v.expression.trim());
      const parser = new Parser(tokens, scope, (ident) => {
        const dep = byName.get(ident);
        if (dep) {
          return resolveVar(dep);
        }
        if (Object.prototype.hasOwnProperty.call(BUILTIN_CONSTANTS, ident)) {
          return BUILTIN_CONSTANTS[ident];
        }
        throw new Error(`Unknown variable "${ident}"`);
      });
      const val = parser.parse();
      resolvedValues.set(v.id, val);
      scope[trimmedName] = val;
      return val;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.set(v.id, msg);
      throw err;
    } finally {
      visiting.delete(v.id);
      visited.add(v.id);
    }
  };

  for (const v of vars) {
    if (!visited.has(v.id)) {
      try {
        resolveVar(v);
      } catch {
        // Error recorded in errors map
      }
    }
  }

  const resolvedVars: GlobalVariable[] = vars.map((v) => {
    const err = errors.get(v.id);
    if (err) {
      return { ...v, error: err };
    }
    const nextVal = resolvedValues.get(v.id) ?? v.value;
    return {
      ...v,
      value: nextVal,
      error: undefined,
    };
  });

  return { resolvedVars, scope };
}
