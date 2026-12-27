// مُقيّم تعابير رياضية آمن (بدون eval/Function) يدعم + - * / ^ ( ) والضرب الضمني
// ومجموعة شاملة من الدوال المثلثية والزائدية واللوغاريتمية، بالإضافة إلى التكامل العددي والمشتقة.

type Token =
  | { type: "num"; value: number }
  | { type: "op"; value: string }
  | { type: "id"; value: string };

const tokenize = (expression: string): Token[] => {
  const tokens: Token[] = [];
  let index = 0;

  while (index < expression.length) {
    const char = expression[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (/[0-9.]/.test(char)) {
      let numberText = "";
      while (index < expression.length && /[0-9.]/.test(expression[index])) {
        numberText += expression[index];
        index += 1;
      }
      tokens.push({ type: "num", value: Number(numberText) });
      continue;
    }

    if (/[a-zA-Z]/.test(char)) {
      let identifier = "";
      while (index < expression.length && /[a-zA-Z]/.test(expression[index])) {
        identifier += expression[index];
        index += 1;
      }
      tokens.push({ type: "id", value: identifier });
      continue;
    }

    if ("+-*/^(),".includes(char)) {
      tokens.push({ type: "op", value: char });
      index += 1;
      continue;
    }

    throw new Error(`رمز غير مدعوم: ${char}`);
  }

  return tokens;
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sec: (v) => 1 / Math.cos(v),
  csc: (v) => 1 / Math.sin(v),
  cot: (v) => 1 / Math.tan(v),
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  sign: Math.sign,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  exp: Math.exp,
  ln: Math.log,
  log: (...args) => (args.length > 1 ? Math.log(args[1]) / Math.log(args[0]) : Math.log10(args[0])),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  atan2: (...args) => Math.atan2(args[0], args[1]),
  fact: (...args) => {
    const n = Math.round(args[0]);
    if (!Number.isFinite(n) || n < 0 || n > 170) return NaN;
    let result = 1;
    for (let i = 2; i <= n; i += 1) result *= i;
    return result;
  },
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

class ExpressionParser {
  private tokens: Token[];
  private position = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.position];
  }

  private consume(): Token {
    const token = this.tokens[this.position];
    this.position += 1;
    return token;
  }

  parseFull(x: number): number {
    const value = this.parseExpression(x);
    if (this.position < this.tokens.length) {
      throw new Error("تعبير رياضي غير مكتمل أو يحتوي على رموز إضافية.");
    }
    return value;
  }

  parseExpression(x: number): number {
    let value = this.parseTerm(x);
    while (this.peek()?.type === "op" && (this.peek()?.value === "+" || this.peek()?.value === "-")) {
      const operator = this.consume() as { type: "op"; value: string };
      const right = this.parseTerm(x);
      value = operator.value === "+" ? value + right : value - right;
    }
    return value;
  }

  private parseTerm(x: number): number {
    let value = this.parseFactor(x);
    while (true) {
      const next = this.peek();
      if (next?.type === "op" && (next.value === "*" || next.value === "/")) {
        const operator = this.consume() as { type: "op"; value: string };
        const right = this.parseFactor(x);
        value = operator.value === "*" ? value * right : value / right;
        continue;
      }
      if (next && (next.type === "id" || (next.type === "op" && next.value === "("))) {
        value *= this.parseFactor(x);
        continue;
      }
      break;
    }
    return value;
  }

  private parseFactor(x: number): number {
    const base = this.parseUnary(x);
    if (this.peek()?.type === "op" && this.peek()?.value === "^") {
      this.consume();
      const exponent = this.parseFactor(x);
      return base ** exponent;
    }
    return base;
  }

  private parseUnary(x: number): number {
    if (this.peek()?.type === "op" && this.peek()?.value === "-") {
      this.consume();
      return -this.parseUnary(x);
    }
    if (this.peek()?.type === "op" && this.peek()?.value === "+") {
      this.consume();
      return this.parseUnary(x);
    }
    return this.parsePrimary(x);
  }

  private parsePrimary(x: number): number {
    const token = this.peek();
    if (!token) throw new Error("تعبير غير مكتمل.");

    if (token.type === "num") {
      this.consume();
      return token.value;
    }

    if (token.type === "op" && token.value === "(") {
      this.consume();
      const value = this.parseExpression(x);
      if (this.peek()?.type === "op" && this.peek()?.value === ")") this.consume();
      return value;
    }

    if (token.type === "id") {
      this.consume();
      const name = token.value.toLowerCase();

      if (this.peek()?.type === "op" && this.peek()?.value === "(") {
        this.consume();
        const args = [this.parseExpression(x)];
        while (this.peek()?.type === "op" && this.peek()?.value === ",") {
          this.consume();
          args.push(this.parseExpression(x));
        }
        if (this.peek()?.type === "op" && this.peek()?.value === ")") this.consume();
        const fn = FUNCTIONS[name];
        if (!fn) throw new Error(`دالة غير معروفة: ${name}`);
        return fn(...args);
      }

      if (name === "x") return x;
      if (name in CONSTANTS) return CONSTANTS[name];
      throw new Error(`رمز غير معروف: ${name}`);
    }

    throw new Error("تعبير غير صالح.");
  }
}

export const compileExpression = (expression: string): ((x: number) => number) => {
  const trimmed = expression.trim();
  if (!trimmed) throw new Error("يرجى إدخال تعبير رياضي.");

  const tokens = tokenize(trimmed);
  if (tokens.length === 0) throw new Error("يرجى إدخال تعبير رياضي.");

  // فحص البنية النحوية مسبقًا قبل إرجاع الدالة حتى لا يرمي المقيّم خطأً غير مُلتقَط أثناء الرسم أو التكامل.
  const dryRunParser = new ExpressionParser(tokens);
  dryRunParser.parseFull(1);

  return (x: number) => {
    try {
      const parser = new ExpressionParser(tokens);
      return parser.parseFull(x);
    } catch {
      return NaN;
    }
  };
};

export const evaluateExpression = (expression: string, x: number): number => {
  return compileExpression(expression)(x);
};

export const numericalDerivative = (fn: (x: number) => number, x: number): number => {
  const h = 1e-5;
  return (fn(x + h) - fn(x - h)) / (2 * h);
};

// قاعدة سيمبسون المركّبة لحساب التكامل المحدود بدقة عالية.
export const integrateSimpson = (fn: (x: number) => number, a: number, b: number, steps = 400): number => {
  if (a === b) return 0;
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = 0;

  for (let i = 0; i <= n; i += 1) {
    const x = a + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) continue;
    const weight = i === 0 || i === n ? 1 : i % 2 === 0 ? 2 : 4;
    sum += weight * y;
  }

  return (h / 3) * sum;
};

export const latexToExpression = (latex: string): string => {
  let expression = latex.replace(/\\left|\\right/g, "");

  const fracPattern = /\\frac\{([^{}]*)\}\{([^{}]*)\}/;
  while (fracPattern.test(expression)) {
    expression = expression.replace(fracPattern, "(($1)/($2))");
  }

  const nthRootPattern = /\\sqrt\[([^[\]]*)\]\{([^{}]*)\}/;
  while (nthRootPattern.test(expression)) {
    expression = expression.replace(nthRootPattern, "(($2)^(1/($1)))");
  }
  const sqrtPattern = /\\sqrt\{([^{}]*)\}/;
  while (sqrtPattern.test(expression)) {
    expression = expression.replace(sqrtPattern, "sqrt($1)");
  }

  expression = expression.replace(/\\log_\{([^{}]*)\}/g, "log($1,");
  expression = expression.replace(/\\log_(\w)/g, "log($1,");

  ["sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan", "sinh", "cosh", "tanh", "ln", "log", "exp"].forEach(
    (fn) => {
      expression = expression.replaceAll(`\\${fn}`, fn);
    },
  );

  expression = expression
    .replaceAll("\\pi", "pi")
    .replaceAll("\\cdot", "*")
    .replaceAll("\\times", "*")
    .replaceAll("\\div", "/");
  expression = expression.replace(/\^\{([^{}]*)\}/g, "^($1)");
  expression = expression.replaceAll("{", "(").replaceAll("}", ")");
  expression = expression.replace(/\\[a-zA-Z]+/g, "");

  return expression.replace(/\s+/g, "");
};

export const computeTickStep = (min: number, max: number): number => {
  const span = Math.abs(max - min);
  if (span <= 0) return 1;
  const raw = span / 10;
  if (raw <= 0.5) return 0.5;
  if (raw <= 1) return 1;
  if (raw <= 2) return 2;
  if (raw <= 5) return 5;
  return Math.ceil(raw / 5) * 5;
};

export const computeTicks = (min: number, max: number, step: number): number[] => {
  const ticks: number[] = [];
  const start = Math.ceil(min / step) * step;
  for (let v = start; v <= max + 1e-9; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
  }
  return ticks;
};
