/* The Orca engine, copied from github.com/khaledahmed34567/tabshark (orca-site/site/assets/js/orca-lang.js), edition 0.2, Apache License 2.0. Change it there. */
/* Orca — the in-page engine: lexer, parser and interpreter.
 *
 * The surface this file implements (edition 2026, beta):
 *   say "…"            print a line (Arabic synonym: قول)
 *   let x = 1          declare a binding; assignment to an undeclared name is an error
 *   const MAX = 3      compile-time constant
 *   fn f(a: Int) -> Int = a * 2        expression body, or an indented block
 *   if c then a else b                 expression; indented if/else for blocks
 *   match x / 0 then "zero" / _ then "many"
 *   for x in list …    while c …       indented blocks, no braces, no semicolons
 *   a |> f |> g        pipeline
 *   ok(v) / err(e)     Result values, `?` propagates the error
 *
 * New in 0.2: comprehensions, list and map spread, `let [a, ...rest]`, swaps,
 * `repeat n`, ranges with `by`, negative indexes, `with` updates, operators on
 * your own structs, `>>` composition, `|> .method()`, """text blocks""",
 * ${value:.2f} formats, whole numbers of any size, std.random, std.stats and
 * std.table.
 *
 * It is deliberately a subset of the full specification: the browser build has no
 * tasks, no FFI and no filesystem. Everything else is meant to behave like the
 * reference implementation, and tools/check-engine.mjs diffs this engine against
 * it on every example in the content.
 */

/* the version of the language, not of any one copy of this file */
export const VERSION = "0.2.0";

const KEYWORDS = new Set([
  "say", "قول", "let", "const", "fn", "if", "then", "else", "match", "for", "in", "while", "loop",
  "return", "break", "continue", "defer", "struct", "enum", "error", "impl", "trait", "use",
  "import", "pub", "private", "some", "none", "true", "false", "and", "or", "not", "is",
  "try", "catch", "panic", "pass", "extern", "test", "as", "mod", "type", "with", "arena", "unsafe", "task", "spawn", "await", "async",
]);

const OPS = [
  "..<", "...", "..", "|>", "|", "??", "->", "=>", "==", "!=", "<=", ">=", ">>", "<<", "**", "//", "+=", "-=", "*=", "/=", "%=",
  "+", "-", "*", "/", "%", "<", ">", "=", "?", "!", ".", ",", ":", "(", ")", "[", "]", "{", "}", "@",
];

export class OrcaError extends Error {
  constructor(code, message, line, col) {
    super(message);
    this.code = code;
    this.line = line || 0;
    this.col = col || 0;
    this.len = 0;
    this.suggestion = null;
  }
  toString() {
    const at = this.line ? ` (line ${this.line}${this.col ? `, column ${this.col}` : ""})` : "";
    return `${this.code}: ${this.message}${at}`;
  }
}

/* `${total:.2f}`: the format is what follows the last colon outside brackets and
   strings, and only when it reads as a format, so `${{"a": 1}}` stays a map */
const SPEC = /^(?:([^\s{}])?([<>^]))?(\+)?(0)?(\d+)?(,)?(?:\.(\d+))?([dfxXboe%s])?$/u;
function splitSpec(text) {
  let depth = 0, quote = null, at = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === ":" && depth === 0) at = i;
  }
  if (at < 1) return { expr: text };
  const spec = text.slice(at + 1).replace(/\s+$/, "");
  const m = spec && (SPEC.exec(spec) || SPEC.exec(spec.trimStart()));
  if (!m) return { expr: text };
  return { expr: text.slice(0, at), spec: { fill: m[1] || " ", align: m[2] || null, plus: Boolean(m[3]),
    zero: Boolean(m[4]), width: Number(m[5] || 0), comma: Boolean(m[6]), digits: m[7] === undefined ? null : Number(m[7]), type: m[8] || null } };
}

/* a text block drops the first empty line, the closing line, and the spaces
   that every line shares, so it can sit at the depth of the code around it */
function dedentBlock(raw) {
  let rows = raw.split("\n");
  if (rows.length === 1) return raw;
  if (rows[0].trim() === "") rows.shift();
  const lastBlank = rows.length && rows[rows.length - 1].trim() === "";
  const depths = rows.filter((x) => x.trim() !== "").map((x) => /^ */.exec(x)[0].length);
  if (lastBlank) rows.pop();
  const cut = depths.length ? Math.min(...depths) : 0;
  return rows.map((x) => x.slice(Math.min(cut, /^ */.exec(x)[0].length))).join("\n");
}

const isIdentStart = (ch) => ch === "_" || /[\p{L}]/u.test(ch);
const isIdentChar = (ch) => ch === "_" || /[\p{L}\p{N}\p{M}]/u.test(ch);

/* a whole number keeps every digit: past 2^53 it is held as a BigInt */
const wholeOf = (digits) => { const n = parseInt(digits, 10); return Number.isSafeInteger(n) ? n : BigInt(digits); };

export function tokenize(src, opts = {}) {
  src = src.replace(/\r\n?/g, "\n");
  const toks = [];
  let i = 0, line = 1, col = 1;
  let atLineStart = true;
  let brackets = 0;
  const indents = [0];

  const trivia = Boolean(opts && opts.trivia);
  /* the source text of a token is only worth keeping for a tool that puts the
     program back together: the parser never reads it */
  const wantRaw = Boolean(opts && (opts.trivia || opts.raw));
  const push = (kind, value, l = line, raw = null) => {
    const tok = { kind, value, line: l, col };
    if (wantRaw) tok.raw = raw;
    toks.push(tok);
  };

  const handleIndent = () => {
    let width = 0;
    while (i < src.length && (src[i] === " " || src[i] === "\t")) {
      if (src[i] === "\t") throw new OrcaError("E0004", "a tab in indentation", line, col);
      width++; i++; col++;
    }
    if (i >= src.length) return;
    if (src[i] === "\n" || src[i] === "#") return; // blank or comment line
    if (width > indents[indents.length - 1]) {
      indents.push(width);
      push("INDENT", width);
    } else {
      while (width < indents[indents.length - 1]) {
        indents.pop();
        push("DEDENT", width);
      }
      if (width !== indents[indents.length - 1]) throw new OrcaError("E0007", "this indentation matches no open block", line, col);
    }
  };

  while (i < src.length) {
    if (atLineStart && brackets === 0) {
      handleIndent();
      atLineStart = false;
      if (i >= src.length) break;
    }
    const ch = src[i];
    if (ch === " " || ch === "\t") { i++; col++; continue; }
    if (ch === "#") {
      const startLine = line, startCol = col;
      if (src.startsWith("##", i)) {
        const end = src.indexOf("##", i + 2);
        const stop = end === -1 ? src.length : end + 2;
        const text = src.slice(i, stop);
        for (let k = i; k < stop; k++) { if (src[k] === "\n") { line++; col = 1; } }
        i = stop;
        if (trivia) toks.push({ kind: "COMMENT", value: text, line: startLine, col: startCol, raw: text });
        continue;
      }
      while (i < src.length && src[i] !== "\n") { i++; col++; }
      if (trivia) {
        const text = src.slice(startCol - 1 < 0 ? 0 : i - (col - startCol), i);
        toks.push({ kind: "COMMENT", value: text, line: startLine, col: startCol, raw: text });
      }
      continue;
    }
    if (ch === "\n") {
      i++; line++; col = 1; atLineStart = true;
      if (brackets === 0) push("NEWLINE", "\n", line - 1);
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i, raw = "";
      if (ch === "0" && /[xXbBoO]/.test(src[i + 1] || "")) {
        j = i + 2;
        while (j < src.length && /[0-9a-fA-F_]/.test(src[j])) j++;
        raw = src.slice(i, j);
        const v = /[xX]/.test(raw[1]) ? parseInt(raw.slice(2).replace(/_/g, ""), 16)
          : /[bB]/.test(raw[1]) ? parseInt(raw.slice(2).replace(/_/g, ""), 2)
          : parseInt(raw.slice(2).replace(/_/g, ""), 8);
        push("INT", v, line, raw); col += j - i; i = j; continue;
      }
      while (j < src.length && /[0-9_]/.test(src[j])) j++;
      let isFloat = false;
      if (src[j] === "." && /[0-9]/.test(src[j + 1] || "")) {
        isFloat = true; j++;
        while (j < src.length && /[0-9_]/.test(src[j])) j++;
      }
      if (/[eE]/.test(src[j] || "") && /[0-9+-]/.test(src[j + 1] || "")) {
        isFloat = true; j += 2;
        while (j < src.length && /[0-9_]/.test(src[j])) j++;
      }
      const rawText = src.slice(i, j);
      raw = rawText.replace(/_/g, "");
      push(isFloat ? "FLOAT" : "INT", isFloat ? parseFloat(raw) : wholeOf(raw), line, rawText);
      col += j - i; i = j; continue;
    }
    if (ch === '"' && src.startsWith('"""', i)) {
      const startLine = line, startCol = col;
      let j = i + 3;
      while (j < src.length && !src.startsWith('"""', j)) j += src[j] === "\\" ? 2 : 1;
      if (j >= src.length) throw new OrcaError("E0009", "this text block is not closed", line, startCol);
      const text = dedentBlock(src.slice(i + 3, j));
      const parts = [];
      let buf = "";
      for (let k = 0; k < text.length; k++) {
        if (text[k] === "\\") {
          const n = text[++k];
          buf += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n === "0" ? "\0" : n;
        } else if (text[k] === "$" && text[k + 1] === "{") {
          let depth = 1, m = k + 2;
          while (m < text.length && depth > 0) { if (text[m] === "{") depth++; else if (text[m] === "}") depth--; m++; }
          if (depth > 0) throw new OrcaError("E0010", "this ${ is never closed", startLine, startCol);
          const inner = text.slice(k + 2, m - 1);
          if (!inner.trim()) throw new OrcaError("E0012", "empty ${} in a string", startLine, startCol);
          if (buf) parts.push({ text: buf });
          buf = "";
          parts.push(splitSpec(inner));
          k = m - 1;
        } else buf += text[k];
      }
      if (buf) parts.push({ text: buf });
      const whole = src.slice(i, j + 3);
      push("STRING", { parts }, startLine, wantRaw ? whole : null);
      const rows = whole.split("\n");
      line += rows.length - 1;
      col = rows.length > 1 ? rows[rows.length - 1].length + 1 : col + whole.length;
      i = j + 3; continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      const startCol = col;
      let j = i + 1, buf = "";
      const parts = [];
      while (j < src.length && src[j] !== q) {
        if (src[j] === "\\") {
          const n = src[j + 1];
          buf += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n === "0" ? "\0" : n;
          j += 2; continue;
        }
        if (q === '"' && src[j] === "$" && src[j + 1] === "{") {
          if (buf) parts.push({ text: buf }); buf = "";
          let depth = 1, k = j + 2, expr = "";
          while (k < src.length && depth > 0) {
            if (src[k] === "{") depth++;
            else if (src[k] === "}") depth--;
            if (depth > 0) expr += src[k];
            k++;
          }
          if (!expr.trim()) throw new OrcaError("E0012", "empty ${} in a string", line, startCol);
          if (depth > 0) throw new OrcaError("E0010", "this ${ is never closed", line, startCol);
          parts.push(splitSpec(expr));
          j = k; continue;
        }
        if (src[j] === "\n") { line++; }
        buf += src[j]; j++;
      }
      if (j >= src.length) throw new OrcaError("E0009", "this string is not closed", line, startCol);
      if (buf) parts.push({ text: buf });
      push(q === "'" && parts.length === 1 ? "CHAR" : "STRING", { parts }, line, wantRaw ? src.slice(i, j + 1) : null);
      col += j - i; i = j + 1; continue;
    }
    /* r"\d+" — a raw string: every character is taken as written, with no
       escapes and no ${...} inside it */
    if (ch === "r" && (src[i + 1] === '"' || src[i + 1] === "'")) {
      const q = src[i + 1];
      let j = i + 2, buf = "";
      while (j < src.length && src[j] !== q) {
        if (src[j] === "\n") { line++; }
        buf += src[j]; j++;
      }
      if (j >= src.length) throw new OrcaError("E0009", "this raw string is not closed", line, startCol);
      push("STRING", { parts: buf ? [{ text: buf }] : [] }, line, wantRaw ? src.slice(i, j + 1) : null);
      col += j - i; i = j + 1; continue;
    }
    /* b"orca" — a byte string literal */
    if (ch === "b" && (src[i + 1] === '"' || src[i + 1] === "'")) {
      i++; col++;
      continue;
    }
    if (isIdentStart(ch)) {
      let j = i;
      while (j < src.length && isIdentChar(src[j])) j++;
      const w = src.slice(i, j);
      push(KEYWORDS.has(w) ? "KW" : "IDENT", w, line, w);
      col += j - i; i = j; continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      if ("([{".includes(op)) brackets++;
      if (")]}".includes(op)) brackets = Math.max(0, brackets - 1);
      push("OP", op, line, op);
      i += op.length; col += op.length; continue;
    }
    throw new OrcaError("E0005", `unexpected character "${ch}"`, line, col);
  }
  if (toks.length && toks[toks.length - 1].kind !== "NEWLINE") push("NEWLINE", "\n");
  while (indents.length > 1) { indents.pop(); push("DEDENT", 0); }
  push("EOF", null);
  return toks;
}

/* ---------------------------------------------------------------- parser */
class Parser {
  constructor(toks) { this.t = toks; this.p = 0; }
  peek(k = 0) { return this.t[Math.min(this.p + k, this.t.length - 1)]; }
  next() { return this.t[this.p++]; }
  at(kind, value) { const t = this.peek(); return t.kind === kind && (value === undefined || t.value === value); }
  atOp(v) { return this.at("OP", v); }
  atKw(v) { return this.at("KW", v); }
  eatOp(v) { if (this.atOp(v)) { this.p++; return true; } return false; }
  eatKw(v) { if (this.atKw(v)) { this.p++; return true; } return false; }
  expectOp(v) { if (!this.eatOp(v)) throw new OrcaError("E0020", `expected "${v}", found ${JSON.stringify(this.peek().value)}`, this.peek().line, this.peek().col); }
  expectKind(k) { const t = this.next(); if (t.kind !== k) throw new OrcaError("E0020", `expected ${k}, found ${JSON.stringify(t.value)}`, t.line, t.col); return t; }
  skipNewlines() { while (this.at("NEWLINE")) this.next(); }

  /* `@bench`, `@test`, `@inline` — an attribute line in front of a declaration.
     The engine keeps no metadata about it, so it reads and drops it. */
  skipAttribute() {
    if (!this.atOp("@")) return false;
    this.next();
    if (this.at("IDENT") || this.at("KW")) this.next();
    if (this.atOp("(")) {
      let depth = 0;
      do {
        const t = this.next();
        if (t.kind === "OP" && t.value === "(") depth++;
        else if (t.kind === "OP" && t.value === ")") depth--;
        else if (t.kind === "EOF") break;
      } while (depth > 0);
    }
    return true;
  }

  program() {
    const body = [];
    this.skipNewlines();
    while (!this.at("EOF")) {
      if (this.skipAttribute()) { this.skipNewlines(); continue; }
      if (this.at("DEDENT") || this.at("INDENT")) { this.next(); this.skipNewlines(); continue; }
      const s = this.statement();
      if (s) body.push(s);
      this.skipNewlines();
    }
    return body;
  }

  block() {
    this.skipNewlines();
    if (!this.at("INDENT")) throw new OrcaError("E0022", "a block needs an indented line", this.peek().line, this.peek().col);
    this.next();
    const body = [];
    this.skipNewlines();
    while (!this.at("DEDENT") && !this.at("EOF")) {
      if (this.skipAttribute()) { this.skipNewlines(); continue; }
      const s = this.statement();
      if (s) body.push(s);
      this.skipNewlines();
    }
    if (this.at("DEDENT")) this.next();
    return body;
  }

  statement() {
    const t = this.peek();
    /* `value: String = "big"` rebinds with a type annotation */
    if (t.kind === "IDENT" && this.peek(1) && this.peek(1).kind === "OP" && this.peek(1).value === ":") {
      const save = this.p;
      this.next(); this.next();
      this.typeText();
      if (this.atOp("=")) {
        this.next();
        const value = this.expression();
        return { k: "assign", target: { k: "id", name: t.value }, value, op: "=", decl: true, line: t.line, col: t.col };
      }
      this.p = save;
    }
    /* a labeled loop: outer: for i in … */
    if (t.kind === "IDENT" && this.peek(1) && this.peek(1).kind === "OP" && this.peek(1).value === ":") {
      const label = this.next().value;
      this.next();
      const inner = this.statement();
      if (inner && (inner.k === "for" || inner.k === "while" || inner.k === "loop")) inner.label = label;
      return inner;
    }
    if (t.kind === "KW") {
      switch (t.value) {
        case "pub": case "private": {
          const kw = this.next().value;
          const inner = this.statement();
          if (inner && kw === "private") inner.priv = true;
          return inner;
        }
        case "task": {
          this.next();
          if (this.atKw("with")) { this.next(); this.expression(); }
          return { k: "block", body: this.block(), line: t.line, col: t.col };
        }
        case "spawn": {
          const nxt = this.peek(1);
          if (nxt && (nxt.kind === "NEWLINE" || nxt.kind === "INDENT")) {
            this.next();
            return { k: "block", body: this.block(), line: t.line, col: t.col };
          }
          this.next();
          return { k: "expr", value: this.expression(), line: t.line, col: t.col };
        }
        case "test": {
          this.next();
          let name = "test";
          if (this.at("STRING")) { const sv = this.next(); name = this.stringValue(sv.value); }
          return { k: "test", name, body: this.block(), line: t.line, col: t.col };
        }
        case "use": {
          this.next();
          let path = "";
          while (!this.at("NEWLINE") && !this.at("EOF") && !this.atOp("{")) path += String(this.next().value);
          let names = null;
          if (this.atOp("{")) {
            this.next();
            names = [];
            while (!this.atOp("}") && !this.at("EOF")) {
              const tk = this.next();
              if (tk.kind === "IDENT" || tk.kind === "KW") names.push(tk.value);
              if (this.atOp(",")) this.next();
            }
            this.expectOp("}");
          }
          return { k: "use", path: path.trim(), names, line: t.line, col: t.col };
        }
        case "let": {
          this.next();
          if (this.atOp("[")) {
            const pat = this.pattern();
            this.expectOp("=");
            return { k: "letpat", pat, value: this.expression(), line: t.line, col: t.col };
          }
          if (this.atOp("(") || this.atOp("{")) {
            const open = this.next().value;
            const close = open === "(" ? ")" : "}";
            const names = [];
            while (!this.atOp(close)) {
              names.push(this.expectKind("IDENT").value);
              if (!this.eatOp(",")) break;
            }
            this.expectOp(close);
            this.expectOp("=");
            const value = this.expression();
            return { k: "letdestr", names, tuple: open === "(", value, line: t.line, col: t.col };
          }
          const name = this.expectKind("IDENT");
          let type = null;
          if (this.eatOp(":")) type = this.typeText();
          this.expectOp("=");
          const value = this.expression();
          return { k: "let", name: name.value, value, line: t.line, col: t.col };
        }
        case "const": {
          this.next();
          const name = this.expectKind("IDENT");
          if (this.eatOp(":")) this.typeText();
          this.expectOp("=");
          const value = this.expression();
          return { k: "const", name: name.value, value, line: t.line, col: t.col };
        }
        case "fn": return this.fnDecl();
        case "if": return this.ifStatement();
        case "while": {
          this.next();
          const cond = this.expression();
          return { k: "while", cond, body: this.block(), line: t.line, col: t.col };
        }
        case "loop": {
          this.next();
          return { k: "loop", body: this.block(), line: t.line, col: t.col };
        }
        case "async": { this.next(); if (this.atKw("fn")) return this.fnDecl(); return { k: "block", body: this.block(), line: t.line, col: t.col }; }
        case "task": { this.next(); return { k: "block", body: this.block(), line: t.line, col: t.col }; }
        case "spawn": { this.next(); return { k: "expr", value: this.expression(), line: t.line, col: t.col }; }
        case "await": { this.next(); return { k: "expr", value: this.expression(), line: t.line, col: t.col }; }
        case "unsafe": { this.next(); return { k: "block", body: this.block(), line: t.line, col: t.col }; }
        case "arena": {
          this.next();
          return { k: "block", body: this.block(), line: t.line, col: t.col };
        }
        case "for": {
          this.next();
          const names = [];
          const paren = this.eatOp("(");
          names.push(this.expectKind("IDENT").value);
          while (this.eatOp(",")) names.push(this.expectKind("IDENT").value);
          if (paren) this.expectOp(")");
          if (!this.eatKw("in")) throw new OrcaError("E0023", 'expected "in" after the loop name', this.peek().line, this.peek().col);
          const iter = this.expression();
          return { k: "for", name: names[0], names, iter, body: this.block(), line: t.line, col: t.col };
        }
        case "match": return { k: "expr", value: this.matchExpr(), line: t.line, col: t.col };
        case "try": {
          this.next();
          const body = this.block();
          let name = null, handler = [];
          if (this.eatKw("catch")) { name = this.at("IDENT") ? this.next().value : null; handler = this.block(); }
          return { k: "try", body, name, handler, line: t.line, col: t.col };
        }
        case "return": {
          this.next();
          if (this.at("NEWLINE") || this.at("DEDENT") || this.at("EOF")) return { k: "return", value: null, line: t.line, col: t.col };
          return { k: "return", value: this.expression(), line: t.line, col: t.col };
        }
        case "break": {
          this.next();
          const label = this.at("IDENT") ? this.next().value : null;
          return { k: "break", label, line: t.line, col: t.col };
        }
        case "continue": this.next(); return { k: "continue", line: t.line, col: t.col };
        case "defer": this.next(); return { k: "defer", body: this.statement(), line: t.line, col: t.col };
        case "pass": this.next(); return { k: "pass", line: t.line, col: t.col };
        case "use": case "import": { this.next(); while (!this.at("NEWLINE") && !this.at("EOF")) this.next(); return null; }
        case "struct": return this.structDecl();
        case "enum": case "error": return this.enumDecl(t.value === "error");
        case "impl": return this.implDecl();
        case "trait": {
          this.next();
          const tname = this.expectKind("IDENT").value;
          const methods = [];
          this.skipNewlines();
          if (this.at("INDENT")) {
            this.next();
            this.skipNewlines();
            while (!this.at("DEDENT") && !this.at("EOF")) {
              if (this.atKw("fn")) methods.push(this.fnDecl());
              else this.statement();
              this.skipNewlines();
            }
            if (this.at("DEDENT")) this.next();
          }
          return { k: "trait", name: tname, methods, line: t.line, col: t.col };
        }
        case "extern": {
          this.next();
          if (!this.atKw("fn")) { while (!this.at("NEWLINE") && !this.at("EOF")) this.next(); return null; }
          const fn = this.fnDecl();
          let lang = "js";
          if (this.peek() && this.peek().value === "from") {
            this.next();
            const lt = this.next();
            lang = lt.kind === "STRING" ? this.stringValue(lt.value) : String(lt.value);
          }
          return { k: "extern", name: fn.name, params: fn.params, ret: fn.ret, lang, line: t.line, col: t.col };
        }
        case "type": { this.next(); this.expectKind("IDENT"); this.expectOp("="); this.typeText(); return null; }
        case "mod": { this.next(); this.expectKind("IDENT"); return { k: "block", body: this.block(), line: t.line, col: t.col }; }
        case "panic": {
          this.next();
          const value = this.at("NEWLINE") ? null : this.expression();
          return { k: "panic", value, line: t.line, col: t.col };
        }
        case "say": case "قول": {
          this.next();
          const values = [this.expression()];
          while (this.eatOp(",")) values.push(this.expression());
          return { k: "say", values, line: t.line, col: t.col };
        }
      }
    }
    if (this.peek().kind === "IDENT" && this.peek(1).kind === "OP" && this.peek(1).value === ":" &&
        this.peek(2).kind === "KW" && (this.peek(2).value === "for" || this.peek(2).value === "while")) {
      this.next(); this.next();
      return this.statement();
    }
    /* A typed re-assignment: `count: Int = 0` on a name that already exists. */
    if (this.peek().kind === "IDENT" && this.peek(1).kind === "OP" && this.peek(1).value === ":") {
      const save = this.p;
      const name = this.next().value;
      this.next(); // ':'
      let ok = true;
      try { this.typeText(); } catch (e) { ok = false; }
      if (ok && this.atOp("=")) {
        const op = this.next().value;
        const value = this.expression();
        return { k: "assign", target: { k: "id", name, line: t.line, col: t.col }, op, value, decl: true, line: t.line, col: t.col };
      }
      this.p = save;
    }
    /* `warn "…"` reads like say, and goes to the same place */
    if (t.kind === "IDENT" && t.value === "warn" && this.peek(1).kind === "STRING") {
      this.next();
      const values = [this.expression()];
      while (this.eatOp(",")) values.push(this.expression());
      return { k: "say", values, line: t.line, col: t.col };
    }
    /* `repeat 3` runs its block three times; `repeat` is still a fine name */
    if (t.kind === "IDENT" && t.value === "repeat" && ["INT", "IDENT"].includes(this.peek(1).kind)) {
      this.next();
      const count = this.expression();
      return { k: "repeat", count, body: this.block(), line: t.line, col: t.col };
    }
    const expr = this.expression();
    /* `a, b = b, a`: every value is worked out before the first name changes */
    if (this.atOp(",") && ["id", "index", "member"].includes(expr.k)) {
      const save = this.p;
      const targets = [expr];
      try {
        while (this.eatOp(",")) targets.push(this.expression());
        if (this.atOp("=") && targets.every((x) => ["id", "index", "member"].includes(x.k))) {
          this.next();
          const values = [this.expression()];
          while (this.eatOp(",")) values.push(this.expression());
          if (values.length === targets.length || values.length === 1) {
            return { k: "multiassign", targets, values, line: t.line, col: t.col };
          }
        }
      } catch (e) { if (!(e instanceof OrcaError)) throw e; }
      this.p = save;
    }
    if (this.atOp("=") || this.atOp("+=") || this.atOp("-=") || this.atOp("*=") || this.atOp("/=") || this.atOp("%=")) {
      const op = this.next().value;
      const value = this.expression();
      return { k: "assign", target: expr, op, value, line: t.line, col: t.col };
    }
    return { k: "expr", value: expr, line: t.line, col: t.col };
  }

  typeText() {
    let out = "", depth = 0;
    while (true) {
      const t = this.peek();
      if (t.kind === "NEWLINE" || t.kind === "EOF") break;
      if (t.kind === "OP" && "([{<".includes(t.value)) depth++;
      if (t.kind === "OP" && (t.value === ">>" || t.value === "<<")) { depth -= 2; if (depth < 0) break; out += t.value; this.next(); continue; }
      if (t.kind === "OP" && ")]}>".includes(t.value)) { if (depth === 0) break; depth--; }
      if (t.kind === "OP" && depth === 0 && t.value === "->" && /[)]$/.test(out)) { out += "->"; this.next(); continue; }
      if (t.kind === "OP" && depth === 0 && (t.value === "=" || t.value === "," || t.value === "->")) break;
      /* `extern fn f(...) -> T from "go"`: the bridge language is not part of the type */
      if (t.kind === "IDENT" && t.value === "from" && this.peek(1) && this.peek(1).kind === "STRING") break;
      out += String(t.value); this.next();
    }
    return out;
  }

  fnDecl() {
    const t = this.next();
    const name = this.expectKind("IDENT").value;
    /* `fn show<T: Named + Showable>(x: T)` — the bounds a generic call must meet */
    let bounds = null;
    if (this.atOp("<")) {
      this.next();
      bounds = new Map();
      while (!this.atOp(">")) {
        const g = this.expectKind("IDENT").value;
        const list = [];
        if (this.eatOp(":")) {
          while (true) {
            list.push(this.expectKind("IDENT").value);
            if (!this.eatOp("+")) break;
          }
        }
        bounds.set(g, list);
        if (!this.eatOp(",")) break;
      }
      this.expectOp(">");
    }
    this.expectOp("(");
    const params = [];
    while (!this.atOp(")")) {
      const variadic = this.eatOp("*");
      /* `mut self` may change the value it is called on; plain `self` may not */
      let mut = false;
      if (this.at("IDENT") && this.peek().value === "mut") { this.next(); mut = true; }
      const p = this.expectKind("IDENT").value;
      let ptype = null;
      if (this.eatOp(":")) ptype = this.typeText();
      let def = null;
      if (this.eatOp("=")) def = this.expression();
      params.push({ name: p, def, variadic, mut, type: ptype });
      if (!this.eatOp(",")) break;
    }
    this.expectOp(")");
    if (this.atKw("async")) this.next();
    let ret = null;
    if (this.eatOp("->")) ret = this.typeText();
    /* a signature with no body: a trait method or a declaration */
    const bodyFollows = (() => {
      let k = 0;
      while (this.peek(k).kind === "NEWLINE") k++;
      return this.peek(k).kind === "INDENT";
    })();
    if (!this.atOp("=") && !bodyFollows) {
      return { k: "fn", name, params, body: [], signatureOnly: true, bounds, ret, line: t.line, col: t.col };
    }
    if (this.eatOp("=")) {
      const value = this.expression();
      return { k: "fn", name, params, body: [{ k: "return", value, line: t.line, col: t.col }], bounds, ret, line: t.line, col: t.col };
    }
    return { k: "fn", name, params, body: this.block(), bounds, ret, line: t.line, col: t.col };
  }

  branch() {
    const t = this.peek();
    const stmtKw = t.kind === "KW" && ["say", "قول", "let", "const", "return", "for", "while", "if", "match", "break", "continue", "defer", "panic", "pass"].includes(t.value);
    const plain = t.kind === "IDENT" && !(this.peek(1).kind === "OP" && this.peek(1).value === ":");
    if (stmtKw || plain) return [this.statement()];
    return [{ k: "expr", value: this.expression(), line: t.line, col: t.col }];
  }

  ifStatement() {
    const t = this.next();
    const cond = this.expression();
    let then, alt = null;
    if (this.eatKw("then")) {
      then = this.branch();
      if (this.eatKw("else")) alt = this.atKw("if") ? [this.ifStatement()] : this.branch();
      return { k: "if", cond, then, alt, line: t.line, col: t.col };
    }
    then = this.block();
    if (this.eatKw("else")) alt = this.atKw("if") ? [this.ifStatement()] : this.block();
    return { k: "if", cond, then, alt, line: t.line, col: t.col };
  }

  matchExpr() {
    const t = this.next();
    const subject = this.expression();
    this.skipNewlines();
    if (!this.at("INDENT")) throw new OrcaError("E0024", "match needs an indented arm list", this.peek().line, this.peek().col);
    this.next();
    const arms = [];
    this.skipNewlines();
    while (!this.at("DEDENT") && !this.at("EOF")) {
      const pat = this.pattern();
      let guard = null;
      if (this.eatKw("if")) guard = this.expression();
      if (!this.eatKw("then")) throw new OrcaError("E0025", 'expected "then" in a match arm', this.peek().line, this.peek().col);
      /* one value on the line, or a block under it */
      const body = this.at("NEWLINE") && this.peek(1).kind === "INDENT" ? this.block() : this.branch();
      arms.push({ pat, guard, body });
      this.skipNewlines();
    }
    if (this.at("DEDENT")) this.next();
    return { k: "match", subject, arms, line: t.line, col: t.col };
  }

  pattern() {
    const first = this.patternAtom();
    if (!this.atOp("|")) return first;
    const pats = [first];
    while (this.eatOp("|")) pats.push(this.patternAtom());
    return { k: "alt", pats };
  }

  patternAtom() {
    const t = this.peek();
    if (t.kind === "IDENT" && t.value === "_") { this.next(); return { k: "wild" }; }
    if ((t.kind === "INT" || t.kind === "FLOAT") && this.peek(1).kind === "OP" && (this.peek(1).value === ".." || this.peek(1).value === "..<")) {
      this.next(); const op = this.next().value; const hi = this.next();
      return { k: "range", from: t.value, to: hi.value, exclusive: op === "..<" };
    }
    if (t.kind === "OP" && t.value === "_") { this.next(); return { k: "wild" }; }
    if (t.kind === "KW" && t.value === "none") { this.next(); return { k: "lit", v: null }; }
    if (t.kind === "KW" && t.value === "some") {
      this.next(); this.expectOp("(");
      const inner = this.pattern(); this.expectOp(")");
      return { k: "some", inner };
    }
    if (t.kind === "INT" || t.kind === "FLOAT" || t.kind === "CHAR") { this.next(); return { k: "lit", v: t.value }; }
    if (t.kind === "STRING") { this.next(); return { k: "lit", v: this.stringValue(t.value) }; }
    if (t.kind === "KW" && (t.value === "true" || t.value === "false")) { this.next(); return { k: "lit", v: t.value === "true" }; }
    if (t.kind === "OP" && t.value === "[") {
      this.next();
      const items = [];
      let rest = null;
      while (!this.atOp("]")) {
        if (this.atOp("...")) { this.next(); rest = this.expectKind("IDENT").value; break; }
        items.push(this.pattern());
        if (!this.eatOp(",")) break;
      }
      this.expectOp("]");
      return { k: "listpat", items, rest };
    }
    if (t.kind === "IDENT") {
      this.next();
      let vname = t.value;
      if (this.atOp(".") && this.peek(1).kind === "IDENT") { this.next(); vname = this.next().value; }
      if (this.atOp("(")) {
        this.next();
        /* `User(name = n)` names fields, `Shape.Circle(r)` binds by position */
        if (this.at("IDENT") && this.peek(1).kind === "OP" && this.peek(1).value === "=") {
          const named = [];
          while (!this.atOp(")")) {
            const fname = this.expectKind("IDENT").value;
            this.expectOp("=");
            named.push([fname, this.pattern()]);
            if (!this.eatOp(",")) break;
          }
          this.expectOp(")");
          return { k: "structpat", name: vname, fields: named };
        }
        const fields = [];
        while (!this.atOp(")")) {
          fields.push(this.pattern());
          if (!this.eatOp(",")) break;
        }
        this.expectOp(")");
        return { k: "variant", name: vname, fields };
      }
      if (vname !== t.value) return { k: "variant", name: vname, fields: [] };
      return { k: "bind", name: t.value };
    }
    throw new OrcaError("E0030", `unexpected token in a pattern: ${JSON.stringify(t.value)}`, t.line, t.col);
  }

  stringValue(v) {
    return v.parts.map((p) => (p.text !== undefined ? p.text : "")).join("");
  }

  /* precedence, low to high */
  expression(minPrec = 0) {
    let left = this.unary();
    const PREC = {
      "|>": 1, "??": 2, "or": 3, "and": 4, "==": 6, "!=": 6, "<": 6, "<=": 6, ">": 6, ">=": 6, "is": 6, "in": 6,
      "..": 5, "..<": 5, "<<": 10, ">>": 10,
      "+": 11, "-": 11, "*": 12, "/": 12, "//": 12, "%": 12, "**": 13,
    };
    let pipeBlock = false;
    while (true) {
      /* a pipeline may continue on the next line, indented or not */
      if (this.at("NEWLINE") && this.peek(1).kind === "OP" && this.peek(1).value === "|>") { this.next(); continue; }
      if (this.at("NEWLINE") && this.peek(1).kind === "INDENT" && this.peek(2).kind === "OP" && this.peek(2).value === "|>") {
        this.next(); this.next(); pipeBlock = true; continue;
      }
      const t = this.peek();
      if (t.kind === "KW" && t.value === "catch") {
        this.next();
        let cname = null;
        if (this.eatOp("|")) { cname = this.at("IDENT") ? this.next().value : null; while (this.eatOp(",")) this.next(); this.expectOp("|"); }
        /* `catch |e| return err("…")`: a statement leaves or prints, a block does more */
        const nk = this.peek();
        const leaves = nk.kind === "KW" && (["return", "say", "قول", "break", "continue"].includes(nk.value) || (nk.value === "panic" && !(this.peek(1).kind === "OP" && this.peek(1).value === "(")));
        const fallback = leaves ? [this.statement()]
          : nk.kind === "NEWLINE" && this.peek(1).kind === "INDENT" ? this.block() : this.expression();
        left = { k: "catch", body: left, name: cname, fallback, line: t.line, col: t.col };
        continue;
      }
      let op = null;
      if (t.kind === "OP" && PREC[t.value] !== undefined) op = t.value;
      else if (t.kind === "KW" && (t.value === "or" || t.value === "and" || t.value === "is" || t.value === "in")) op = t.value;
      else if (t.kind === "KW" && t.value === "not" && this.peek(1).kind === "KW" && this.peek(1).value === "in") op = "not in";
      if (!op) break;
      const prec = PREC[op];
      if (prec < minPrec) break;
      if (op === "not in") { this.next(); this.next(); } else this.next();
      /* `names |> .sorted() |> .join(", ")`: the value is the receiver */
      if (op === "|>" && this.atOp(".")) {
        left = { k: "pipemethod", left, right: this.postfix({ k: "id", name: "__piped", line: t.line, col: t.col }), line: t.line, col: t.col };
        continue;
      }
      if ((op === ".." || op === "..<") && this.atOp("]")) {
        left = { k: "range", from: left, to: null, exclusive: false, line: t.line, col: t.col };
        continue;
      }
      const rightAssoc = op === "**" || op === "??";
      const right = this.expression(rightAssoc ? prec : prec + 1);
      left = (op === ".." || op === "..<") ? { k: "range", from: left, to: right, exclusive: op === "..<", line: t.line, col: t.col }
                                           : { k: "bin", op, left, right, line: t.line, col: t.col };
      if (left.k === "range" && this.at("IDENT", "by")) { this.next(); left.step = this.expression(6); }
    }
    if (pipeBlock) { while (this.at("NEWLINE")) this.next(); while (this.at("DEDENT")) this.next(); }
    return left;
  }

  unary() {
    const t = this.peek();
    if (t.kind === "OP" && (t.value === "-" || t.value === "+")) {
      this.next();
      /* -2 ** 2 is -(2 ** 2): the sign applies to the whole power, not the base. */
      const operand = t.value === "-" ? this.expression(13) : this.unary();
      return { k: "unary", op: t.value, e: operand, line: t.line, col: t.col };
    }
    if (t.kind === "KW" && t.value === "not") { this.next(); return { k: "unary", op: "not", e: this.unary(), line: t.line, col: t.col }; }
    /* `if` as a value: `let label = if c then "a" else "b"`.
       Parsed as a statement once, then wrapped as an expression node. */
    if (t.kind === "KW" && t.value === "if") {
      const st = this.ifStatement();
      const unwrap = (arr) => {
        if (!arr || !arr.length) return { k: "lit", v: null, line: t.line, col: t.col };
        if (arr.length === 1 && arr[0].k === "expr") return arr[0].value;
        return { k: "blockexpr", body: arr, line: t.line, col: t.col };
      };
      return { k: "ifexpr", cond: st.cond, then: unwrap(st.then), alt: unwrap(st.alt), line: t.line, col: t.col };
    }
    return this.postfix();
  }

  postfix(from = null) {
    let e = from || this.primary();
    for (;;) {
      const t = this.peek();
      if (t.kind === "OP" && t.value === ".") {
        this.next();
        /* a keyword is a fine member name: py.import(...), x.type */
        const nt = this.peek();
        const name = (nt.kind === "IDENT" || nt.kind === "KW") ? this.next().value : this.expectKind("IDENT").value;
        /* `json.decode<User>(text)` says what the text should turn into */
        let into = null;
        if (this.atOp("<") && this.angleCallAhead()) {
          const from2 = this.p;
          this.skipAngle();
          into = this.t.slice(from2 + 1, this.p - 1).map((x) => x.value).join("");
        }
        if (this.atOp("(")) {
          const { args, named } = this.args();
          e = { k: "method", obj: e, name, args, named, line: t.line, col: t.col };
          if (into) e.into = into;
        } else e = { k: "member", obj: e, name, line: t.line, col: t.col };
      } else if (t.kind === "OP" && t.value === "<" && e.k === "id" && this.angleCallAhead()) {
        this.skipAngle();
        continue;
      } else if (t.kind === "OP" && t.value === "(") {
        const { args, named } = this.args();
        e = { k: "call", fn: e, args, named, line: t.line, col: t.col };
      } else if (t.kind === "OP" && t.value === "[") {
        this.next();
        let idx;
        if (this.atOp("..") || this.atOp("..<")) {
          const rt = this.next();
          idx = { k: "range", from: null, to: this.expression(6), exclusive: rt.value === "..<", line: rt.line, col: rt.col };
        } else idx = this.expression();
        this.expectOp("]");
        e = { k: "index", obj: e, idx, line: t.line, col: t.col };
      } else if (t.kind === "OP" && t.value === "?") {
        this.next();
        e = { k: "tryop", value: e, line: t.line, col: t.col };
      } else if (t.kind === "KW" && t.value === "with" && this.peek(1).kind === "OP" && this.peek(1).value === "{") {
        /* `p with {x = 5}`: a copy with some fields changed, the original stays */
        this.next(); this.next();
        const changes = [];
        while (!this.atOp("}")) {
          const f = this.next();
          if (f.kind !== "IDENT" && f.kind !== "KW" && f.kind !== "STRING") throw new OrcaError("E0020", `expected a field name, found ${JSON.stringify(f.value)}`, f.line, f.col);
          if (!this.eatOp(":")) this.expectOp("=");
          changes.push([f.kind === "STRING" ? this.stringValue(f.value) : f.value, this.expression()]);
          if (!this.eatOp(",")) break;
        }
        this.expectOp("}");
        e = { k: "withexpr", base: e, changes, line: t.line, col: t.col };
      } else break;
    }
    return e;
  }

  /* true when `<...>` is a type argument list that ends right before `(` */
  angleCallAhead() {
    let depth = 0, i = 0;
    for (;;) {
      const tk = this.peek(i);
      if (!tk || tk.kind === "EOF" || tk.kind === "NEWLINE") return false;
      if (tk.kind === "OP" && tk.value === "<") depth++;
      else if (tk.kind === "OP" && tk.value === ">") { depth--; if (depth === 0) return this.peek(i + 1).kind === "OP" && this.peek(i + 1).value === "("; }
      else if (tk.kind === "OP" && tk.value === ">>") { depth -= 2; if (depth <= 0) return this.peek(i + 1).kind === "OP" && this.peek(i + 1).value === "("; }
      else if (tk.kind === "OP" && !["IDENT", "KW", ",", "."].includes(tk.value) && tk.kind === "OP" && !/[A-Za-z_]/.test(String(tk.value))) {
        if (![",", "."].includes(tk.value)) return false;
      }
      i++;
      if (i > 40) return false;
    }
  }

  args() {
    this.expectOp("(");
    const args = [], named = [];
    while (!this.atOp(")")) {
      if (this.peek().kind === "OP" && this.peek().value === "..") {
        this.next();
        args.push({ k: "spread", value: this.expression() });
      } else if (this.peek().kind === "IDENT" && this.peek(1).kind === "OP" && (this.peek(1).value === ":" || this.peek(1).value === "=")) {
        const n = this.next().value; this.next();
        named.push([n, this.expression()]);
      } else if (this.atOp("|")) {
        /* a lambda whose body is a block, written across lines inside the call */
        const lt = this.next();
        const params = [];
        while (!this.atOp("|")) {
          params.push(this.expectKind("IDENT").value);
          if (this.eatOp(":")) this.typeText();
          if (!this.eatOp(",")) break;
        }
        this.expectOp("|");
        const nxt = this.peek();
        const stmtStart = nxt.kind === "KW" && ["let", "for", "if", "say", "return", "while", "match", "const", "defer"].includes(nxt.value);
        if (stmtStart) {
          const body = [];
          while (!this.atOp(")") && !this.at("EOF")) {
            const st2 = this.statement();
            if (st2) body.push(st2);
            this.skipNewlines();
          }
          args.push({ k: "lambda", params, body: null, blockBody: body, line: lt.line, col: lt.col });
        } else args.push({ k: "lambda", params, body: this.expression(), line: lt.line, col: lt.col });
      }
      else args.push(this.expression());
      if (!this.eatOp(",")) break;
    }
    this.expectOp(")");
    return { args, named };
  }

  skipAngle() {
    let depth = 0;
    do {
      const tk = this.next();
      if (!tk || tk.kind === "EOF") break;
      if (tk.kind === "OP" && tk.value === "<") depth++;
      else if (tk.kind === "OP" && tk.value === ">") depth--;
      else if (tk.kind === "OP" && tk.value === ">>") depth -= 2;
    } while (depth > 0);
  }

  primary() {
    const t = this.next();
    /* `let a = spawn work(1)` and `await a` are expressions too */
    if (t.kind === "KW" && (t.value === "spawn" || t.value === "await")) {
      return this.expression();
    }
    /* `let x = try ... catch e ...` — try as an expression */
    if (t.kind === "KW" && t.value === "panic") {
      let value = null;
      if (this.atOp("(")) { this.next(); if (!this.atOp(")")) value = this.expression(); this.expectOp(")"); }
      return { k: "panic", value, line: t.line, col: t.col };
    }
    if (t.kind === "KW" && t.value === "try") {
      const body = this.block();
      let name = null, handler = [];
      if (!this.atKw("catch")) {
        throw new OrcaError("E1406", "try needs a catch clause: try ... catch e ...", t.line, t.col);
      }
      if (this.atKw("catch")) {
        this.next();
        if (this.atOp("|")) { this.next(); if (this.at("IDENT")) name = this.next().value; if (this.atOp("|")) this.next(); }
        else if (this.at("IDENT")) name = this.next().value;
        this.skipNewlines();
        handler = this.block();
      }
      return { k: "tryexpr", body, name, handler, line: t.line, col: t.col };
    }
    /* `Ptr<Int>.alloc(4)` — a pointer type, not a comparison */
    if (t.kind === "IDENT" && t.value === "Ptr" && this.atOp("<")) {
      this.skipAngle();
      return { k: "ptrtype", line: t.line, col: t.col };
    }
    if (t.kind === "OP" && t.value === "|") {
      const params = [];
      while (!this.atOp("|")) {
        params.push(this.expectKind("IDENT").value);
        if (this.eatOp(":")) this.typeText();
        if (!this.eatOp(",")) break;
      }
      this.expectOp("|");
      if (this.at("NEWLINE") || this.at("INDENT")) {
        const block = this.block();
        return { k: "lambda", params, body: null, blockBody: block, line: t.line, col: t.col };
      }
      const body = this.expression();
      return { k: "lambda", params, body, line: t.line, col: t.col };
    }
    if (t.kind === "INT" || t.kind === "FLOAT") return { k: "lit", v: t.value, fl: t.kind === "FLOAT", line: t.line, col: t.col };
    if (t.kind === "CHAR") return { k: "lit", v: this.stringValue(t.value), line: t.line, col: t.col };
    if (t.kind === "STRING") return { k: "interp", parts: t.value.parts, line: t.line, col: t.col };
    if (t.kind === "IDENT" && t.value === "set" && this.atOp("{")) {
      this.next();
      const items = [];
      while (!this.atOp("}")) { items.push(this.expression()); if (!this.eatOp(",")) break; }
      this.expectOp("}");
      return { k: "setlit", items, line: t.line, col: t.col };
    }
    if (t.kind === "IDENT") return { k: "id", name: t.value, line: t.line, col: t.col };
    if (t.kind === "KW") {
      if (t.value === "true" || t.value === "false") return { k: "lit", v: t.value === "true" };
      if (t.value === "none") return { k: "lit", v: null };
      if (t.value === "some") {
        const { args } = this.args();
        return { k: "some", value: args[0] };
      }
      if (t.value === "if") { this.p--; return this.ifExpr(); }
      if (t.value === "match") { this.p--; return this.matchExpr(); }
      throw new OrcaError("E0026", `"${t.value}" cannot start an expression here`, t.line, t.col);
    }
    if (t.kind === "OP" && t.value === "(") {
      const items = [];
      while (!this.atOp(")")) { items.push(this.expression()); if (!this.eatOp(",")) break; }
      this.expectOp(")");
      return items.length === 1 ? items[0] : { k: "tuple", items };
    }
    if (t.kind === "OP" && t.value === "[") {
      const items = [];
      while (!this.atOp("]")) {
        if (this.eatOp("...") || this.eatOp("..")) items.push({ k: "spread", value: this.expression() });
        else items.push(this.expression());
        if (items.length === 1 && this.atKw("for")) {
          const clauses = this.clauses();
          this.expectOp("]");
          return { k: "listcomp", value: items[0], clauses, line: t.line, col: t.col };
        }
        if (!this.eatOp(",")) break;
      }
      this.expectOp("]");
      return { k: "list", items };
    }
    if (t.kind === "OP" && t.value === "{") {
      const entries = [];
      while (!this.atOp("}")) {
        if (this.eatOp("...") || this.eatOp("..")) {
          entries.push([{ k: "spread" }, this.expression()]);
          if (!this.eatOp(",")) break;
          continue;
        }
        /* `{[name]: 1}` works the key out; `{name: 1}` is the key "name" */
        if (this.atOp("[")) {
          this.next();
          const made = this.expression();
          this.expectOp("]"); this.expectOp(":");
          entries.push([made, this.expression()]);
          if (!this.eatOp(",")) break;
          continue;
        }
        const key = this.next();
        if (entries.length === 0 && !this.atOp(":")) {
          /* `{word.lower(): 1 for word in words}` */
          this.p--;
          const made = this.expression();
          this.expectOp(":");
          const value = this.expression();
          if (!this.atKw("for")) throw new OrcaError("E0020", "a worked-out key goes in brackets: {[key]: value}", key.line, key.col);
          const clauses = this.clauses();
          this.expectOp("}");
          return { k: "mapcomp", key: made, value, clauses, line: t.line, col: t.col };
        }
        this.expectOp(":");
        // a string key arrives as a pre-parsed interpolation, so wrap it as a node
        const kv = key.value;
        const keyNode = kv && typeof kv === "object" && Array.isArray(kv.parts)
          ? { k: "interp", parts: kv.parts }
          : { k: "lit", v: kv };
        entries.push([keyNode, this.expression()]);
        if (entries.length === 1 && this.atKw("for")) {
          const clauses = this.clauses();
          this.expectOp("}");
          const made = key.kind === "IDENT" ? { k: "id", name: key.value, line: key.line, col: key.col } : keyNode;
          return { k: "mapcomp", key: made, value: entries[0][1], clauses, line: t.line, col: t.col };
        }
        if (!this.eatOp(",")) break;
      }
      this.expectOp("}");
      return { k: "map", entries };
    }
    throw new OrcaError("E0027", `unexpected token ${JSON.stringify(t.value)}`, t.line, t.col);
  }

  /* the `for x in xs if x > 1` tail of a comprehension; several may follow */
  clauses() {
    const out = [];
    while (this.atKw("for") || this.atKw("if")) {
      const t = this.next();
      if (t.value === "if") { out.push({ k: "if", cond: this.expression(), line: t.line }); continue; }
      const names = [];
      const paren = this.eatOp("(");
      names.push(this.expectKind("IDENT").value);
      while (this.eatOp(",")) names.push(this.expectKind("IDENT").value);
      if (paren) this.expectOp(")");
      if (!this.eatKw("in")) throw new OrcaError("E0023", 'expected "in" after the loop name', this.peek().line, this.peek().col);
      out.push({ k: "for", names, iter: this.expression(), line: t.line });
    }
    return out;
  }

  ifExpr() {
    const t = this.next(); // if
    const cond = this.expression();
    if (!this.eatKw("then")) throw new OrcaError("E0028", 'a one-line if needs "then"', this.peek().line, this.peek().col);
    const then = this.expression();
    let alt = { k: "lit", v: null };
    if (this.eatKw("else")) alt = this.atKw("if") ? this.ifExpr() : this.expression();
    return { k: "ifexpr", cond, then, alt, line: t.line, col: t.col };
  }

  structDecl() {
    /* `struct Config derive(Decode, Encode)` — the derives are metadata */
    const t = this.next();
    const name = this.expectKind("IDENT").value;
    if (this.atOp("<")) this.skipAngle();
    if (this.at("IDENT") && this.peek().value === "derive") {
      this.next();
      if (this.atOp("(")) { let depth = 0, tk; do { tk = this.next(); if (tk.value === "(") depth++; else if (tk.value === ")") depth--; } while (depth > 0 && tk && tk.kind !== "EOF"); }
    }
    this.skipNewlines();
    const fields = [];
    if (this.at("INDENT")) {
      this.next();
      this.skipNewlines();
      while (!this.at("DEDENT") && !this.at("EOF")) {
        /* encapsulation: a field can be private to its type */
        let priv = false;
        if ((this.at("IDENT") || this.at("KW")) && ["private", "pub", "public"].includes(this.peek().value)) {
          priv = this.next().value === "private";
        }
        const f = this.expectKind("IDENT").value;
        this.expectOp(":");
        const type = this.typeText();
        let def = null;
        if (this.eatOp("=")) def = this.expression();
        fields.push({ name: f, def, priv, type });
        this.skipNewlines();
      }
      if (this.at("DEDENT")) this.next();
    }
    return { k: "struct", name, fields, line: t.line, col: t.col };
  }

  enumDecl(isError) {
    const t = this.next();
    const name = this.expectKind("IDENT").value;
    this.skipNewlines();
    const variants = [];
    if (this.at("INDENT")) {
      this.next();
      this.skipNewlines();
      while (!this.at("DEDENT") && !this.at("EOF")) {
        const v = this.expectKind("IDENT").value;
        const fieldNames = [];
        if (this.eatOp("(")) {
          while (!this.atOp(")")) {
            if (this.peek().kind === "IDENT" && this.peek(1).kind === "OP" && (this.peek(1).value === ":" || this.peek(1).value === "=")) {
              fieldNames.push(this.next().value); this.next(); this.typeText();
            } else { this.typeText(); fieldNames.push(`_${fieldNames.length}`); }
            if (!this.eatOp(",")) break;
          }
          this.expectOp(")");
        }
        variants.push({ name: v, fields: fieldNames });
        this.skipNewlines();
      }
      if (this.at("DEDENT")) this.next();
    }
    return { k: "enum", name, variants, line: t.line, col: t.col };
  }

  implDecl() {
    const t = this.next();
    let target = this.expectKind("IDENT").value;
    let trait = null;
    /* `impl Stack` is the shape; `impl Stack<T>` is still accepted */
    if (this.atOp("<")) this.skipAngle();
    /* impl Trait for Type */
    if (this.atKw("for")) {
      this.next();
      trait = target;
      target = this.expectKind("IDENT").value;
      if (this.atOp("<")) this.skipAngle();
    }
    const methods = [];
    this.skipNewlines();
    if (this.at("INDENT")) {
      this.next();
      this.skipNewlines();
      while (!this.at("DEDENT") && !this.at("EOF")) {
        if (this.atKw("fn")) methods.push(this.fnDecl());
        else this.statement();
        this.skipNewlines();
      }
      if (this.at("DEDENT")) this.next();
    }
    return { k: "impl", target, trait, methods, line: t.line, col: t.col };
  }
}

export function parse(src) {
  return new Parser(tokenize(src)).program();
}

/* ------------------------------------------------------------ interpreter */
class Result {
  constructor(ok, value) { this.ok = ok; this.value = value; }
}
const TUPLE = Symbol("tuple");
const STRUCT = Symbol("struct");
const VARIANT = Symbol("variant");
const FN = Symbol("fn");
const CTOR = Symbol("ctor");
const RANGE = Symbol("range");
const BREAK = { signal: "break" };
const CONTINUE = { signal: "continue" };
const PROPAGATE = Symbol("propagate");
/* a return, break or continue met inside an expression travels as an exception
   to the statement that holds the expression, and is a signal again from there */
const FLOW = Symbol("flow");
const tupleOf = (items) => { items[TUPLE] = true; return items; };
const settled = (r) => {
  if (r === BREAK || r === CONTINUE || (r && (r.signal === "return" || r.signal === "break"))) throw { [FLOW]: r };
  return r === undefined ? null : r;
};

/* Orca prints a Float with a decimal point (12.0) and an Int without one, so a
   float value carries a marker through arithmetic instead of losing it. */
class Fl {
  constructor(v) { this.v = v; }
}
const isFl = (v) => v instanceof Fl;
const un = (v) => (v instanceof Fl ? v.v : v);
const flIf = (v, anyFloat) => (anyFloat ? new Fl(v) : v);
/* whole numbers have no size limit: a result past 2^53 is worked out again with
   BigInt, and goes back to a plain number as soon as it fits */
const isWhole = (v) => typeof v === "bigint" || (typeof v === "number" && Number.isInteger(v));
const settle = (b) => (b >= -9007199254740991n && b <= 9007199254740991n ? Number(b) : b);
const wholeOp = (op, a, b) => {
  const x = BigInt(a), y = BigInt(b);
  switch (op) {
    case "+": return settle(x + y);
    case "-": return settle(x - y);
    case "*": return settle(x * y);
    case "**": return settle(x ** y);
    case "%": return settle(x % y);
    case "//": { const q = x / y; return settle(x % y !== 0n && (x < 0n) !== (y < 0n) ? q - 1n : q); }
    default: return null;
  }
};
const isNum = (v) => typeof v === "number" || typeof v === "bigint" || v instanceof Fl;
const numeric = (v) => { const n = un(v); return typeof n === "bigint" ? Number(n) : n; };

/* equality compares values, and values of different kinds are never equal */
export function same(a, b) {
  if (isNum(a) && isNum(b)) { const x = un(a), y = un(b); return x == y; } // eslint-disable-line eqeqeq
  if (a === undefined) a = null;
  if (b === undefined) b = null;
  if (a === null || b === null) return a === b;
  if ((typeof a === "string") !== (typeof b === "string")) return false;
  if (typeof a === "boolean" || typeof b === "boolean") return a === b;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [k, v] of a) if (!b.has(k) || !same(v, b.get(k))) return false;
    return true;
  }
  if (a[STRUCT] && b[STRUCT]) return a.type === b.type && [...a.fields].every(([k, v]) => same(v, b.fields.get(k)));
  return fmt(a) === fmt(b);
}

/* ${value:spec} */
function applySpec(v, spec, text) {
  let s = text;
  if (isNum(v)) {
    const n = un(v);
    const neg = n < 0;
    const abs = neg ? -n : n;
    const t = spec.type;
    if (t === "x") s = BigInt(typeof abs === "bigint" ? abs : Math.trunc(abs)).toString(16);
    else if (t === "X") s = BigInt(typeof abs === "bigint" ? abs : Math.trunc(abs)).toString(16).toUpperCase();
    else if (t === "b") s = BigInt(typeof abs === "bigint" ? abs : Math.trunc(abs)).toString(2);
    else if (t === "o") s = BigInt(typeof abs === "bigint" ? abs : Math.trunc(abs)).toString(8);
    else if (t === "e") s = Number(abs).toExponential(spec.digits === null ? 6 : spec.digits);
    else if (t === "%") s = (Number(abs) * 100).toFixed(spec.digits === null ? 0 : spec.digits) + "%";
    else if (t === "d") s = String(typeof abs === "bigint" ? abs : Math.trunc(abs));
    else if (spec.digits !== null || t === "f") s = Number(abs).toFixed(spec.digits === null ? 6 : spec.digits);
    else s = fmt(v).replace(/^-/, "");
    if (spec.comma) s = s.replace(/^\d+/, (d) => d.replace(/\B(?=(\d{3})+$)/g, ","));
    const sign = neg ? "-" : spec.plus ? "+" : "";
    if (spec.zero && !spec.align) return sign + s.padStart(Math.max(0, spec.width - sign.length), "0");
    s = sign + s;
  } else if (spec.digits !== null) s = [...s].slice(0, spec.digits).join("");
  const gap = spec.width - [...s].length;
  if (gap <= 0) return s;
  const align = spec.align || (isNum(v) ? ">" : "<");
  const left = align === ">" ? gap : align === "^" ? Math.floor(gap / 2) : 0;
  return spec.fill.repeat(left) + s + spec.fill.repeat(gap - left);
}

function cmpValues(a, b) {
  const na = isNum(a), nb = isNum(b);
  if (na && nb) { const x = un(a), y = un(b); return x < y ? -1 : x > y ? 1 : 0; }
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmpValues(a[i], b[i]); if (c) return c; }
    return a.length - b.length;
  }
  if (na !== nb) return na ? -1 : 1;
  return fmt(a).localeCompare(fmt(b));
}

export function fmt(v) {
  if (v instanceof Fl) return Number.isInteger(v.v) ? v.v.toFixed(1) : String(v.v);
  if (v === null || v === undefined) return "none";
  if (v === true) return "true";
  if (v === false) return "false";
  if (typeof v === "number") {
    if (Number.isInteger(v)) return String(v);
    if (Math.abs(v) < 1e16 && Number.isInteger(v)) return v.toFixed(1);
    return String(v);
  }
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return (v[TUPLE] ? "(" : "[") + v.map(fmt).join(", ") + (v[TUPLE] ? ")" : "]");
  if (v instanceof Map) return "{" + [...v.entries()].map(([k, x]) => `${fmt(k)}: ${fmt(x)}`).join(", ") + "}";
  if (v && v[STRUCT]) return v.type + "(" + [...v.fields.entries()].map(([k, x]) => `${k} = ${fmt(x)}`).join(", ") + ")";
  if (v && v[VARIANT]) {
    if (!v.fields.length) return v.parens ? `${v.name}()` : v.name;
    if (v.fields.every((f) => f === null || f === undefined || f === "")) return `${v.name}()`;
    return `${v.name}(${v.fields.map((f) => fmt(f)).join(", ")})`;
  }
  if (v instanceof Result) return v.ok ? `ok(${fmt(v.value)})` : `err(${fmt(v.value)})`;
  if (v instanceof Set) return "{" + [...v].map(fmt).join(", ") + "}";
  if (v && v.__ds) {
    if (v.items) return `${v.__ds}([${v.items.map(fmt).join(", ")}])`;
    if (v.__ds === "Tree") return `Tree(${treeSize(v.root)} nodes)`;
    if (v.__ds === "Graph") return `Graph(${v.adj.size} nodes, ${v.edges} edges)`;
  }
  if (v && v[FN]) return `<fn ${v.name}>`;
  if (v && v[RANGE]) return `${v.lo}${v.inclusive ? ".." : "..<"}${v.hi}`;
  if (Array.isArray(v)) return "(" + v.map(fmt).join(", ") + ")";
  return String(v);
}

/* what `say` prints: a struct with its own to_string speaks for itself */
let SHOW = null;
const show = (v) => {
  if (SHOW && v && typeof v === "object") {
    if (v[STRUCT]) { const own = SHOW(v); if (own !== null) return own; }
    if (Array.isArray(v) && v.some((x) => x && typeof x === "object")) return (v[TUPLE] ? "(" : "[") + v.map(show).join(", ") + (v[TUPLE] ? ")" : "]");
  }
  return fmt(v);
};

class Env {
  constructor(parent = null) { this.vars = new Map(); this.consts = new Set(); this.parent = parent; this.defers = []; }
  has(n) { return this.vars.has(n) || (this.parent ? this.parent.has(n) : false); }
  get(n, line, col) {
    let e = this;
    while (e) { const v = e.vars.get(n); if (v !== undefined) return v; e = e.parent; }
    const err = new OrcaError("E1301", `"${n}" is not defined`, line, col);
    err.len = String(n).length;
    err.suggestion = closestName(n, this);
    throw err;
  }
  define(n, v) { this.vars.set(n, v); }
  defineConst(n, v) { this.vars.set(n, v); this.consts.add(n); }
  isConst(n) {
    let e = this;
    while (e) { if (e.vars.has(n)) return e.consts.has(n); e = e.parent; }
    return false;
  }
  assign(n, v, line, col) {
    let e = this;
    while (e) {
      if (e.vars.has(n)) {
        if (e.consts.has(n)) {
          const err = new OrcaError("E1302", `"${n}" is a const, so it cannot be assigned again`, line, col);
          err.len = String(n).length;
          throw err;
        }
        e.vars.set(n, v);
        return;
      }
      e = e.parent;
    }
    const err = new OrcaError("E1301", `"${n}" is not defined; declare it with let`, line, col);
    err.len = String(n).length;
    err.suggestion = closestName(n, this);
    throw err;
  }
}

/* one method table per run, shared by the statement executor and method calls */
const METHOD_TABLE = new Map();
const CALL_OWNER = [];
const CALL_MUT = [];
const PRIVATE_FIELDS = new Map();
const TESTS = [];
const TRAIT_IMPLS = new Map();
const TRAITS = new Map();

export function run(src, opts = {}) {
  const out = [];
  let steps = 0;
  const limit = opts.maxSteps || 4e6;
  const tick = () => { if (++steps > limit) throw new OrcaError("E9001", "the program ran too long", 0); };

  /* a session keeps one set of globals, one memory file system and one db
     across calls, which is what a REPL needs; a plain run gets fresh ones */
  const session = opts.session || null;
  const globals = (session && session.globals) || new Env();
  let lastValue;
  let lastWasExpr = false;
  /* An in-memory stand-in for the file system: the page has no disk, but the
     lessons' shape (write, append, read, missing file) still holds. */
  const MEMFS = (session && session.memfs) || new Map();
  const fromJson = (v) => {
    if (Array.isArray(v)) return v.map(fromJson);
    if (v && typeof v === "object") { const m = new Map(); for (const [k, x] of Object.entries(v)) m.set(k, fromJson(x)); return m; }
    return v;
  };
  const toJson = (v) => {
    if (v instanceof Map) { const o = {}; for (const [k, x] of v) o[k] = toJson(x); return o; }
    if (Array.isArray(v)) return v.map(toJson);
    if (v && v[STRUCT]) { const o = {}; for (const [k, x] of v.fields) o[k] = toJson(x); return o; }
    if (v instanceof Fl) return v.v;
    return v;
  };

  /* ---- std.json helpers: paths, deep merge, deep copy, JSON type names ---- */
  const jsonClone = (v) => {
    if (v instanceof Map) { const m = new Map(); for (const [k, x] of v) m.set(k, jsonClone(x)); return m; }
    if (Array.isArray(v)) return v.map(jsonClone);
    return v;
  };
  const jsonTypeOf = (v) => {
    if (v === null || v === undefined) return "none";
    if (typeof v === "boolean") return "bool";
    if (typeof v === "number" || v instanceof Fl) return "number";
    if (typeof v === "string") return "string";
    if (Array.isArray(v)) return "array";
    if (v instanceof Map) return "object";
    if (v && typeof v === "object") return "object";
    return "unknown";
  };
  /* `json.parse` answers a Result, and the next call reads the value it holds:
     ok(...) opens up, and err(...) says what went wrong instead of going quiet. */
  const jsonValue = (v, what) => {
    if (v instanceof Result) {
      if (!v.ok) throw new OrcaError("E9003", `${what} got err(${fmt(v.value)})`, 0);
      return v.value;
    }
    return v;
  };
  const jsonPathGet = (value, path) => {
    const raw = path === null || path === undefined ? "" : String(path);
    let cur = jsonValue(value, "json.get");
    if (raw === "") return cur;
    for (const seg of raw.split(".")) {
      if (cur instanceof Map) {
        if (cur.has(seg)) { cur = cur.get(seg); continue; }
        let hit = false;
        for (const [k, x] of cur) if (fmt(k) === seg) { cur = x; hit = true; break; }
        if (!hit) return null;
      } else if (Array.isArray(cur)) {
        const i = Number(seg);
        if (!Number.isInteger(i) || i < 0 || i >= cur.length) return null;
        cur = cur[i];
      } else if (cur && cur[STRUCT]) {
        if (!cur.fields.has(seg)) return null;
        cur = cur.fields.get(seg);
      } else return null;
    }
    return cur === undefined ? null : cur;
  };
  const jsonMerge = (base, extra) => {
    const out2 = new Map();
    for (const [k, v] of (base instanceof Map ? base : new Map())) out2.set(k, jsonClone(v));
    for (const [k, v] of (extra instanceof Map ? extra : new Map())) {
      const prev = out2.get(k);
      out2.set(k, prev instanceof Map && v instanceof Map ? jsonMerge(prev, v) : jsonClone(v));
    }
    return out2;
  };

  /* ---- std.time: one value type for a moment, with or without a zone ----
     A DateTime is a plain object holding epoch milliseconds and an optional
     IANA zone name, plus the two methods the book already calls on it
     (`dt.format(f)`, `dt.in_zone(z)`). */
  const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];
  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const dtMsOf = (v) => {
    if (v instanceof Result) {
      if (!v.ok) throw new OrcaError("E9003", `expected a DateTime, got err(${fmt(v.value)})`, 0);
      return dtMsOf(v.value);
    }
    if (v && typeof v === "object" && typeof v.__dt === "number") return v.__dt;
    if (v instanceof Fl) return Math.trunc(v.v);
    if (typeof v === "number") return Math.trunc(v);
    if (typeof v === "string" && v.trim() !== "") return Math.trunc(Number(v));
    return NaN;
  };
  const dtZoneOf = (v) => (v && typeof v === "object" && v.__zone ? String(v.__zone) : null);

  const dtPartsAt = (ms, zone) => {
    if (zone) {
      let fmt2;
      try {
        fmt2 = new Intl.DateTimeFormat("en-US", {
          timeZone: zone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short",
        });
      } catch (e) { throw new OrcaError("E9003", `unknown time zone: ${zone}`, 0); }
      const got = {};
      for (const part of fmt2.formatToParts(new Date(ms))) got[part.type] = part.value;
      const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(got.weekday);
      return {
        year: Number(got.year), month: Number(got.month), day: Number(got.day),
        hour: Number(got.hour) % 24, minute: Number(got.minute), second: Number(got.second),
        weekday: wd < 0 ? 0 : wd, ms: ((ms % 1000) + 1000) % 1000,
      };
    }
    const d = new Date(ms);
    return {
      year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(),
      minute: d.getMinutes(), second: d.getSeconds(), weekday: d.getDay(), ms: d.getMilliseconds(),
    };
  };

  const dtOffsetMinutes = (ms, zone) => {
    if (!zone) return -new Date(ms).getTimezoneOffset();
    const p = dtPartsAt(ms, zone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
  };

  const dtFormat = (dt, pattern) => {
    const ms = dtMsOf(dt);
    if (!Number.isFinite(ms)) throw new OrcaError("E9003", "not a time value", 0);
    const zone = dtZoneOf(dt);
    const p = dtPartsAt(ms, zone);
    let tpl = pattern === undefined || pattern === null ? "%Y-%m-%d %H:%M:%S" : String(pattern);
    /* the letters most languages use work too: yyyy-MM-dd HH:mm:ss */
    if (!tpl.includes("%")) {
      const LONG = { yyyy: "%Y", yy: "%y", MMMM: "%B", MMM: "%b", MM: "%m", dd: "%d", HH: "%H", mm: "%M", ss: "%S", EEEE: "%A", EEE: "%a" };
      tpl = tpl.replace(/yyyy|yy|MMMM|MMM|MM|dd|HH|mm|ss|EEEE|EEE/g, (m) => LONG[m]);
    }
    const off = dtOffsetMinutes(ms, zone);
    const pad = (n, w) => String(Math.abs(Math.trunc(n))).padStart(w, "0");
    const ymd = `${String(p.year).padStart(4, "0")}-${pad(p.month, 2)}-${pad(p.day, 2)}`;
    const hms = `${pad(p.hour, 2)}:${pad(p.minute, 2)}:${pad(p.second, 2)}`;
    return tpl.replace(/%([YymdHMSFTAaBbz%])/g, (whole, c) => {
      switch (c) {
        case "Y": return String(p.year).padStart(4, "0");
        case "y": return pad(p.year % 100, 2);
        case "m": return pad(p.month, 2);
        case "d": return pad(p.day, 2);
        case "H": return pad(p.hour, 2);
        case "M": return pad(p.minute, 2);
        case "S": return pad(p.second, 2);
        case "F": return ymd;
        case "T": return hms;
        case "A": return DAY_NAMES[p.weekday];
        case "a": return DAY_NAMES[p.weekday].slice(0, 3);
        case "B": return MONTH_NAMES[p.month - 1];
        case "b": return MONTH_NAMES[p.month - 1].slice(0, 3);
        case "z": return (off < 0 ? "-" : "+") + pad(Math.floor(Math.abs(off) / 60), 2) + pad(Math.abs(off) % 60, 2);
        case "%": return "%";
        default: return whole;
      }
    });
  };

  const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const daysInMonth = (y, m) => {
    if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
      throw new OrcaError("E9003", `not a month: ${m}`, 0);
    }
    if (m === 2) return isLeapYear(y) ? 29 : 28;
    return [4, 6, 9, 11].includes(m) ? 30 : 31;
  };

  const dtMake = (ms, zone) => {
    const at = Math.trunc(Number(ms) || 0);
    const z = zone === undefined || zone === null ? null : String(zone);
    const dt = { __dt: at, __zone: z };
    dt.format = (f) => dtFormat(dt, f);
    dt.in_zone = (zone2) => dtMake(at, zone2);
    dt.toString = () => dtFormat(dt, null);
    return dt;
  };

  const dtParse = (text, pattern) => {
    const tpl = pattern === undefined || pattern === null ? "%Y-%m-%d" : String(pattern);
    const src = String(text === undefined || text === null ? "" : text).trim();
    let rx = "^";
    const order = [];
    for (let i = 0; i < tpl.length; i++) {
      const ch = tpl[i];
      if (ch !== "%") { rx += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); continue; }
      const c = tpl[++i];
      if (c === undefined || c === "%") { rx += c === "%" ? "%" : ""; continue; }
      if (c === "F") { order.push("Y", "m", "d"); rx += "(\\d{4})-(\\d{1,2})-(\\d{1,2})"; continue; }
      if (c === "T") { order.push("H", "M", "S"); rx += "(\\d{1,2}):(\\d{1,2}):(\\d{1,2})"; continue; }
      if (!"YymdHMS".includes(c)) { rx += ".*?"; continue; }
      order.push(c);
      rx += c === "Y" ? "(\\d{4})" : c === "y" ? "(\\d{2})" : "(\\d{1,2})";
    }
    rx += "$";
    let m = null;
    try { m = new RegExp(rx).exec(src); } catch { m = null; }
    if (!m) return new Result(false, `invalid date: ${src}`);
    const got = { Y: 1970, y: 70, m: 1, d: 1, H: 0, M: 0, S: 0 };
    order.forEach((tok, i) => { got[tok] = Number(m[i + 1]); });
    const seen = new Set(order);
    const year = seen.has("Y") ? got.Y : seen.has("y") ? 2000 + got.y : 1970;
    const month = got.m, day = got.d;
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month) ||
        got.H > 23 || got.M > 59 || got.S > 59) {
      return new Result(false, `invalid date: ${src}`);
    }
    return new Result(true, dtMake(new Date(year, month - 1, day, got.H, got.M, got.S, 0).getTime(), null));
  };

  /* ---- std.regex: a thin, honest layer over the host's regular expressions ---- */
  const RX_FLAGS = /^[gimsuy]*$/;
  const rxFlags = (flags, forceGlobal) => {
    const raw = flags === undefined || flags === null ? "" : String(flags);
    if (!RX_FLAGS.test(raw)) throw new OrcaError("E9003", `unsupported regex flags: ${raw}`, 0);
    return forceGlobal && !raw.includes("g") ? raw + "g" : raw;
  };
  const rxMake = (pattern, flags, forceGlobal) => {
    try { return new RegExp(String(pattern), rxFlags(flags, forceGlobal)); }
    catch (e) { throw new OrcaError("E9003", `invalid pattern: ${pattern}`, 0); }
  };

  /* ---- bytes, base64 and the text side of std.crypto ---- */
  const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const utf8Bytes = (text) => {
    const str = String(text === undefined || text === null ? "" : text);
    if (typeof TextEncoder === "undefined") throw new OrcaError("E9002", "this host cannot encode UTF-8", 0);
    return [...new TextEncoder().encode(str)];
  };
  const utf8Text = (bytes) => {
    const list = Array.isArray(bytes) ? bytes : [...String(bytes === undefined || bytes === null ? "" : bytes)].map((c) => c.charCodeAt(0));
    if (typeof TextDecoder === "undefined") throw new OrcaError("E9002", "this host cannot decode UTF-8", 0);
    return new TextDecoder().decode(new Uint8Array(list.map((b) => Number(b) & 255)));
  };
  const hexOf = (bytes) => (Array.isArray(bytes) ? bytes : []).map((b) => (Number(b) & 255).toString(16).padStart(2, "0")).join("");
  const b64Encode = (bytes, url) => {
    const list = (Array.isArray(bytes) ? bytes : []).map((b) => Number(b) & 255);
    let text = "";
    for (let i = 0; i < list.length; i += 3) {
      const b0 = list[i], b1 = list[i + 1], b2 = list[i + 2];
      text += B64_ALPHABET[b0 >> 2];
      text += B64_ALPHABET[((b0 & 3) << 4) | ((b1 === undefined ? 0 : b1) >> 4)];
      text += i + 1 < list.length ? B64_ALPHABET[((b1 & 15) << 2) | ((b2 === undefined ? 0 : b2) >> 6)] : "=";
      text += i + 2 < list.length ? B64_ALPHABET[b2 & 63] : "=";
    }
    return url ? text.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : text;
  };
  const b64Decode = (text, url) => {
    let raw = String(text === undefined || text === null ? "" : text).replace(/\s+/g, "");
    if (url || /[-_]/.test(raw)) raw = raw.replace(/-/g, "+").replace(/_/g, "/");
    raw = raw.replace(/=+$/, "");
    if (!/^[A-Za-z0-9+/]*$/.test(raw) || raw.length % 4 === 1) return new Result(false, "invalid base64");
    const bytes = [];
    let buffer = 0, bits = 0;
    for (const ch of raw) {
      const v = B64_ALPHABET.indexOf(ch);
      if (v < 0) return new Result(false, "invalid base64");
      buffer = (buffer << 6) | v;
      bits += 6;
      if (bits >= 8) { bits -= 8; bytes.push((buffer >> bits) & 255); }
    }
    return new Result(true, bytes);
  };

  /* ---- std.uuid and std.csv ---- */
  const hexByte = (b) => (Number(b) & 255).toString(16).padStart(2, "0");
  const uuidFormat = (bytes) => {
    const h = bytes.map(hexByte).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  };
  const uuidV4 = () => {
    const b = randomBytes(16);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    return uuidFormat(b);
  };
  const uuidV7 = () => {
    const ms = Date.now();
    const b = randomBytes(16);
    b[0] = Math.floor(ms / 1099511627776) & 255;
    b[1] = Math.floor(ms / 4294967296) & 255;
    b[2] = Math.floor(ms / 16777216) & 255;
    b[3] = Math.floor(ms / 65536) & 255;
    b[4] = Math.floor(ms / 256) & 255;
    b[5] = ms & 255;
    b[6] = (b[6] & 0x0f) | 0x70;
    b[8] = (b[8] & 0x3f) | 0x80;
    return uuidFormat(b);
  };
  const uuidVersion = (text) => {
    const raw = String(text === undefined || text === null ? "" : text).trim().toLowerCase();
    if (raw === "00000000-0000-0000-0000-000000000000") return 0;
    const m = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})$/.exec(raw);
    if (!m) return -1;
    if (!"89ab".includes(m[4][0])) return -1;
    return parseInt(m[3][0], 16);
  };

  const csvParse = (text) => {
    const src = String(text === undefined || text === null ? "" : text);
    const rows = [];
    if (src === "") return rows;
    let row = [], field = "", i = 0, quoted = false;
    while (i < src.length) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
          quoted = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === "") { quoted = true; i++; continue; }
      if (ch === ",") { row.push(field); field = ""; i++; continue; }
      if (ch === "\r") { i++; continue; }
      if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      field += ch; i++;
    }
    if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
    return rows;
  };
  const csvField = (v) => {
    const s = v === null || v === undefined ? "" : fmt(v);
    return /[",\n\r]/.test(s) ? '"' + s.split('"').join('""') + '"' : s;
  };
  const csvLine = (fields) => (Array.isArray(fields) ? fields : []).map(csvField).join(",");

  /* ---- std.env and std.path ---- */
  const hostEnv = () => {
    if (typeof process === "undefined" || !process || !process.env) return null;
    return process.env;
  };
  const envGet = (name) => {
    const key = String(name === undefined || name === null ? "" : name);
    if (key === "") return null;
    const host = hostEnv();
    if (!host) return null;
    const v = host[key];
    return typeof v === "string" ? v : null;
  };
  const pathNormalize = (p) => {
    const raw = String(p === undefined || p === null ? "" : p);
    const abs = raw.startsWith("/");
    const kept = [];
    for (const part of raw.split("/")) {
      if (part === "" || part === ".") continue;
      if (part === "..") {
        if (kept.length && kept[kept.length - 1] !== "..") kept.pop();
        else if (!abs) kept.push("..");
        continue;
      }
      kept.push(part);
    }
    const joined = kept.join("/");
    if (abs) return "/" + joined;
    return joined === "" ? "." : joined;
  };
  const pathBase = (p) => {
    const norm = pathNormalize(p);
    if (norm === "/" || norm === ".") return norm === "/" ? "" : ".";
    const at = norm.lastIndexOf("/");
    return at < 0 ? norm : norm.slice(at + 1);
  };
  const pathDir = (p) => {
    const norm = pathNormalize(p);
    const at = norm.lastIndexOf("/");
    if (at < 0) return ".";
    if (at === 0) return "/";
    return norm.slice(0, at);
  };
  const pathExt = (p) => {
    const base = pathBase(p);
    const at = base.lastIndexOf(".");
    return at <= 0 ? "" : base.slice(at);
  };
  const structs = new Map();
  METHOD_TABLE.clear();
  TRAIT_IMPLS.clear();
  TRAITS.clear();
  CALL_OWNER.length = 0;
  CALL_MUT.length = 0;
  PRIVATE_FIELDS.clear();
  TESTS.length = 0;


  /* ---------------- standard library: data structures ---------------- */
  const DS = {};
  const mk = (kind, extra) => Object.assign({ __ds: kind }, extra || {});

  DS.Stack = {
    make: () => mk("Stack", { items: [] }),
    methods: {
      push: (o, v) => { o.items.push(v); return o; },
      pop: (o) => (o.items.length ? o.items.pop() : null),
      peek: (o) => (o.items.length ? o.items[o.items.length - 1] : null),
      is_empty: (o) => o.items.length === 0,
      len: (o) => o.items.length,
      to_list: (o) => [...o.items],
      clear: (o) => { o.items.length = 0; return o; },
    },
  };

  DS.Queue = {
    make: () => mk("Queue", { items: [] }),
    methods: {
      enqueue: (o, v) => { o.items.push(v); return o; },
      dequeue: (o) => (o.items.length ? o.items.shift() : null),
      peek_front: (o) => (o.items.length ? o.items[0] : null),
      peek_back: (o) => (o.items.length ? o.items[o.items.length - 1] : null),
      is_empty: (o) => o.items.length === 0,
      len: (o) => o.items.length,
      to_list: (o) => [...o.items],
      clear: (o) => { o.items.length = 0; return o; },
    },
  };

  DS.Deque = {
    make: () => mk("Deque", { items: [] }),
    methods: {
      push_front: (o, v) => { o.items.unshift(v); return o; },
      push_back: (o, v) => { o.items.push(v); return o; },
      pop_front: (o) => (o.items.length ? o.items.shift() : null),
      pop_back: (o) => (o.items.length ? o.items.pop() : null),
      peek_front: (o) => (o.items.length ? o.items[0] : null),
      peek_back: (o) => (o.items.length ? o.items[o.items.length - 1] : null),
      is_empty: (o) => o.items.length === 0,
      len: (o) => o.items.length,
      to_list: (o) => [...o.items],
    },
  };

  /* a binary heap keeps its order in the array: parent i, children 2i+1 and 2i+2 */
  const heapMake = (kind, better) => ({
    make: () => mk(kind, { items: [], better }),
    methods: {
      push: (o, v) => {
        o.items.push(v);
        let i = o.items.length - 1;
        while (i > 0) {
          const parent = (i - 1) >> 1;
          if (!o.better(o.items[i], o.items[parent])) break;
          [o.items[i], o.items[parent]] = [o.items[parent], o.items[i]];
          i = parent;
        }
        return o;
      },
      pop: (o) => {
        if (!o.items.length) return null;
        const top = o.items[0];
        const last = o.items.pop();
        if (o.items.length) {
          o.items[0] = last;
          let i = 0;
          for (;;) {
            const l = 2 * i + 1, r = l + 1;
            let best = i;
            if (l < o.items.length && o.better(o.items[l], o.items[best])) best = l;
            if (r < o.items.length && o.better(o.items[r], o.items[best])) best = r;
            if (best === i) break;
            [o.items[i], o.items[best]] = [o.items[best], o.items[i]];
            i = best;
          }
        }
        return top;
      },
      peek: (o) => (o.items.length ? o.items[0] : null),
      is_empty: (o) => o.items.length === 0,
      len: (o) => o.items.length,
      to_list: (o) => [...o.items],
    },
  });
  const cmpNum = (a, b) => {
    const x = a instanceof Fl ? a.v : Number(a), y = b instanceof Fl ? b.v : Number(b);
    return x < y;
  };
  DS.MinHeap = heapMake("MinHeap", cmpNum);
  DS.MaxHeap = heapMake("MaxHeap", (a, b) => cmpNum(b, a));

  /* a binary search tree: values on the left are smaller, on the right bigger */
  const treeNode = (v) => ({ v, l: null, r: null });
  const treeInsert = (node, v) => {
    if (!node) return treeNode(v);
    if (v < node.v) node.l = treeInsert(node.l, v);
    else if (v > node.v) node.r = treeInsert(node.r, v);
    return node;
  };
  const treeHas = (node, v) => (!node ? false : v === node.v ? true : v < node.v ? treeHas(node.l, v) : treeHas(node.r, v));
  const treeMin = (node) => (node.l ? treeMin(node.l) : node);
  const treeRemove = (node, v) => {
    if (!node) return null;
    if (v < node.v) { node.l = treeRemove(node.l, v); return node; }
    if (v > node.v) { node.r = treeRemove(node.r, v); return node; }
    if (!node.l) return node.r;
    if (!node.r) return node.l;
    const next = treeMin(node.r);
    node.v = next.v;
    node.r = treeRemove(node.r, next.v);
    return node;
  };
  const treeWalk = (node, order, acc) => {
    if (!node) return acc;
    if (order === "pre") acc.push(node.v);
    treeWalk(node.l, order, acc);
    if (order === "in") acc.push(node.v);
    treeWalk(node.r, order, acc);
    if (order === "post") acc.push(node.v);
    return acc;
  };
  const treeHeight = (node) => (node ? 1 + Math.max(treeHeight(node.l), treeHeight(node.r)) : 0);
  const treeSize = (node) => (node ? 1 + treeSize(node.l) + treeSize(node.r) : 0);

  DS.Tree = {
    make: () => mk("Tree", { root: null }),
    methods: {
      insert: (o, v) => { o.root = treeInsert(o.root, v); return o; },
      contains: (o, v) => treeHas(o.root, v),
      remove: (o, v) => { o.root = treeRemove(o.root, v); return o; },
      in_order: (o) => treeWalk(o.root, "in", []),
      pre_order: (o) => treeWalk(o.root, "pre", []),
      post_order: (o) => treeWalk(o.root, "post", []),
      height: (o) => treeHeight(o.root),
      len: (o) => treeSize(o.root),
      is_empty: (o) => !o.root,
      min: (o) => (o.root ? treeMin(o.root).v : null),
    },
  };

  DS.Graph = {
    make: () => mk("Graph", { adj: new Map(), edges: 0 }),
    methods: {
      add_node: (o, v) => { if (!o.adj.has(v)) o.adj.set(v, []); return o; },
      add_edge: (o, a, b) => {
        if (!o.adj.has(a)) o.adj.set(a, []);
        if (!o.adj.has(b)) o.adj.set(b, []);
        if (!o.adj.get(a).some((x) => fmt(x) === fmt(b))) { o.adj.get(a).push(b); o.edges++; }
        return o;
      },
      neighbors: (o, v) => (o.adj.has(v) ? [...o.adj.get(v)] : []),
      bfs: (o, start) => {
        if (!o.adj.has(start)) return [];
        const seen = new Set([fmt(start)]), order = [start], queue = [start];
        while (queue.length) {
          const cur = queue.shift();
          for (const nx of o.adj.get(cur) || []) {
            const k = fmt(nx);
            if (!seen.has(k)) { seen.add(k); order.push(nx); queue.push(nx); }
          }
        }
        return order;
      },
      dfs: (o, start) => {
        if (!o.adj.has(start)) return [];
        const seen = new Set(), order = [];
        const go = (v) => {
          const k = fmt(v);
          if (seen.has(k)) return;
          seen.add(k); order.push(v);
          for (const nx of o.adj.get(v) || []) go(nx);
        };
        go(start);
        return order;
      },
      has_path: (o, from, to) => o.methods_bfs_has(o, from, to),
      len: (o) => o.adj.size,
      edge_count: (o) => o.edges,
      nodes: (o) => [...o.adj.keys()],
    },
  };
  DS.Graph.methods.has_path = (o, from, to) => {
    if (!o.adj.has(from)) return false;
    const seen = new Set(), queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      if (fmt(cur) === fmt(to)) return true;
      const k = fmt(cur);
      if (seen.has(k)) continue;
      seen.add(k);
      for (const nx of o.adj.get(cur) || []) queue.push(nx);
    }
    return false;
  };

  /* constructors the lessons call: Stack.new(), Tree.new(), ... */
  const DSNS = {
    Stack: { new: () => DS.Stack.make(), from: (xs) => { const o = DS.Stack.make(); for (const x of xs || []) o.items.push(x); return o; } },
    Queue: { new: () => DS.Queue.make(), from: (xs) => { const o = DS.Queue.make(); for (const x of xs || []) o.items.push(x); return o; } },
    Deque: { new: () => DS.Deque.make(), from: (xs) => { const o = DS.Deque.make(); for (const x of xs || []) o.items.push(x); return o; } },
    MinHeap: { new: () => DS.MinHeap.make(), from: (xs) => { const o = DS.MinHeap.make(); for (const x of xs || []) DS.MinHeap.methods.push(o, x); return o; } },
    MaxHeap: { new: () => DS.MaxHeap.make(), from: (xs) => { const o = DS.MaxHeap.make(); for (const x of xs || []) DS.MaxHeap.methods.push(o, x); return o; } },
    Tree: { new: () => DS.Tree.make(), from: (xs) => { const o = DS.Tree.make(); for (const x of xs || []) DS.Tree.methods.insert(o, x); return o; } },
    Graph: { new: () => DS.Graph.make() },
    List: { new: () => [], from: (xs) => [...(xs || [])], of: (...xs) => xs },
    Set: { new: () => new Set(), from: (xs) => new Set(xs || []), of: (...xs) => new Set(xs) },
    Map: { new: () => new Map() },
    Map2: { new: () => new Map() },
  };


  /* SHA-256, the real thing: chapter 11 prints the digest of a byte string */
  function sha256Bytes(input) {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const msg = Array.isArray(input) ? input.slice() : [...String(input)].map((c) => c.charCodeAt(0));
    const bitLen = msg.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
    msg.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
    msg.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    let h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < msg.length; off += 64) {
      const w = new Array(64).fill(0);
      for (let i = 0; i < 16; i++) w[i] = (msg[off + i * 4] << 24) | (msg[off + i * 4 + 1] << 16) | (msg[off + i * 4 + 2] << 8) | msg[off + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch2 = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch2 + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h = [(h[0] + a) >>> 0, (h[1] + b) >>> 0, (h[2] + c) >>> 0, (h[3] + d) >>> 0, (h[4] + e) >>> 0, (h[5] + f) >>> 0, (h[6] + g) >>> 0, (h[7] + hh) >>> 0];
    }
    const out2 = [];
    for (const x of h) out2.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255);
    return out2;
  }

  const bytesOf = (v) => (Array.isArray(v) ? v.map((b) => Number(b) & 255) : [...String(v)].map((c) => c.charCodeAt(0) & 255));

  /* HMAC-SHA256 (RFC 2104) over the digest above: the key is padded or hashed
     to one 64-byte block, then the message is hashed inside and outside it. */
  function hmacSha256Bytes(key, msg) {
    const raw = bytesOf(key === undefined || key === null ? "" : key);
    const k = raw.length > 64 ? sha256Bytes(raw) : raw.slice();
    while (k.length < 64) k.push(0);
    const inner = sha256Bytes([...k.map((b) => b ^ 0x36), ...bytesOf(msg === undefined || msg === null ? "" : msg)]);
    return sha256Bytes([...k.map((b) => b ^ 0x5c), ...inner]);
  }

  /* Random bytes from the platform's secure source: the browser and Node both
     expose crypto.getRandomValues. A run with no secure source fails loudly
     instead of handing back predictable bytes for a key or a token. */
  function randomBytes(n) {
    const len = Math.max(0, Math.trunc(Number(n) || 0));
    const out2 = new Uint8Array(len);
    const web = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    if (!web || typeof web.getRandomValues !== "function") {
      throw new OrcaError("E9002", "crypto.random_bytes needs a secure random source, and this environment has none", 0);
    }
    web.getRandomValues(out2);
    return [...out2];
  }

  /* ---------------- std.db: tables that outlive the program ----------------
     The same calls run in two places: in the browser they go to localStorage,
     on the server they go to the shared store. A row is a plain map, a table
     is a name, and every call returns a Result. */
  const DB_STORE = (session && session.db) || new Map();
  const dbKey = (project, table) => project + "/" + table;
  const dbLoad = (project, table) => {
    const k = dbKey(project, table);
    if (!DB_STORE.has(k)) {
      let rows = [];
      try {
        if (typeof localStorage !== "undefined") {
          const raw = localStorage.getItem("orca.db." + k);
          if (raw) rows = JSON.parse(raw);
        }
      } catch { rows = []; }
      DB_STORE.set(k, rows);
    }
    return DB_STORE.get(k);
  };
  const dbSave = (project, table, rows) => {
    DB_STORE.set(dbKey(project, table), rows);
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem("orca.db." + dbKey(project, table), JSON.stringify(rows));
    } catch { /* a full quota is not a reason to lose the row */ }
  };
  const dbNextId = (rows) => rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
  const dbRowFrom = (v) => {
    if (v instanceof Map) return Object.fromEntries([...v.entries()]);
    if (v && typeof v === "object" && !Array.isArray(v)) return { ...v };
    return null;
  };
  const DB = {
    open: (name) => {
      const project = String(name || "playground");
      return {
        __db: project,
        name: project,
        insert: (table, row) => {
          const r = dbRowFrom(row);
          if (!r) return new Result(false, "insert needs a row");
          const rows = dbLoad(project, String(table));
          const rec = { id: dbNextId(rows), ...r };
          rows.push(rec);
          dbSave(project, String(table), rows);
          return new Result(true, rec.id);
        },
        get: (table, id) => {
          const rows = dbLoad(project, String(table));
          const rec = rows.find((r) => String(r.id) === String(id));
          return new Result(true, rec ? new Map(Object.entries(rec)) : null);
        },
        all: (table, opts) => {
          const rows = dbLoad(project, String(table));
          const o = opts && opts.__named ? opts.values : null;
          const limit = o && o.limit ? Number(o.limit) : rows.length;
          const offset = o && o.offset ? Number(o.offset) : 0;
          return new Result(true, rows.slice(offset, offset + limit).map((r) => new Map(Object.entries(r))));
        },
        where: (table, match) => {
          const want = dbRowFrom(match) || {};
          const rows = dbLoad(project, String(table));
          const hit = rows.filter((r) => Object.entries(want).every(([k, v]) => fmt(r[k]) === fmt(v)));
          return new Result(true, hit.map((r) => new Map(Object.entries(r))));
        },
        update: (table, id, patch) => {
          const p2 = dbRowFrom(patch);
          if (!p2) return new Result(false, "update needs a row");
          const rows = dbLoad(project, String(table));
          const rec = rows.find((r) => String(r.id) === String(id));
          if (!rec) return new Result(false, `no row ${id} in ${table}`);
          Object.assign(rec, p2, { id: rec.id });
          dbSave(project, String(table), rows);
          return new Result(true, rec.id);
        },
        delete: (table, id) => {
          const rows = dbLoad(project, String(table));
          const at = rows.findIndex((r) => String(r.id) === String(id));
          if (at < 0) return new Result(false, `no row ${id} in ${table}`);
          rows.splice(at, 1);
          dbSave(project, String(table), rows);
          return new Result(true, true);
        },
        count: (table) => new Result(true, dbLoad(project, String(table)).length),
        tables: () => {
          const out2 = [];
          for (const k of DB_STORE.keys()) if (k.startsWith(project + "/")) out2.push(k.slice(project.length + 1));
          return out2;
        },
      };
    },
  };


  /* The host side of `extern ... from "js"`: the engine already runs on JS, so
     these are real calls. Everything else is a labelled simulation. */
  const JS_BRIDGE = {
    json_parse: (t) => { try { return new Result(true, JSON.stringify(JSON.parse(String(t)))); } catch (e) { return new Result(false, "invalid JSON"); } },
    json_stringify: (v) => JSON.stringify(toJson ? toJson(v) : v),
    now_ms: () => Date.now(),
    random: () => Math.random(),
    upper: (s) => String(s).toUpperCase(),
    sqrt: (n) => Math.sqrt(un(n)),
  };
  const BRIDGE_LANGS = ["js", "typescript", "python", "go", "rust", "c", "cpp", "csharp", "java", "ruby", "php", "swift", "kotlin", "lua", "dart", "elixir", "r", "julia", "zig", "bash"];
  const BRIDGE = {
    languages: () => [...BRIDGE_LANGS],
    real: () => ["js", "typescript"],
    call: (lang, name, ...args) => {
      const real = lang === "js" || lang === "typescript";
      if (real && JS_BRIDGE[name]) return new Result(true, JS_BRIDGE[name](...args));
      return new Result(true, new Map([
        ["value", `${name}(${args.map(fmt).join(", ")}) from ${lang}`],
        ["lang", String(lang)],
        ["simulated", true],
      ]));
    },
  };

  const STDLIB = {
    fs: {
      write_text: (p, t) => { MEMFS.set(String(p), String(t)); return new Result(true, null); },
      append_text: (p, t) => { MEMFS.set(String(p), (MEMFS.get(String(p)) ?? "") + String(t)); return new Result(true, null); },
      read_text: (p) => MEMFS.has(String(p)) ? new Result(true, MEMFS.get(String(p))) : new Result(false, `no such file: ${p}`),
      exists: (p) => MEMFS.has(String(p)),
      remove: (p) => { MEMFS.delete(String(p)); return new Result(true, null); },
      list: () => [...MEMFS.keys()],
    },
    json: {
      parse: (t) => { try { return new Result(true, fromJson(JSON.parse(String(t)))); } catch { return new Result(false, "invalid JSON"); } },
      stringify: (v) => JSON.stringify(toJson(jsonValue(v, "json.stringify"))),
      encode: (v) => JSON.stringify(toJson(jsonValue(v, "json.encode"))),
      decode: (t) => { try { return new Result(true, fromJson(JSON.parse(String(t)))); } catch { return new Result(false, "decode failed"); } },
      parse_or: (t, fallback) => {
        try { return fromJson(JSON.parse(String(t))); } catch { return fallback === undefined ? null : fallback; }
      },
      pretty: (v, indent) => {
        const n = indent === undefined || indent === null ? 2 : Math.max(0, Math.trunc(Number(un(indent)) || 0));
        return JSON.stringify(toJson(jsonValue(v, "json.pretty")), null, n);
      },
      is_valid: (t) => { try { JSON.parse(String(t)); return true; } catch { return false; } },
      type_of: (v) => jsonTypeOf(jsonValue(v, "json.type_of")),
      get: (v, path) => jsonPathGet(v, path),
      merge: (base, extra) => jsonMerge(jsonValue(base, "json.merge"), jsonValue(extra, "json.merge")),
      clone: (v) => jsonClone(jsonValue(v, "json.clone")),
    },
    regex: {
      is_valid: (pattern, flags) => { try { new RegExp(String(pattern), rxFlags(flags, false)); return true; } catch { return false; } },
      escape: (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      is_match: (text, pattern, flags) => rxMake(pattern, flags, false).test(String(text)),
      count: (text, pattern, flags) => {
        const re = rxMake(pattern, flags, true), s = String(text);
        let n = 0, m;
        while ((m = re.exec(s)) !== null) { n++; if (m[0] === "") re.lastIndex++; }
        return n;
      },
      find: (text, pattern, flags) => {
        const m = rxMake(pattern, flags, false).exec(String(text));
        return m ? m[0] : null;
      },
      find_all: (text, pattern, flags) => {
        const re = rxMake(pattern, flags, true), s = String(text), found = [];
        let m;
        while ((m = re.exec(s)) !== null) { found.push(m[0]); if (m[0] === "") re.lastIndex++; }
        return found;
      },
      find_index: (text, pattern, flags) => {
        const m = rxMake(pattern, flags, false).exec(String(text));
        return m ? m.index : -1;
      },
      groups: (text, pattern, flags) => {
        const m = rxMake(pattern, flags, false).exec(String(text));
        if (!m) return null;
        return [m[0], ...m.slice(1).map((g) => (g === undefined ? null : g))];
      },
      split: (text, pattern, flags) => String(text).split(rxMake(pattern, flags, false)),
      replace: (text, pattern, replacement, flags) => String(text).replace(rxMake(pattern, flags, false), String(replacement)),
      replace_all: (text, pattern, replacement, flags) => String(text).replace(rxMake(pattern, flags, true), String(replacement)),
    },
    uuid: {
      v4: () => uuidV4(),
      v7: () => uuidV7(),
      nil: () => "00000000-0000-0000-0000-000000000000",
      is_valid: (text) => uuidVersion(text) >= 0,
      version: (text) => uuidVersion(text),
    },
    csv: {
      parse: (text) => csvParse(text),
      parse_line: (text) => {
        const rows = csvParse(text);
        return rows.length ? rows[0] : [];
      },
      records: (text) => {
        const rows = csvParse(text);
        if (!rows.length) return [];
        const head = rows[0].map((h) => String(h));
        return rows.slice(1).map((r) => {
          const m = new Map();
          head.forEach((h, i) => m.set(h, i < r.length ? r[i] : ""));
          return m;
        });
      },
      stringify: (rows) => (Array.isArray(rows) ? rows.map(csvLine).join("\n") + (rows.length ? "\n" : "") : ""),
      stringify_line: (fields) => csvLine(fields),
      stringify_records: (rows) => {
        const list = Array.isArray(rows) ? rows.filter((r) => r instanceof Map) : [];
        if (!list.length) return "";
        const head = [...list[0].keys()].map((k) => String(k));
        const lines = [csvLine(head)];
        for (const r of list) lines.push(csvLine(head.map((h) => (r.has(h) ? r.get(h) : ""))));
        return lines.join("\n") + "\n";
      },
    },
    base64: {
      encode: (text) => b64Encode(utf8Bytes(text), false),
      decode: (text) => { const r = b64Decode(text, false); return r.ok ? new Result(true, utf8Text(r.value)) : r; },
      encode_bytes: (bytes) => b64Encode(bytes, false),
      decode_bytes: (text) => b64Decode(text, false),
      url_encode: (text) => b64Encode(utf8Bytes(text), true),
      url_decode: (text) => { const r = b64Decode(text, true); return r.ok ? new Result(true, utf8Text(r.value)) : r; },
    },
    str: {
      format: (tpl, ...a) => { let i = 0; return String(tpl).replace(/\{\}/g, () => fmt(a[i++])); },
      upper: (s) => String(s).toUpperCase(),
      lower: (s) => String(s).toLowerCase(),
      trim: (s) => String(s).trim(),
      split: (s, sep) => String(s).split(sep),
      join: (xs, sep) => xs.map(fmt).join(sep ?? ""),
      contains: (s, t) => String(s).includes(String(t)),
      len: (s) => [...String(s)].length,
      chars: (s) => [...String(s)],
      replace: (s, a, b) => String(s).split(String(a)).join(String(b)),
      starts_with: (s, t) => String(s).startsWith(String(t)),
      ends_with: (s, t) => String(s).endsWith(String(t)),
      pad_start: (s, n, c) => String(s).padStart(Number(n), String(c ?? " ")),
      repeat: (s, n) => String(s).repeat(Number(n)),
    },
    math: {
      abs: (n) => Math.abs(un(n)),
      min: (a, b) => Math.min(un(a), un(b)),
      max: (a, b) => Math.max(un(a), un(b)),
      sqrt: (n) => new Fl(Math.sqrt(un(n))),
      pow: (a, b) => new Fl(Math.pow(un(a), un(b))),
      floor: (n) => Math.floor(un(n)),
      ceil: (n) => Math.ceil(un(n)),
      round: (n) => Math.round(un(n)),
      PI: new Fl(Math.PI),
      E: new Fl(Math.E),
      trunc: (n) => Math.trunc(un(n)),
      sign: (n) => Math.sign(un(n)),
      fract: (n) => new Fl(un(n) - Math.trunc(un(n))),
      clamp: (n, lo, hi) => Math.min(Math.max(Math.trunc(un(n)), Math.trunc(un(lo))), Math.trunc(un(hi))),
      /* the remainder with the sign of the divisor, the way -1 mod 3 is 2 */
      mod: (a, b) => {
        const d = Math.trunc(un(b)), x = Math.trunc(un(a));
        if (d === 0) throw new OrcaError("E9003", "math.mod needs a divisor that is not 0", 0);
        return ((x % d) + d) % d;
      },
      gcd: (a, b) => {
        let x = Math.abs(Math.trunc(un(a))), y = Math.abs(Math.trunc(un(b)));
        while (y) { const t = x % y; x = y; y = t; }
        return x;
      },
      lcm: (a, b) => {
        const x = Math.abs(Math.trunc(un(a))), y = Math.abs(Math.trunc(un(b)));
        if (x === 0 || y === 0) return 0;
        let p = x, q = y;
        while (q) { const t = p % q; p = q; q = t; }
        return (x / p) * y;
      },
      factorial: (n) => {
        const k = Math.trunc(un(n));
        if (k < 0) throw new OrcaError("E9003", "math.factorial needs a number that is not negative", 0);
        if (k > 170) throw new OrcaError("E9003", "math.factorial is too large for a Float past 170", 0);
        let acc = 1;
        for (let i = 2; i <= k; i++) acc *= i;
        return acc;
      },
      is_prime: (n) => {
        const k = Math.trunc(un(n));
        if (k < 2) return false;
        if (k % 2 === 0) return k === 2;
        for (let i = 3; i * i <= k; i += 2) if (k % i === 0) return false;
        return true;
      },
      log: (n) => new Fl(Math.log(un(n))),
      log2: (n) => new Fl(Math.log2(un(n))),
      log10: (n) => new Fl(Math.log10(un(n))),
      exp: (n) => new Fl(Math.exp(un(n))),
      sin: (n) => new Fl(Math.sin(un(n))),
      cos: (n) => new Fl(Math.cos(un(n))),
      tan: (n) => new Fl(Math.tan(un(n))),
      asin: (n) => new Fl(Math.asin(un(n))),
      acos: (n) => new Fl(Math.acos(un(n))),
      atan: (n) => new Fl(Math.atan(un(n))),
      atan2: (y, x) => new Fl(Math.atan2(un(y), un(x))),
      to_radians: (deg) => new Fl(un(deg) * Math.PI / 180),
      to_degrees: (rad) => new Fl(un(rad) * 180 / Math.PI),
      hypot: (a, b) => new Fl(Math.hypot(un(a), un(b))),
      round_to: (n, digits) => {
        const d = Math.trunc(un(digits === undefined ? 0 : digits));
        const f = Math.pow(10, d);
        return new Fl(Math.round(un(n) * f) / f);
      },
    },

    crypto: {
      sha256: (bytes) => sha256Bytes(bytes),
      hex_encode: (bytes) => (Array.isArray(bytes) ? bytes : [...String(bytes)].map((c) => c.charCodeAt(0))).map((b) => (b & 255).toString(16).padStart(2, "0")).join(""),
      random_bytes: (n) => randomBytes(n),
      aes_gcm_encrypt: (key, nonce, plain) => {
        throw new OrcaError("E9002", "aes_gcm_encrypt is not implemented: use a real crypto library", 0);
      },
      aes_gcm_decrypt: (key, nonce, sealed) => {
        throw new OrcaError("E9002", "aes_gcm_decrypt is not implemented: use a real crypto library", 0);
      },
      hmac_sha256: (key, msg) => hmacSha256Bytes(key, msg),
      bytes: (text) => utf8Bytes(text),
      text: (bytes) => utf8Text(bytes),
      hex_decode: (text) => {
        const raw = String(text === undefined || text === null ? "" : text).trim();
        if (!/^([0-9a-fA-F]{2})*$/.test(raw)) return new Result(false, "invalid hex");
        const out2 = [];
        for (let i = 0; i < raw.length; i += 2) out2.push(parseInt(raw.slice(i, i + 2), 16));
        return new Result(true, out2);
      },
      sha256_hex: (text) => hexOf(sha256Bytes(utf8Bytes(text))),
      hmac_sha256_hex: (key, msg) => hexOf(hmacSha256Bytes(utf8Bytes(key), utf8Bytes(msg))),
      random_int: (lo, hi) => {
        let a = Math.trunc(un(lo)), b = Math.trunc(un(hi));
        if (!Number.isFinite(a) || !Number.isFinite(b)) throw new OrcaError("E9003", "random_int needs two numbers", 0);
        if (b < a) { const t = a; a = b; b = t; }
        const span = b - a + 1;
        const ceiling = Math.floor(4294967296 / span) * span;
        let x = 0;
        do {
          const four = randomBytes(4);
          x = ((four[0] << 24) | (four[1] << 16) | (four[2] << 8) | four[3]) >>> 0;
        } while (x >= ceiling);
        return a + (x % span);
      },
      random_hex: (bytes) => {
        const n = bytes === undefined || bytes === null ? 16 : Math.max(0, Math.trunc(un(bytes)));
        return hexOf(randomBytes(n));
      },
      /* compares every byte, so a wrong key does not show where it went wrong */
      equal: (a, b) => {
        const x = utf8Bytes(a), y = utf8Bytes(b);
        if (x.length !== y.length) return false;
        let diff = 0;
        for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
        return diff === 0;
      },
    },

    /* the database module is Apex; `db` stays as its older name so a program
       written before the rename keeps running */
    apex: DB,
    db: DB,
    bridge: BRIDGE,
    http: {
      get: (url) => new Result(true, new Map([["status", 200], ["body", ""], ["url", String(url)]])),
      post: (url, body) => new Result(true, new Map([["status", 200], ["body", ""], ["url", String(url)]])),
      text: (body) => new Map([["status", 200], ["body", String(body)]]),
      json: (body) => new Map([["status", 200], ["body", body]]),
      Server: (opts) => {
        const routes = [];
        return {
          __server: true,
          routes,
          get: (path, handler) => { routes.push(["GET", String(path), handler]); return null; },
          post: (path, handler) => { routes.push(["POST", String(path), handler]); return null; },
          route: (method, path, handler) => { routes.push([String(method), String(path), handler]); return null; },
          run: () => new Result(true, null),
        };
      },
    },
    /* the same seed gives the same numbers, so a program that uses chance can
       still be tested. For keys and passwords use std.crypto instead. */
    random: (() => {
      let state = null;
      const next = () => {
        if (state === null) { const b = randomBytes(4); state = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0; }
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const listOf = (xs, what) => { if (!Array.isArray(xs)) throw new OrcaError("E9003", `random.${what} needs a list`, 0); return xs; };
      const shuffled = (xs) => { const o = [...xs]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
      return {
        seed: (n) => { state = Math.trunc(numeric(n)) >>> 0; return null; },
        int: (lo, hi) => {
          let a = Math.trunc(numeric(lo)), b = Math.trunc(numeric(hi));
          if (!Number.isFinite(a) || !Number.isFinite(b)) throw new OrcaError("E9003", "random.int needs two numbers", 0);
          if (b < a) [a, b] = [b, a];
          return a + Math.floor(next() * (b - a + 1));
        },
        float: () => new Fl(next()),
        bool: () => next() < 0.5,
        pick: (xs) => (listOf(xs, "pick").length ? xs[Math.floor(next() * xs.length)] : null),
        shuffle: (xs) => shuffled(listOf(xs, "shuffle")),
        sample: (xs, n) => shuffled(listOf(xs, "sample")).slice(0, Math.max(0, Math.trunc(numeric(n)))),
      };
    })(),
    stats: (() => {
      const nums = (xs, what) => {
        if (!Array.isArray(xs) || !xs.length || !xs.every(isNum)) throw new OrcaError("E9003", `stats.${what} needs a list of numbers that is not empty`, 0);
        return xs.map(numeric);
      };
      const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
      const spread = (v, n) => { const m = mean(v); return v.reduce((a, b) => a + (b - m) ** 2, 0) / n; };
      const at = (v, p) => { const o = [...v].sort((a, b) => a - b); const k = (o.length - 1) * p; const lo = Math.floor(k), hi = Math.ceil(k); return o[lo] + (o[hi] - o[lo]) * (k - lo); };
      return {
        mean: (xs) => new Fl(mean(nums(xs, "mean"))),
        median: (xs) => new Fl(at(nums(xs, "median"), 0.5)),
        mode: (xs) => { const m = new Map(); for (const x of xs || []) { const k = fmt(x); m.set(k, [(m.get(k) || [0])[0] + 1, x]); } let best = null, n = 0; for (const [c, x] of m.values()) if (c > n) { n = c; best = x; } return best; },
        /* of the whole group (n), and of a sample taken from it (n - 1) */
        variance: (xs) => { const v = nums(xs, "variance"); return new Fl(spread(v, v.length)); },
        stdev: (xs) => { const v = nums(xs, "stdev"); return new Fl(Math.sqrt(spread(v, v.length))); },
        sample_stdev: (xs) => { const v = nums(xs, "sample_stdev"); if (v.length < 2) throw new OrcaError("E9003", "stats.sample_stdev needs two numbers or more", 0); return new Fl(Math.sqrt(spread(v, v.length - 1))); },
        percentile: (xs, p) => { const k = numeric(p); if (!(k >= 0 && k <= 100)) throw new OrcaError("E9003", "a percentile is between 0 and 100", 0); return new Fl(at(nums(xs, "percentile"), k / 100)); },
        range: (xs) => { const v = nums(xs, "range"); const w = Math.max(...v) - Math.min(...v); return xs.some(isFl) ? new Fl(w) : w; },
        histogram: (xs, bins) => {
          const v = nums(xs, "histogram"), n = Math.max(1, Math.trunc(numeric(bins ?? 5)));
          const lo = Math.min(...v), hi = Math.max(...v), w = (hi - lo) / n || 1;
          const count = new Array(n).fill(0);
          for (const x of v) count[Math.min(n - 1, Math.floor((x - lo) / w))]++;
          return count;
        },
      };
    })(),
    table: {
      /* rows as lists with a header row, or as maps whose keys are the header */
      show: (rows, header) => {
        const list = Array.isArray(rows) ? rows : [];
        const fieldsOf = (x) => (x instanceof Map ? x : x && x[STRUCT] ? x.fields : null);
        let head = Array.isArray(header) ? header.map(fmt) : null;
        if (!head && list.length && fieldsOf(list[0])) head = [...fieldsOf(list[0]).keys()].map(String);
        const cells = list.map((x) => { const f = fieldsOf(x); return f ? (head || []).map((h) => fmt(f.get(h) ?? null)) : (Array.isArray(x) ? x : [x]).map(fmt); });
        const all = head ? [head, ...cells] : cells;
        const n = all.reduce((a, x) => Math.max(a, x.length), 0);
        const w = Array.from({ length: n }, (_, i) => Math.max(0, ...all.map((x) => [...(x[i] || "")].length)));
        const right = Array.from({ length: n }, (_, i) => cells.length > 0 && cells.every((x) => /^-?\d[\d,]*(\.\d+)?%?$/.test(x[i] || "")));
        const row = (x) => w.map((k, i) => { const t = x[i] || "", gap = " ".repeat(k - [...t].length); return right[i] ? gap + t : t + gap; }).join("  ").replace(/\s+$/, "");
        const lines = cells.map(row);
        if (head) lines.unshift(row(head), w.map((k) => "-".repeat(k)).join("  "));
        return lines.join("\n");
      },
    },
    CancelToken: {
      timeout: () => new Map([["cancelled", false], ["check", () => null]]),
      new: () => new Map([["cancelled", false], ["check", () => null]]),
    },
    Task: {
      sleep: () => null,
      yield: () => null,
      spawn: (fn) => callFunction(fn, [], [], 0),
      await: (v) => v,
    },
    env: {
      args: () => (typeof process !== "undefined" && Array.isArray(process.argv) ? process.argv.slice(2) : []),
      var: (name) => envGet(name),
      get: (name) => envGet(name),
      get_or: (name, fallback) => {
        const v = envGet(name);
        return v === null ? String(fallback === undefined || fallback === null ? "" : fallback) : v;
      },
      has: (name) => envGet(name) !== null,
    },
    path: {
      join: (parts) => {
        const list = Array.isArray(parts) ? parts : [];
        return pathNormalize(list.map((p) => String(p === undefined || p === null ? "" : p)).join("/"));
      },
      normalize: (p) => pathNormalize(p),
      basename: (p) => pathBase(p),
      dirname: (p) => pathDir(p),
      extname: (p) => pathExt(p),
      stem: (p) => {
        const base = pathBase(p);
        const ext = pathExt(p);
        return ext === "" ? base : base.slice(0, base.length - ext.length);
      },
      is_absolute: (p) => String(p === undefined || p === null ? "" : p).startsWith("/"),
      split: (p) => {
        const norm = pathNormalize(p);
        if (norm === "." || norm === "/") return [];
        return norm.split("/").filter((part) => part !== "");
      },
    },
    log: {
      info: (msg, opts) => { out.push(`INFO ${msg}${fieldsText(opts)}`); return null; },
      warn: (msg, opts) => { out.push(`WARN ${msg}${fieldsText(opts)}`); return null; },
      error: (msg, opts) => { out.push(`ERROR ${msg}${fieldsText(opts)}`); return null; },
      debug: (msg, opts) => { out.push(`DEBUG ${msg}${fieldsText(opts)}`); return null; },
    },
    time: {
      instant: () => {
        const span = (ms) => ({ ms: () => Math.trunc(ms), seconds: () => new Fl(ms / 1000) });
        const make = (t0) => ({ at: t0, ms: () => t0, since: (o) => span(t0 - o.at), elapsed: () => span(Date.now() - t0) });
        return make(Date.now());
      },
      now: () => dtMake(Date.now(), null),
      sleep: () => null,
      unix_ms: () => Date.now(),
      unix: () => Math.floor(Date.now() / 1000),
      from_unix_ms: (ms) => dtMake(dtMsOf(ms), null),
      from_unix: (sec) => dtMake(dtMsOf(sec) * 1000, null),
      parse: (text, format) => dtParse(text, format),
      format: (dt, pattern) => dtFormat(dt, pattern),
      parts: (dt) => {
        const ms = dtMsOf(dt);
        if (!Number.isFinite(ms)) throw new OrcaError("E9003", "not a time value", 0);
        const p = dtPartsAt(ms, dtZoneOf(dt));
        return new Map([["year", p.year], ["month", p.month], ["day", p.day], ["hour", p.hour],
          ["minute", p.minute], ["second", p.second], ["weekday", p.weekday], ["ms", p.ms]]);
      },
      add_ms: (dt, ms) => dtMake(dtMsOf(dt) + dtMsOf(ms), dtZoneOf(dt)),
      add_days: (dt, days) => dtMake(dtMsOf(dt) + dtMsOf(days) * 86400000, dtZoneOf(dt)),
      diff_ms: (a, b) => dtMsOf(a) - dtMsOf(b),
      is_leap_year: (year) => isLeapYear(Math.trunc(un(year))),
      days_in_month: (year, month) => daysInMonth(Math.trunc(un(year)), Math.trunc(un(month))),
      to_zone: (dt, zone) => dtMake(dtMsOf(dt), zone),
      utc: (dt) => dtMake(dtMsOf(dt), "UTC"),
    },
  };
  const fieldsText = (opts) => {
    let o = opts && opts.__named ? opts.values : opts;
    if (!o) return "";
    if (!(o instanceof Map) && o.fields instanceof Map) o = o.fields;
    if (o instanceof Map) return " " + [...o.entries()].map(([k, v]) => `${k}=${fmt(v)}`).join(" ");
    if (typeof o === "object") return " " + Object.entries(o).map(([k, v]) => `${k}=${fmt(v)}`).join(" ");
    return "";
  };

  const add = (a, b) => {
    const x = un(a), y = un(b);
    const t = isWhole(x) && isWhole(y) && !isFl(a) && !isFl(b) && !(typeof x === "number" && typeof y === "number" && Number.isSafeInteger(x + y))
      ? wholeOp("+", x, y) : Number(x) + Number(y);
    return flIf(t, isFl(a) || isFl(b));
  };
  const builtins = {
    say: (...a) => { out.push(a.map(show).join("")); return null; },
    assert_ne: (a, b) => { if (fmt(a) === fmt(b)) throw new OrcaError("E9000", `assert_ne failed: ${fmt(a)} == ${fmt(b)}`, 0); return null; },
    assert_close: (a, b, eps) => { if (Math.abs(un(a) - un(b)) > un(eps ?? 1e-9)) throw new OrcaError("E9000", `assert_close failed: ${fmt(a)} != ${fmt(b)}`, 0); return null; },
    assert_ok: (r) => { if (!(r instanceof Result) || !r.ok) throw new OrcaError("E9000", `expected ok, got ${fmt(r)}`, 0); return null; },
    assert_err: (r) => { if (!(r instanceof Result) || r.ok) throw new OrcaError("E9000", `expected err, got ${fmt(r)}`, 0); return null; },
    print: (...a) => { out.push(a.map(fmt).join("")); return null; },
    warn: (...a) => { out.push(a.map(fmt).join("")); return null; },
    ok: (v = null) => new Result(true, v),
    err: (v = null) => new Result(false, v),
    some: (v = null) => v,
    len: (v) => (typeof v === "string" ? [...v].length : Array.isArray(v) ? v.length : v instanceof Map ? v.size : 0),
    str: Object.assign((v) => fmt(v), {
      format: (tpl, ...a) => { let i = 0; return String(tpl).replace(/\{\}/g, () => fmt(a[i++])); },
      upper: (v) => String(v).toUpperCase(),
      lower: (v) => String(v).toLowerCase(),
      len: (v) => [...String(v)].length,
    }),
    int: (v) => { const n = un(v); if (typeof n === "bigint") return n; const t2 = typeof n === "string" ? n.trim() : ""; return /^[+-]?\d{16,}$/.test(t2) ? settle(BigInt(t2.replace(/^\+/, ""))) : Math.trunc(Number(n)) || 0; },
    float: (v) => new Fl(Number(un(v)) || 0),
    abs: (v) => { const n = un(v); return flIf(n < 0 ? -n : n, isFl(v)); },
    min: (a, ...rest) => { const l = Array.isArray(a) && !rest.length ? a : [a, ...rest]; return l.reduce((x, y) => (cmpValues(y, x) < 0 ? y : x), l[0] ?? null); },
    max: (a, ...rest) => { const l = Array.isArray(a) && !rest.length ? a : [a, ...rest]; return l.reduce((x, y) => (cmpValues(y, x) > 0 ? y : x), l[0] ?? null); },
    range: (a, b) => { const lo = b === undefined ? 0 : a, hi = b === undefined ? a : b; const r = []; for (let i = lo; i < hi; i++) r.push(i); return r; },
    panic: (m) => { throw new OrcaError("E9000", `panic: ${fmt(m)}`, 0); },
    assert: (c, m) => { if (!c) throw new OrcaError("E9000", `assertion failed${m ? ": " + fmt(m) : ""}`, 0); return null; },
    map: (list, fn) => list.map((x) => callFunction(fn, [x], [], 0)),
    filter: (list, fn) => list.filter((x) => truthy(callFunction(fn, [x], [], 0), 0)),
    reverse: (list) => [...(typeof list === "string" ? [...list] : list)].reverse().join && typeof list === "string" ? [...list].reverse().join("") : [...list].reverse(),
    sorted: (list) => [...list].sort((a, b) => (typeof a === "number" && typeof b === "number") ? a - b : String(fmt(a)).localeCompare(String(fmt(b)))),
    sum: (list) => list.reduce((a, b) => add(a, b), 0),
    join: (list, sep = "") => list.map(fmt).join(sep),
    push: (list, v) => { list.push(v); return list; },
    keys: (m) => (m instanceof Map ? [...m.keys()] : Object.keys(m)),
    values: (m) => (m instanceof Map ? [...m.values()] : Object.values(m)),
    contains: (list, v) => Array.isArray(list) ? list.some((x) => same(x, v)) : String(list).includes(String(v)),
    any: (list, fn) => list.some((x) => truthy(callFunction(fn, [x], [], 0), 0)),
    all: (list, fn) => list.every((x) => truthy(callFunction(fn, [x], [], 0), 0)),
    zip: (a, b) => a.map((x, i) => tupleOf([x, b[i] ?? null])),
    Lock: (v) => ({ __lock: true, v: v ?? 0 }),
    Channel: (cap) => ({ __chan: true, items: [], cap: Number(cap ?? 0) || 0 }),
    assert_eq: (a, b) => { if (fmt(a) !== fmt(b)) throw new OrcaError("E9000", `assert_eq failed: ${fmt(a)} != ${fmt(b)}`, 0); return null; },
  };
  for (const [k, v] of Object.entries(builtins)) globals.define(k, { [FN]: true, name: k, native: v });

  const truthy = (v, line) => {
    if (typeof v !== "boolean") throw new OrcaError("E1202", `expected Bool, found ${typeName(v)}`, line);
    return v;
  };
  for (const [nsName, nsObj] of Object.entries(STDLIB)) globals.define(nsName, nsObj);
  for (const [nsName, nsObj] of Object.entries(DSNS)) globals.define(nsName, nsObj);
  /* what the language itself put there, so a REPL can list only what the user wrote */
  if (session && !session.builtins) session.builtins = new Set(globals.vars.keys());

  const typeName = (v) => v instanceof Fl ? "Float" : v === null ? "None" : typeof v === "bigint" ? "Int" : typeof v === "number" ? (Number.isInteger(v) ? "Int" : "Float") : typeof v === "string" ? "Str" : typeof v === "boolean" ? "Bool" : Array.isArray(v) ? "List" : v instanceof Map ? "Map" : v instanceof Result ? "Result" : v instanceof Set ? "Set" : v && v.__ds ? v.__ds : v && v[STRUCT] ? v.type : v && v[VARIANT] ? v.of || v.name : v && v[FN] ? "Fn" : "Any";

  const INTERP = new WeakMap();
  SHOW = (v) => {
    const ms = METHOD_TABLE.get(v.type);
    const fn = ms && ms.get("to_string");
    return fn && fn.params && fn.params.length === 1 ? fmt(callFunction(fn, [v], [], 0)) : null;
  };
  function interpString(parts, env, line) {
    let s = "";
    for (const p of parts) {
      if (p.text !== undefined) s += p.text;
      else {
        /* the text is parsed once, however many times the line runs */
        let st = INTERP.get(p);
        if (!st) {
          try { st = parse(p.expr)[0]; }
          catch (e) { throw new OrcaError("E0013", `inside \${...}: ${e.message}`, line); }
          INTERP.set(p, st);
        }
        const v = st.k === "expr" ? evalNode(st.value, env) : execStmt(st, env);
        s += p.spec ? applySpec(v, p.spec, show(v)) : show(v);
      }
    }
    return s;
  }

  const RET_STACK = [];
  const typeMatches = (want, got) => {
    const norm = (x) => (/^(Str|String)$/.test(x) ? "String" : x);
    return norm(want) === norm(got);
  };
  function callFunction(fn, args, named, line) {
    if (fn.native) return fn.native(...args);
    const env = new Env(fn.closure);
    env.call = fn.name || "fn";
    let byName = named && named.length ? Object.fromEntries(named) : null;
    /* `Account.open(owner = "Omar", first = 5)`: the named block rides along as
       the last argument, so pull it out before binding positionally */
    const lastArg = args.length ? args[args.length - 1] : null;
    if (lastArg && lastArg.__named) { byName = lastArg.values; args = args.slice(0, -1); }
    let pos = 0;
    const params = fn.params || [];
    for (let i = 0; i < params.length; i++) {
      const p = params[i];
      let v;
      if (p.variadic) { v = args.slice(pos); pos = args.length; }
      else if (byName && Object.prototype.hasOwnProperty.call(byName, p.name)) v = byName[p.name];
      else if (pos < args.length) v = args[pos++];
      else v = p.def ? evalNode(p.def, env) : null;
      env.define(p.name, v);
    }
    /* which parameters are dyn, and whether that trait is object safe, does not
       change between calls: work it out once per function */
    if (fn.__dynCheck === undefined) {
      fn.__dynCheck = null;
      for (const p of params) {
        const m = /^dyn\s*([A-Za-z_][A-Za-z0-9_]*)/.exec(String(p.type || ""));
        if (m && TRAITS.has(m[1])) { fn.__dynCheck = m[1]; break; }
      }
    }
    if (fn.__dynCheck) {
      const tr = TRAITS.get(fn.__dynCheck);
      if (tr && tr.objectSafe === false) {
        throw new OrcaError("E1508", `${fn.__dynCheck}.${tr.unsafeMethod || "method"} is not object safe`, line);
      }
    }
    if (fn.bounds && fn.bounds.size) {
      fn.params.forEach((p, i) => {
        const names = fn.bounds.get(p.type);
        if (!names || !names.length) return;
        const v = env.get ? env.get(p.name) : env.values.get(p.name);
        const tn = v && v[STRUCT] ? v.type : null;
        if (!tn) return;
        for (const b of names) {
          const set = TRAIT_IMPLS.get(b);
          if (!set || !set.has(tn)) {
            throw new OrcaError("E1508", `${tn} does not satisfy the bound ${b}`, line);
          }
        }
      });
    }
    let r;
    if (fn.__owner) { CALL_OWNER.push(fn.__owner); CALL_MUT.push(!!fn.__mutSelf); }
    RET_STACK.push(fn.ret || null);
    try {
      r = execBlock(fn.body, env, true);
    } catch (e) {
      /* `?` inside a function hands its own kind of result back: a Result error,
         or none when the function returns an Option */
      if (e && e[PROPAGATE]) {
        const prop = e[PROPAGATE];
        const ret = String(fn.ret || "");
        const isOption = /\?$/.test(ret) || /^Option</.test(ret);
        const mErr = /Result<[^,]*,\s*([^>]+)>/.exec(ret);
        if (prop && prop.none) {
          if (mErr && !isOption) throw new OrcaError("E1402", "none cannot travel out of a function returning Result", line);
          return null;
        }
        if (prop instanceof Result && !prop.ok) {
          if (isOption) throw new OrcaError("E1402", "an error Result cannot travel out of a function returning Option", line);
          const builtinType = (t) => /^(Int|Float|Bool|String|Str|Char)$/.test(t);
          const wantType = mErr ? mErr[1].trim() : "";
          const gotType = typeName(prop.value);
          if (mErr && builtinType(wantType) && builtinType(gotType) && !typeMatches(wantType, gotType)) {
            throw new OrcaError("E1405", `error type ${mErr[1].trim()} expected, found ${typeName(prop.value)}`, line);
          }
          return new Result(false, prop.value);
        }
        return prop instanceof Result ? prop.value : prop;
      }
      throw e;
    } finally {
      RET_STACK.pop();
      if (fn.__owner) { CALL_OWNER.pop(); CALL_MUT.pop(); }
    }
    if (r && r.signal === "return") return r.value;
    if (r === BREAK || r === CONTINUE) return null;
    return r === undefined ? null : r;
  }

  function methodCall(obj, name, args, line, receiverTemp = false, col = 0) {
    if (typeof obj === "string") {
      switch (name) {
        case "len": return [...obj].length;
        case "bytes_len": return new TextEncoder().encode(obj).length;
        case "to_int": {
          const t2 = obj.trim();
          if (!/^[+-]?\d+$/.test(t2)) return new Result(false, `"${obj}" is not a number`);
          return new Result(true, Number(t2));
        }
        case "to_float": return Number(obj);
        case "to_str": return String(obj);
        case "lines": return obj.split("\n");
        case "upper": return obj.toUpperCase();
        case "lower": return obj.toLowerCase();
        case "trim": return obj.trim();
        case "split": return obj.split(args[0] ?? " ");
        case "contains": return obj.includes(args[0]);
        case "replace": return obj.split(args[0]).join(args[1]);
        case "chars": return [...obj];
        case "reverse": return [...obj].reverse().join("");
        case "index_of": { const at = [...obj].join("").indexOf(String(args[0])); return at < 0 ? null : at; }
        case "repeat": return obj.repeat(Number(args[0] ?? 1));
        case "pad_start": return obj.padStart(Number(args[0] ?? 0), String(args[1] ?? " "));
        case "pad_end": return obj.padEnd(Number(args[0] ?? 0), String(args[1] ?? " "));
        case "to_string": return obj;
        case "format": { let i = 0; return obj.replace(/\{\}/g, () => fmt(args[i++])); }
        case "strip_diacritics": return obj.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, "");
        case "normalize_arabic": return obj.replace(/[\u0623\u0625\u0622]/g, "ا").replace(/\u0649/g, "ي").replace(/\u0629/g, "ه");
        case "to_arabic_digits": return obj.replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
        case "to_latin_digits": return obj.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
        case "starts_with": return obj.startsWith(args[0]);
        case "ends_with": return obj.endsWith(args[0]);
        case "slice": return [...obj].slice(args[0], args[1] ?? undefined).join("");
        case "to_int": {
          const trimmed = obj.trim();
          if (!/^[+-]?\d+$/.test(trimmed)) return new Result(false, `"${obj}" is not a number`);
          return new Result(true, Number(trimmed));
        }
        case "to_float": return Number(obj) || 0;
      }
    }
    if (Array.isArray(obj)) {
      switch (name) {
        case "len": return obj.length;
        case "is_empty": return obj.length === 0;
        case "get": return obj[Number(args[0])] ?? null;
        case "set": obj[Number(args[0])] = args[0 + 1]; return obj;
        case "insert": obj.splice(Number(args[0]), 0, args[1]); return obj;
        case "remove": return obj.splice(Number(args[0]), 1)[0] ?? null;
        case "remove_value": { const at = obj.findIndex((x) => fmt(x) === fmt(args[0])); return at < 0 ? false : (obj.splice(at, 1), true); }
        case "slice": return obj.slice(args[0], args[1] ?? undefined);
        case "find": return obj.find((x) => truthy(callFunction(args[0], [x], [], line), line)) ?? null;
        case "find_index": { const at = obj.findIndex((x) => truthy(callFunction(args[0], [x], [], line), line)); return at < 0 ? null : at; }
        case "index_of": { const at = obj.findIndex((x) => fmt(x) === fmt(args[0])); return at < 0 ? null : at; }
        case "contains": return obj.some((x) => same(x, args[0]));
        case "reduce": return obj.reduce((acc, x) => callFunction(args[0], [acc, x], [], line), args[1] ?? null);
        case "sort_by": return obj.map((x) => [callFunction(args[0], [x], [], line), x]).sort((a, b) => cmpValues(a[0], b[0])).map((x) => x[1]);
        case "clear": obj.length = 0; return obj;
        case "extend": for (const x of args[0] || []) obj.push(x); return obj;
        case "take": return obj.slice(0, Number(args[0]));
        case "drop": return obj.slice(Number(args[0]));
        case "push": obj.push(args[0]); return obj;
        case "pop": return obj.pop();
        case "map": return obj.map((x) => callFunction(args[0], [x], [], line));
        case "filter": return obj.filter((x) => truthy(callFunction(args[0], [x], [], line), line));
        case "fold": {
          const fnFirst = args[0] && args[0][FN];
          const fn = fnFirst ? args[0] : args[1];
          const init = fnFirst ? args[1] ?? null : args[0] ?? null;
          return obj.reduce((acc, x) => callFunction(fn, [acc, x], [], line), init);
        }
        case "join": return obj.map(fmt).join(args[0] ?? "");
        case "sort": { obj.sort(cmpValues); return obj; }
        case "reverse": return [...obj].reverse();
        case "enumerate": return obj.map((x, i) => tupleOf([i, x]));
        case "first": return obj.length ? obj[0] : null;
        case "last": return obj.length ? obj[obj.length - 1] : null;
        case "flatten": return obj.flat();
        case "sorted": return [...obj].sort(cmpValues);
        case "sorted_by": {
          const fn = args[0];
          const twoArg = fn && fn.params && fn.params.length >= 2;
          return [...obj].sort((a, b) => twoArg
            ? Number(callFunction(fn, [a, b], [], line))
            : cmpValues(callFunction(fn, [a], [], line), callFunction(fn, [b], [], line)));
        }
        case "distinct": { const seen = new Set(); const out2 = []; for (const x of obj) { const k = fmt(x); if (!seen.has(k)) { seen.add(k); out2.push(x); } } return out2; }
        case "chunk": { const n = Math.max(1, Math.trunc(Number(args[0] ?? 1))); const out2 = []; for (let i = 0; i < obj.length; i += n) out2.push(obj.slice(i, i + n)); return out2; }
        case "take": return obj.slice(0, Math.max(0, Math.trunc(Number(args[0] ?? 0))));
        case "skip": return obj.slice(Math.max(0, Math.trunc(Number(args[0] ?? 0))));
        case "find": { const hit = obj.find((x) => truthy(callFunction(args[0], [x], [], line), line)); return hit === undefined ? null : hit; }
        case "find_index": { const i = obj.findIndex((x) => truthy(callFunction(args[0], [x], [], line), line)); return i < 0 ? null : i; }
        case "index_of": { const i = obj.findIndex((x) => fmt(x) === fmt(args[0])); return i < 0 ? null : i; }
        case "reduce": return obj.reduce((acc, x) => callFunction(args[0], [acc, x], [], line), args[1] ?? null);
        case "insert": { const i = Math.max(0, Math.trunc(Number(args[0]))); obj.splice(i, 0, args[1]); return obj; }
        case "set": { const i = Math.trunc(Number(args[0])); if (i < 0 || i >= obj.length) throw new OrcaError("E1306", `index ${i} is outside the list (length ${obj.length})`, line); obj[i] = args[1]; return obj; }
        case "remove": {
          // remove(index) takes the item out and gives it back
          const i = Number(args[0]);
          if (Number.isInteger(i)) { const [gone] = obj.splice(i, 1); return gone === undefined ? null : gone; }
          const at = obj.findIndex((x) => fmt(x) === fmt(args[0]));
          if (at >= 0) obj.splice(at, 1);
          return obj;
        }
        case "remove_at": { obj.splice(Math.trunc(Number(args[0])), 1); return obj; }
        case "extend": { obj.push(...(Array.isArray(args[0]) ? args[0] : [args[0]])); return obj; }
        case "any": return obj.some((x) => truthy(callFunction(args[0], [x], [], line), line));
        case "all": return obj.every((x) => truthy(callFunction(args[0], [x], [], line), line));
        case "count": return args.length ? obj.filter((x) => (args[0] && args[0][FN] ? truthy(callFunction(args[0], [x], [], line), line) : same(x, args[0]))).length : obj.length;
        case "min": return obj.length ? [...obj].sort(cmpValues)[0] : null;
        case "max": return obj.length ? [...obj].sort(cmpValues)[obj.length - 1] : null;
        case "zip": return obj.map((x, i) => tupleOf([x, Array.isArray(args[0]) ? args[0][i] ?? null : null]));
        case "is_empty": return obj.length === 0;
        case "clear": obj.length = 0; return obj;
        case "unique": return [...new Set(obj.map((x) => fmt(x)))].map((s) => obj.find((x) => fmt(x) === s));
        case "sum": return obj.reduce((a, b) => add(a, b), 0);
        case "contains": return obj.some((x) => same(x, args[0]));
        case "slice": return obj.slice(args[0], args[1] ?? undefined);
        case "first": return obj[0] ?? null;
        case "last": return obj[obj.length - 1] ?? null;
        case "enumerate": return obj.map((x, i) => tupleOf([i, x]));
      }
    }
    if (typeof obj === "bigint") {
      if (name === "to_str" || name === "to_string") return String(obj);
      if (name === "to_int") return obj;
      if (name === "to_float") return new Fl(Number(obj));
      if (name === "abs") return obj < 0n ? -obj : obj;
      if (name === "is_even") return obj % 2n === 0n;
      if (name === "is_odd") return obj % 2n !== 0n;
    }
    if (typeof obj === "number" || obj instanceof Fl) {
      const num = un(obj);
      switch (name) {
        case "to_int": return Math.trunc(un(obj));
        case "to_float": return new Fl(Number(un(obj)));
        case "to_str": return fmt(num);
        case "to_string": return fmt(num);
        case "ms": return num;                       // a duration in milliseconds
        case "seconds": return num * 1000;
        case "clamp": { const lo = un(args[0]), hi = un(args[1]); return Math.min(Math.max(num, lo), hi); }
        case "abs": return Math.abs(num);
        case "round": return Math.round(num);
        case "floor": return Math.floor(num);
        case "ceil": return Math.ceil(num);
        case "is_even": return num % 2 === 0;
        case "is_odd": return Math.abs(num % 2) === 1;
        case "format": return num.toFixed(Number(args[0] ?? 2));
        case "times": return Array.from({ length: Math.max(0, Math.trunc(num)) }, (_, i) => i);
      }
    }
    if (typeof obj === "boolean") {
      if (name === "to_str") return String(obj);
      if (name === "not") return !obj;
    }
    if (obj instanceof Map) {
      switch (name) {
        case "get": return obj.get(args[0]) ?? null;
        case "set": obj.set(args[0], args[1]); return obj;
        case "has": return obj.has(args[0]);
        case "remove": obj.delete(args[0]); return obj;
        case "keys": return [...obj.keys()];
        case "values": return [...obj.values()];
        case "entries": return [...obj.entries()].map(([k, v]) => [k, v]);
        case "contains": return obj.has(args[0]);
        case "get_or": return obj.has(args[0]) ? obj.get(args[0]) : args[1] ?? null;
        case "merge": { for (const [k, v] of args[0] instanceof Map ? args[0] : []) obj.set(k, v); return obj; }
        case "clear": obj.clear(); return obj;
        case "is_empty": return obj.size === 0;
        case "len": return obj.size;
      }
    }
    if (obj instanceof Set) {
      switch (name) {
        case "add": obj.add(args[0]); return obj;
        case "remove": obj.delete(args[0]); return obj;
        case "has": return obj.has(args[0]);
        case "contains": return obj.has(args[0]);
        case "len": return obj.size;
        case "is_empty": return obj.size === 0;
        case "to_list": return [...obj];
        case "clear": obj.clear(); return obj;
        case "union": { const out2 = new Set(obj); for (const x of args[0] || []) out2.add(x); return out2; }
        case "intersect": { const out2 = new Set(); for (const x of obj) if (new Set(args[0] || []).has(x)) out2.add(x); return out2; }
        case "difference": { const other = new Set(args[0] || []); const out2 = new Set(); for (const x of obj) if (!other.has(x)) out2.add(x); return out2; }
      }
    }
    if (obj && obj.__ds && DS[obj.__ds]) {
      const impl = DS[obj.__ds].methods[name];
      if (impl) return impl(obj, ...args);
      throw new OrcaError("E1502", `${obj.__ds} has no method "${name}"`, line);
    }
    if (obj && obj.__lock) {
      switch (name) {
        case "read": return obj.v;
        case "set": obj.v = args[0]; return null;
        case "with": { obj.v = callFunction(args[0], [obj.v], [], line); return obj.v; }
      }
    }
    if (obj && obj.__chan) {
      switch (name) {
        case "send": obj.items.push(args[0]); return null;
        case "close": obj.closed = true; return null;
        case "recv": return obj.items.shift() ?? null;
        case "len": return obj.items.length;
      }
    }
    if (obj && obj.__ptrType) {
      if (name === "alloc") {
        const n = Math.max(0, Math.trunc(Number(un(args[0] ?? 0))));
        return { __ptr: true, cells: new Array(n).fill(0), freed: false };
      }
      return null;
    }
    if (obj && obj.__ptr) {
      switch (name) {
        case "write": { const i = Math.trunc(Number(un(args[0]))); obj.cells[i] = args[1]; return null; }
        case "read": { const i = Math.trunc(Number(un(args[0]))); return obj.cells[i] ?? 0; }
        case "free": obj.freed = true; return null;
        case "len": return obj.cells.length;
      }
    }
    if (obj instanceof Result) {
      if (name === "is_ok") return obj.ok;
      if (name === "is_err") return !obj.ok;
      if (name === "unwrap") { if (!obj.ok) throw new OrcaError("E9000", `unwrap on ${fmt(obj)}`, line); return obj.value; }
      if (name === "unwrap_or") return obj.ok ? obj.value : args[0];
      if (name === "value") return obj.value;
    }
    if (obj && obj[STRUCT]) {
      const ms = METHOD_TABLE.get(obj.type);
      if (ms && ms.has(name)) {
        const fn = ms.get(name);
        if (receiverTemp && fn.__mutSelf && !fn.__mutTemp) {
          throw new OrcaError("E1510", `mut self cannot change a temporary ${obj.type}`, line);
        }
        return callFunction(fn, [obj, ...args], [], line);
      }
      /* a trait default the type did not override */
      for (const [tname, types] of TRAIT_IMPLS) {
        if (!types.has(obj.type)) continue;
        const t = TRAITS.get(tname);
        const entry = t && t.get(name);
        if (entry && entry.hasDefault) {
          const fn = entry.fn;
          return callFunction({ [FN]: true, name: fn.name, params: fn.params, body: fn.body, closure: fn.closure || globals, __owner: obj.type }, [obj, ...args], [], line);
        }
      }
      if (obj.fields.has(name)) {
        const priv = obj.__private || PRIVATE_FIELDS.get(obj.type);
        if (priv && priv.has(name) && CALL_OWNER[CALL_OWNER.length - 1] !== obj.type) {
          throw new OrcaError("E1206", `${name} is private to ${obj.type}`, line);
        }
        return obj.fields.get(name);
      }
    }
    if (obj && obj[VARIANT] && obj.fields.length && name === "value") return obj.fields[0];
    /* A namespace built as a plain function with helpers on it, like str:
       str.format("{} scored {}", name, score) calls the helper with the args. */
    if (obj && typeof obj === "function" && Object.prototype.hasOwnProperty.call(obj, name)) {
      const f = obj[name];
      return typeof f === "function" ? f(...args) : f;
    }
    /* str.format(...): a builtin that carries helper functions */
    if (obj && obj[FN] && obj.native && typeof obj.native === "function" && Object.prototype.hasOwnProperty.call(obj.native, name)) {
      return obj.native[name](...args);
    }
    /* Shape.Circle(...): an enum namespace holding variant constructors */
    if (obj && typeof obj === "object" && !(obj instanceof Map) && !obj[STRUCT] &&
        Object.prototype.hasOwnProperty.call(obj, name)) {
      const f = obj[name];
      if (f && f[FN]) return callFunction(f, args, [], line);
      return typeof f === "function" ? f(...args) : f;
    }
    if (obj && obj[FN] && Object.prototype.hasOwnProperty.call(obj, name)) return obj[name];
    /* dot syntax on a free function: "orca".shout() calls fn shout(text). One the
       program wrote comes before a method the language added later. */
    const free0 = globals.has(name) ? globals.get(name) : null;
    if (!(free0 && free0[FN] && !free0.native)) {
      const extra = extraMethod(obj, name, args, line);
      if (extra !== undefined) return extra;
    }
    if (globals.has(name)) {
      const free = globals.get(name);
      if (free && free[FN]) return callFunction(free, [obj, ...args], [], line);
    }
    /* A namespace kept as a native wrapper: str.format(...), json.encode(...) */
    if (obj && obj.native && typeof obj.native === "object" &&
        Object.prototype.hasOwnProperty.call(obj.native, name)) {
      const f = obj.native[name];
      return typeof f === "function" ? f(...args) : f;
    }
    if (obj && obj[FN]) {
      /* a static method: Point.new(1, 2) */
      const table = obj.__methods;
      const fn = table && table.get(name);
      if (fn) return callFunction(fn, args, [], line);
      throw new OrcaError("E1502", `${obj.name} has no associated function "${name}"`, line);
    }
    const miss = new OrcaError("E1303", `"${name}" is not a method of ${typeName(obj)}`, line, col);
    miss.len = String(name).length;
    miss.suggestion = closestFrom(name, [...METHOD_TABLE.keys(), ...BUILTIN_METHODS]);
    throw miss;
  }

  /* the methods that came with 0.2. undefined means "no such method here". */
  function extraMethod(obj, name, args, line) {
    const call = (fn, ...a) => callFunction(fn, a, [], line);
    const yes = (fn, ...a) => truthy(callFunction(fn, a, [], line), line);
    const whole = (v, d = 0) => Math.trunc(Number(un(v ?? d)));
    if (typeof obj === "string") {
      const ch = [...obj];
      switch (name) {
        case "is_empty": return obj.length === 0;
        case "words": return obj.trim() === "" ? [] : obj.trim().split(/\s+/);
        case "capitalize": return ch.length ? ch[0].toUpperCase() + ch.slice(1).join("").toLowerCase() : "";
        case "title": return obj.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
        case "trim_start": return obj.trimStart();
        case "trim_end": return obj.trimEnd();
        case "count": return String(args[0] ?? "") === "" ? ch.length : obj.split(String(args[0])).length - 1;
        case "center": { const n = whole(args[0]) - ch.length; if (n <= 0) return obj; const l = Math.floor(n / 2), f = String(args[1] ?? " "); return f.repeat(l) + obj + f.repeat(n - l); }
        case "truncate": { const n = whole(args[0], 80), end = String(args[1] ?? "…"); return ch.length <= n ? obj : ch.slice(0, Math.max(0, n - [...end].length)).join("") + end; }
        case "is_digit": return /^\p{Nd}+$/u.test(obj);
        case "is_alpha": return /^\p{L}+$/u.test(obj);
        case "is_upper": return /\p{L}/u.test(obj) && obj === obj.toUpperCase();
        case "is_lower": return /\p{L}/u.test(obj) && obj === obj.toLowerCase();
        case "remove_prefix": return obj.startsWith(args[0]) ? obj.slice(String(args[0]).length) : obj;
        case "remove_suffix": return args[0] && obj.endsWith(args[0]) ? obj.slice(0, -String(args[0]).length) : obj;
        case "distance": return editDistance(obj, String(args[0] ?? ""), Infinity);
        case "tally": { const m = new Map(); for (const c of ch) m.set(c, (m.get(c) || 0) + 1); return m; }
        case "slug": return obj.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
      }
      return undefined;
    }
    if (Array.isArray(obj)) {
      switch (name) {
        case "window": { const n = Math.max(1, whole(args[0], 2)); const o = []; for (let i = 0; i + n <= obj.length; i++) o.push(obj.slice(i, i + n)); return o; }
        case "pairs": { const o = []; for (let i = 0; i < obj.length; i++) for (let j = i + 1; j < obj.length; j++) o.push([obj[i], obj[j]]); return o; }
        case "group_by": { const m = new Map(); for (const x of obj) { const k = keyOf(call(args[0], x)); if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); } return m; }
        case "tally": { const m = new Map(); for (const x of obj) { const k = keyOf(args[0] ? call(args[0], x) : x); m.set(k, (m.get(k) || 0) + 1); } return m; }
        case "partition": { const a = [], b = []; for (const x of obj) (yes(args[0], x) ? a : b).push(x); const o = [a, b]; o[TUPLE] = true; return o; }
        case "take_while": { const o = []; for (const x of obj) { if (!yes(args[0], x)) break; o.push(x); } return o; }
        case "drop_while": { let i = 0; while (i < obj.length && yes(args[0], obj[i])) i++; return obj.slice(i); }
        case "scan": { let acc = args[0]; const o = []; for (const x of obj) { acc = call(args[1], acc, x); o.push(acc); } return o; }
        case "flat_map": return obj.flatMap((x) => call(args[0], x));
        case "each": for (const x of obj) call(args[0], x); return obj;
        case "min_by": case "max_by": {
          let best = null, bk = null;
          obj.forEach((x, i) => { const k = call(args[0], x); const c = i ? cmpValues(k, bk) : 0; if (!i || (name === "min_by" ? c < 0 : c > 0)) { best = x; bk = k; } });
          return best;
        }
        case "average": return obj.length ? new Fl(obj.reduce((a, b) => a + numeric(b), 0) / obj.length) : null;
        case "product": return obj.reduce((a, b) => arith("*", a, b, line, 0), 1);
        case "none_of": return !obj.some((x) => yes(args[0], x));
        case "to_map": { const m = new Map(); for (const x of obj) m.set(keyOf(x[0]), x[1] ?? null); return m; }
        case "zip_with": return obj.slice(0, (args[0] || []).length).map((x, i) => call(args[1], x, args[0][i]));
        case "without": return obj.filter((x) => !args.some((y) => same(x, y)));
        case "rotate": { if (!obj.length) return []; const n = ((whole(args[0], 1) % obj.length) + obj.length) % obj.length; return [...obj.slice(n), ...obj.slice(0, n)]; }
        case "transpose": return obj.length ? Array.from({ length: Math.max(...obj.map((x) => x.length)) }, (_, i) => obj.map((x) => x[i] ?? null)) : [];
      }
      return undefined;
    }
    if (isNum(obj)) {
      const n = un(obj);
      switch (name) {
        case "to_hex": return BigInt(typeof n === "bigint" ? n : Math.trunc(n)).toString(16);
        case "to_bin": return BigInt(typeof n === "bigint" ? n : Math.trunc(n)).toString(2);
        case "digits": return [...String(typeof n === "bigint" ? n : Math.trunc(n)).replace("-", "")].map(Number);
        case "is_prime": {
          if (typeof n === "bigint" || !Number.isInteger(n)) return undefined;
          if (n < 2) return false;
          for (let i = 2; i * i <= n; i++) { if (++steps > limit) throw new OrcaError("E9001", "the program ran too long", 0); if (n % i === 0) return false; }
          return true;
        }
        case "is_between": return cmpValues(obj, args[0]) >= 0 && cmpValues(obj, args[1]) <= 0;
      }
      return undefined;
    }
    if (obj instanceof Map) {
      switch (name) {
        case "map_values": return new Map([...obj].map(([k, v]) => [k, call(args[0], v)]));
        case "filter": return new Map([...obj].filter(([k, v]) => yes(args[0], k, v)));
        case "update": { obj.set(args[0], call(args[2], obj.has(args[0]) ? obj.get(args[0]) : args[1])); return obj; }
        case "invert": return new Map([...obj].map(([k, v]) => [keyOf(v), k]));
        case "sort_by_value": return new Map([...obj].sort((a, b) => cmpValues(a[1], b[1])));
        case "sort_by_key": return new Map([...obj].sort((a, b) => cmpValues(a[0], b[0])));
        case "find_key": { for (const [k, v] of obj) if (yes(args[0], v)) return k; return null; }
        case "to_list": case "items": return [...obj].map(([k, v]) => [k, v]);
      }
      return undefined;
    }
    if (obj instanceof Result) {
      if (name === "map") return obj.ok ? new Result(true, call(args[0], obj.value)) : obj;
      if (name === "and_then") return obj.ok ? call(args[0], obj.value) : obj;
      if (name === "map_err") return obj.ok ? obj : new Result(false, call(args[0], obj.value));
      if (name === "or_else") return obj.ok ? obj.value : call(args[0], obj.value);
    }
    if (obj && obj[FN] && name === "then") return compose(obj, args[0], line);
    return undefined;
  }

  /* a decoded value put into the type the program asked for */
  function shape(type, v, where, env) {
    const at3 = where ? `field "${where}"` : "the value";
    const wrong = (want) => { throw new OrcaError("SHAPE", `${at3} should be ${want}, found ${typeName(v)}`, 0); };
    let t = String(type).replace(/\s+/g, "");
    const opt = /\?$/.test(t) || /^Option<.*>$/.test(t);
    if (opt) { if (v === null || v === undefined) return null; t = t.replace(/\?$/, "").replace(/^Option<(.*)>$/, "$1"); }
    if (/^(Int|Int\d+|UInt\d+)$/.test(t)) return isWhole(un(v)) ? un(v) : wrong("Int");
    if (/^Float\d*$/.test(t)) return isNum(v) ? new Fl(numeric(v)) : wrong("Float");
    if (t === "String" || t === "Str") return typeof v === "string" ? v : wrong("String");
    if (t === "Bool") return typeof v === "boolean" ? v : wrong("Bool");
    const list = /^List<(.*)>$/.exec(t);
    if (list) return Array.isArray(v) ? v.map((x, i) => shape(list[1], x, `${where}[${i}]`, env)) : wrong("a list");
    const decl = structs.get(t);
    if (!decl) return v;
    if (!(v instanceof Map)) wrong(t);
    const fields = new Map();
    for (const f of decl.fields) {
      const path = where ? `${where}.${f.name}` : f.name;
      if (v.has(f.name)) fields.set(f.name, shape(f.type, v.get(f.name), path, env));
      else if (f.def) fields.set(f.name, evalNode(f.def, globals));
      else if (/\?$|^Option</.test(f.type || "")) fields.set(f.name, null);
      else throw new OrcaError("SHAPE", `field "${path}" is missing`, 0);
    }
    return { [STRUCT]: true, type: t, fields };
  }

  /* a map key is text, a number or true/false; anything else goes in as it prints */
  const keyOf = (v) => { const n = un(v); return n !== null && typeof n === "object" ? fmt(v) : n; };
  const compose = (f, g, line) => ({ [FN]: true, name: `${f.name} >> ${g.name}`, native: (...a) => callFunction(g, [callFunction(f, a, [], line)], [], line) });

  /* your own types join in through ordinary methods: fn add(self, other) */
  const OPERATOR = { "+": "add", "-": "sub", "*": "mul", "/": "div", "//": "floor_div", "%": "rem", "**": "pow" };
  const operator = (a, name, b, line) => {
    const ms = a && a[STRUCT] ? METHOD_TABLE.get(a.type) : null;
    const fn = ms && ms.get(name);
    return fn ? { value: callFunction(fn, [a, b], [], line) } : null;
  };
  const equal = (a, b, line) => { const own = operator(a, "eq", b, line); return own ? truthy(own.value, line) : same(a, b); };

  function arith(op, a, b, line, col) {
    const na = un(a), nb = un(b);
    if (a && a[STRUCT]) {
      const own = operator(a, OPERATOR[op], b, line);
      if (own) return own.value;
      if (!(op === "+" && typeof nb === "string")) throw new OrcaError("E1304", `${a.type} does not support ${op}; write fn ${OPERATOR[op]}(self, other) in its impl`, line, col);
    }
    if (op === "+") {
      if (typeof na === "string" || typeof nb === "string") return show(a) + show(b);
      if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
    }
    if (op === "*" && typeof na === "string" && isWhole(nb)) return na.repeat(Math.max(0, Number(nb)));
    if (op === "-" && a && b && typeof a.since === "function" && typeof b.since === "function") return a.since(b);
    const odd = (v) => v === null || v === undefined || typeof v === "string" || typeof v === "boolean" || Array.isArray(v) || v instanceof Map || Boolean(v && (v[STRUCT] || v[VARIANT] || v[FN])) || v instanceof Result;
    if (odd(na) || odd(nb)) throw new OrcaError("E1304", `cannot use ${op} between ${typeName(a)} and ${typeName(b)}`, line, col);
    const anyFl = isFl(a) || isFl(b);
    if ((op === "/" || op === "//" || op === "%") && Number(nb) === 0) throw new OrcaError("E1305", "division by zero", line, col);
    if (!anyFl && isWhole(na) && isWhole(nb)) {
      if (op === "/") return new Fl(Number(na) / Number(nb));
      if (typeof na === "bigint" || typeof nb === "bigint") {
        if (op !== "**") return wholeOp(op, na, nb);
      } else {
        const quick = op === "+" ? na + nb : op === "-" ? na - nb : op === "*" ? na * nb : op === "//" ? Math.floor(na / nb) : op === "%" ? na % nb : na ** nb;
        if (Number.isSafeInteger(quick) || (op === "**" && nb < 0)) return quick;
      }
      if (op === "**") {
        if (nb < 0) return new Fl(Number(na) ** Number(nb));
        if (Number(nb) * Math.log2(Math.abs(Number(na)) + 1) > 200000) throw new OrcaError("E9001", "this power has too many digits to work out", line, col);
      }
      return wholeOp(op, na, nb);
    }
    const x = typeof na === "bigint" ? Number(na) : na, y = typeof nb === "bigint" ? Number(nb) : nb;
    switch (op) {
      case "+": return flIf(x + y, anyFl);
      case "-": return flIf(x - y, anyFl);
      case "*": return flIf(x * y, anyFl);
      case "/": return new Fl(x / y);
      case "//": return Math.floor(x / y);
      case "%": return x % y;
      default: return flIf(x ** y, anyFl);
    }
  }

  function order(op, a, b, line, col) {
    const own = a && a[STRUCT] ? operator(a, "cmp", b, line) : null;
    if (own) { const c = Number(un(own.value)); return op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : c >= 0; }
    const na = un(a), nb = un(b);
    const kind = (v) => (v === null || v === undefined ? "none" : typeof v === "bigint" ? "number" : typeof v);
    if (kind(na) !== kind(nb) || kind(na) === "none" || kind(na) === "boolean" || (a && a[STRUCT])) {
      throw new OrcaError("E1304", `cannot use ${op} between ${typeName(a)} and ${typeName(b)}`, line, col);
    }
    if (Array.isArray(a) && Array.isArray(b)) { const c = cmpValues(a, b); return op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : c >= 0; }
    return op === "<" ? na < nb : op === "<=" ? na <= nb : op === ">" ? na > nb : na >= nb;
  }

  const inside = (a, b) => (Array.isArray(b) ? b.some((x) => same(x, a)) : typeof b === "string" ? b.includes(String(a)) : b instanceof Map || b instanceof Set ? b.has(un(a)) : false);

  /* what a `for` walks over, one item at a time */
  function itemsOf(it) {
    return Array.isArray(it) ? it
      : typeof it === "string" ? [...it]
      : it instanceof Map ? [...it.entries()]
      : it instanceof Set ? [...it]
      : it && it.__chan ? [...it.items]
      : it && it.items ? [...it.items]
      : [];
  }
  function bindLoop(local, names, v, i, isList) {
    if (names.length === 1) { local.define(names[0], v); return; }
    /* `for k, v in map` binds key and value; `for i, x in list` binds place and value */
    const pair = Array.isArray(v) ? v : isList ? [i, v] : [v, null];
    names.forEach((nm, k) => local.define(nm, pair[k] ?? null));
  }
  function rangeOf(n, env) {
    const from = numeric(evalNode(n.from, env)), to = numeric(evalNode(n.to, env));
    const stepValue = n.step ? evalNode(n.step, env) : 1;
    const step = numeric(stepValue);
    if (!Number.isFinite(step) || step === 0) throw new OrcaError("E9003", "the step of a range cannot be 0", n.line, n.col);
    return { from, to, step, exclusive: Boolean(n.exclusive), fl: isFl(stepValue) || !Number.isInteger(step) };
  }
  /* counting by index keeps 0.1 + 0.2 from drifting */
  function* walkRange(r) {
    const slack = r.fl ? Math.abs(r.step) * 1e-9 : 0;
    for (let i = 0; ; i++) {
      const raw = r.from + i * r.step;
      const left = r.step > 0 ? r.to - raw : raw - r.to;
      if (r.exclusive ? left <= slack : left < -slack) return;
      yield r.fl ? new Fl(Number(raw.toPrecision(15))) : raw;
    }
  }
  function comprehend(n, env, emit) {
    const step = (i, scope) => {
      if (i === n.clauses.length) { emit(scope); return; }
      const c = n.clauses[i];
      if (c.k === "if") { if (truthy(evalNode(c.cond, scope), c.line)) step(i + 1, scope); return; }
      const src = c.iter.k === "range" ? walkRange(rangeOf(c.iter, scope)) : null;
      const it = src ? null : evalNode(c.iter, scope);
      let at2 = 0;
      for (const v of src || itemsOf(it)) {
        if (++steps > limit) throw new OrcaError("E9001", "the program ran too long", 0);
        const local = new Env(scope);
        bindLoop(local, c.names, v, at2++, true);
        step(i + 1, local);
      }
    };
    step(0, env);
  }

  function evalNode(n, env) {
    if (++steps > limit) throw new OrcaError("E9001", "the program ran too long", 0);
    switch (n.k) {
      case "lit": return n.fl ? new Fl(n.v) : n.v;
      case "interp": return interpString(n.parts, env, n.line);
      case "id": return env.get(n.name, n.line, n.col);
      case "list": {
        const items = [];
        for (const x of n.items) {
          if (x.k === "spread") items.push(...itemsOf(evalNode(x.value, env)));
          else items.push(evalNode(x, env));
        }
        return items;
      }
      case "listcomp": {
        const items = [];
        comprehend(n, env, (scope) => { if (n.value.k === "spread") items.push(...itemsOf(evalNode(n.value.value, scope))); else items.push(evalNode(n.value, scope)); });
        return items;
      }
      case "mapcomp": {
        const m = new Map();
        comprehend(n, env, (scope) => m.set(keyOf(evalNode(n.key, scope)), evalNode(n.value, scope)));
        return m;
      }
      case "withexpr": {
        const base = evalNode(n.base, env);
        if (base instanceof Map) {
          const m = new Map(base);
          for (const [k, v] of n.changes) m.set(k, evalNode(v, env));
          return m;
        }
        if (!base || !base[STRUCT]) throw new OrcaError("E1304", `with works on a struct or a map, not ${typeName(base)}`, n.line, n.col);
        const next = cloneValue(base);
        if (base.__private) next.__private = base.__private;
        const priv = base.__private || PRIVATE_FIELDS.get(base.type);
        for (const [k, v] of n.changes) {
          if (!next.fields.has(k)) throw new OrcaError("E1507", `${base.type} has no field "${k}"`, n.line, n.col);
          if (priv && priv.has(k) && CALL_OWNER[CALL_OWNER.length - 1] !== base.type) throw new OrcaError("E1206", `${k} is private to ${base.type}`, n.line);
          next.fields.set(k, evalNode(v, env));
        }
        return next;
      }
      case "pipemethod": {
        const local = new Env(env);
        local.define("__piped", evalNode(n.left, env));
        return evalNode(n.right, local);
      }
      case "setlit": {
        const seen = new Set(); const out2 = [];
        for (const it of n.items) { const v = evalNode(it, env); const k = fmt(v); if (!seen.has(k)) { seen.add(k); out2.push(v); } }
        return out2;
      }
      case "tuple": { const items = n.items.map((x) => evalNode(x, env)); items[TUPLE] = true; return items; }
      case "map": { const m = new Map(); for (const [k, v] of n.entries) if (k.k === "spread") { const o = evalNode(v, env); for (const [a, b] of o instanceof Map ? o : []) m.set(a, b); } else m.set(k && typeof k === "object" && "k" in k ? evalNode(k, env) : k, evalNode(v, env)); return m; }
      case "some": return evalNode(n.value, env);
      case "unary": {
        const v = evalNode(n.e, env);
        if (n.op === "-") {
          const own = v && v[STRUCT] ? METHOD_TABLE.get(v.type) : null;
          if (own && own.has("neg")) return callFunction(own.get("neg"), [v], [], n.line);
          const x = un(v);
          if (typeof x !== "number" && typeof x !== "bigint") throw new OrcaError("E1304", `cannot use - on ${typeName(v)}`, n.line, n.col);
          return typeof x === "bigint" ? settle(-x) : flIf(x === 0 && !isFl(v) ? 0 : -x, isFl(v));
        }
        if (n.op === "not") return !truthy(v, n.line);
        return v;
      }
      case "ifexpr": return truthy(evalNode(n.cond, env), n.line) ? evalNode(n.then, env) : evalNode(n.alt, env);
      case "match": return settled(evalMatch(n, env));
      case "blockexpr": return settled(execBlock(n.body, env));
      case "catch": {
        let value;
        try { value = evalNode(n.body, env); }
        catch (e) {
          if (!(e instanceof OrcaError)) throw e;
          const local = new Env(env);
          if (n.name) local.define(n.name, e.message);
          return Array.isArray(n.fallback) ? settled(execBlock(n.fallback, local)) : evalNode(n.fallback, local);
        }
        /* catch is for a Result: anything else is a mistake, not a value to pass on */
        if (!(value instanceof Result)) {
          throw new OrcaError("E1404", `catch needs a Result, found ${typeName(value)}`, n.line);
        }
        if (!value.ok) {
          const local = new Env(env);
          if (n.name) local.define(n.name, value.value);
          return Array.isArray(n.fallback) ? settled(execBlock(n.fallback, local)) : evalNode(n.fallback, local);
        }
        return value.value;
      }
      case "lambda": return { [FN]: true, name: "lambda", params: n.params.map((name) => ({ name, def: null })), body: n.blockBody || [{ k: "return", value: n.body, line: n.line }], closure: env };
      case "bin": {
        if (n.op === "|>") {
          const left = evalNode(n.left, env);
          const r = n.right;
          if (r.k === "call") {
            /* `scores |> take(3)`: no function called take, so the value's own method runs */
            if (r.fn.k === "id" && !env.has(r.fn.name)) {
              return methodCall(left, r.fn.name, r.args.map((a) => evalNode(a, env)), n.line, true, r.fn.col);
            }
            const fn = evalNode(r.fn, env);
            /* `x |> f(_, 2)` says where the value goes; with no _ it goes first */
            if (r.args.some((a) => a.k === "id" && a.name === "_")) {
              return callFunction(fn, r.args.map((a) => (a.k === "id" && a.name === "_" ? left : evalNode(a, env))), (r.named || []).map(([k, v]) => [k, evalNode(v, env)]), n.line);
            }
            return callFunction(fn, [left, ...r.args.map((a) => evalNode(a, env))], r.named, n.line);
          }
          const fn = evalNode(r, env);
          return callFunction(fn, [left], [], n.line);
        }
        if (n.op === "??") {
          /* a name that never held an Option or a Result cannot use ?? */
          if (n.left.k === "id" && env.has("__type:" + n.left.name) && !env.has("__may:" + n.left.name)) {
            const t = String(env.get("__type:" + n.left.name));
            if (!/^(Option|Result|Any|None)/.test(t)) {
              throw new OrcaError("E1403", `?? needs an Option or a Result, found ${t}`, n.line);
            }
          }
          const l = evalNode(n.left, env);
          /* ?? works on Option and Result; a plain value just falls through */
          if (l === null || l === undefined) return evalNode(n.right, env);
          if (l instanceof Result && !l.ok) return evalNode(n.right, env);
          return l instanceof Result ? l.value : l;
        }
        /* `and` and `or` answer from the left side when they can, and never
           evaluate the right side when the answer is already known */
        if (n.op === "and") {
          const left = evalNode(n.left, env);
          return truthy(left, n.line) ? truthy(evalNode(n.right, env), n.line) : false;
        }
        if (n.op === "or") {
          const left = evalNode(n.left, env);
          return truthy(left, n.line) ? true : truthy(evalNode(n.right, env), n.line);
        }
        const a = evalNode(n.left, env), b = evalNode(n.right, env);
        switch (n.op) {
          case "+": case "-": case "*": case "/": case "//": case "%": case "**": return arith(n.op, a, b, n.line, n.col);
          case "<<": return typeof un(a) === "bigint" || un(b) > 30 || Math.abs(Number(un(a))) >= 2 ** (31 - Number(un(b))) ? settle(BigInt(typeof un(a) === "bigint" ? un(a) : Math.trunc(un(a))) << BigInt(Math.trunc(Number(un(b))))) : Math.trunc(un(a)) << Math.trunc(un(b));
          case ">>":
            if (a && a[FN] && b && b[FN]) return compose(a, b, n.line);
            return settle(BigInt(typeof un(a) === "bigint" ? un(a) : Math.trunc(un(a))) >> BigInt(Math.trunc(Number(un(b)))));
          case "==": case "is": return equal(a, b, n.line);
          case "!=": return !equal(a, b, n.line);
          case "<": case "<=": case ">": case ">=": return order(n.op, a, b, n.line, n.col);
          case "in": return inside(a, b);
          case "not in": return !inside(a, b);
        }
        throw new OrcaError("E1304", `unknown operator ${n.op}`, n.line);
      }
      case "member": {
        const o = evalNode(n.obj, env);
        /* `10.ms`, `2.s` — a duration literal the async chapters write */
        if (typeof o === "number" && ["ms", "s", "sec", "secs", "seconds", "min", "mins", "minutes"].includes(n.name)) {
          const scale = n.name === "ms" ? 1 : /min/.test(n.name) ? 60000 : 1000;
          return new Map([["ms", o * scale]]);
        }
        if (o instanceof Map) return o.get(n.name) ?? null;
        if (o && o[STRUCT]) {
          const privSet = o.__private || PRIVATE_FIELDS.get(o.type);
          if (privSet && privSet.has(n.name) && CALL_OWNER[CALL_OWNER.length - 1] !== o.type) {
            throw new OrcaError("E1206", `${n.name} is private to ${o.type}`, n.line);
          }
          return o.fields.get(n.name) ?? null;
        }
        if (typeof o === "string" && n.name === "len") return [...o].length;
        if (Array.isArray(o) && n.name === "len") return o.length;
        /* a namespace: an enum name holding its variants, or a builtin that carries helpers */
        if (o && o[FN] && o.native && typeof o.native === "function" && Object.prototype.hasOwnProperty.call(o.native, n.name)) {
          return { [FN]: true, name: n.name, native: o.native[n.name] };
        }
        if (o && typeof o === "function" && typeof o[n.name] === "function") return { [FN]: true, name: n.name, native: o[n.name] };
        if (o && o.native && typeof o.native === "object" && typeof o.native[n.name] === "function") {
          return { [FN]: true, name: n.name, native: o.native[n.name] };
        }
        if (o && typeof o === "object" && typeof o[n.name] === "function") return { [FN]: true, name: n.name, native: o[n.name] };
        if (o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, n.name)) return o[n.name];
        /* the book writes some zero-argument methods without parentheses: items.is_empty */
        if ((Array.isArray(o) || typeof o === "string" || o instanceof Map) &&
            ["is_empty", "first", "last", "len", "size", "count", "keys", "values", "sum"].includes(n.name)) {
          try { return methodCall(o, n.name === "size" ? "len" : n.name, [], n.line); } catch { /* fall through to null */ }
        }
        return null;
      }
      case "range": {
        if (n.to === null) throw new OrcaError("E1306", "a range with no end only works inside brackets: xs[2..]", n.line, n.col);
        return [...walkRange(rangeOf(n, env))];
      }
      case "index": {
        const o = evalNode(n.obj, env);
        if (n.idx && n.idx.k === "range") {
          const size = typeof o === "string" ? [...o].length : Array.isArray(o) ? o.length : 0;
          /* -1 is the last place, in a slice as in an index */
          const place = (v) => { const k = Math.trunc(numeric(v)); return k < 0 ? Math.max(0, k + size) : k; };
          const a = n.idx.from ? place(evalNode(n.idx.from, env)) : 0;
          const b = n.idx.to ? place(evalNode(n.idx.to, env)) : size - 1;
          const end = n.idx.to && n.idx.exclusive ? b : b + 1;
          const step = n.idx.step ? Math.trunc(numeric(evalNode(n.idx.step, env))) : 1;
          if (step < 1) throw new OrcaError("E9003", "the step of a slice is 1 or more", n.line, n.col);
          const pick = (xs) => { const part = xs.slice(a, end); return step === 1 ? part : part.filter((_, k) => k % step === 0); };
          if (typeof o === "string") return pick([...o]).join("");
          if (Array.isArray(o)) return pick(o);
          throw new OrcaError("E1306", `${typeName(o)} cannot be sliced`, n.line);
        }
        const i = evalNode(n.idx, env);
        if (Array.isArray(o)) { const asked = numeric(i); const k = asked < 0 ? asked + o.length : asked; if (k < 0 || k >= o.length) throw new OrcaError("E1306", `index ${asked} is outside the list (length ${o.length})`, n.line); return o[k] ?? null; }
        if (o instanceof Map) return o.get(i) ?? (isFl(i) ? o.get(un(i)) : null) ?? null;
        if (typeof o === "string") return [...o].at(numeric(i)) ?? "";
        throw new OrcaError("E1306", `${typeName(o)} cannot be indexed`, n.line);
      }
      case "ptrtype": return { __ptrType: true };
      case "tryexpr": {
        const runHandler = (errValue) => {
          if (!n.handler.length) throw { [PROPAGATE]: new Result(false, errValue) };
          const inner = new Env(env);
          if (n.name) inner.define(n.name, errValue);
          let out = null;
          for (const st of n.handler) {
            if (st.k === "expr") { out = evalNode(st.value, inner); continue; }
            const res = execStmt(st, inner);
            if (res && res.signal) settled(res);
          }
          return out;
        };
        let value = null;
        try {
          for (const st of n.body) {
            if (st.k === "expr") { value = evalNode(st.value, env); continue; }
            const res = execStmt(st, env);
            if (res && res.signal) settled(res);
          }
        } catch (e) {
          /* `?` inside the try block is what the catch clause is for */
          if (e && e[PROPAGATE]) return runHandler(e[PROPAGATE].value);
          throw e;
        }
        if (value instanceof Result && !value.ok) return runHandler(value.value);
        return value instanceof Result ? value.value : value;
      }
      case "call": {
        const fn = evalNode(n.fn, env);
        const args = n.args.map((a) => (a.k === "spread" ? { __spread: evalNode(a.value, env) } : evalNode(a, env)));
        const named = (n.named || []).map(([k, v]) => [k, evalNode(v, env)]);
        if (fn && fn[CTOR]) {
          const inst = makeStruct(fn[CTOR], args, Object.fromEntries(named), n.line);
          if (fn.__private && inst) inst.__private = fn.__private;
          return inst;
        }
        if (!fn || !fn[FN]) throw new OrcaError("E1305", `${n.fn.name || "that"} is not a function`, n.line);
        return callFunction(fn, args, named, n.line);
      }
      case "method": {
        const margs = n.args.map((a) => evalNode(a, env));
        /* a receiver that is not a place - a literal, a constructor or another
           call - has no storage to write back into */
        const receiverTemp = !["id", "member", "self"].includes(n.obj.k);
        if (n.named && n.named.length) margs.push({ __named: true, values: Object.fromEntries(n.named.map(([k, v]) => [k, evalNode(v, env)])) });
        if (n.into && n.obj.k === "id" && n.obj.name === "json" && n.name === "decode") {
          const read = methodCall(evalNode(n.obj, env), "decode", margs, n.line);
          if (!read.ok) return read;
          try { return new Result(true, shape(n.into, read.value, "", env)); }
          catch (e) { if (e instanceof OrcaError && e.code === "SHAPE") return new Result(false, e.message); throw e; }
        }
        return methodCall(evalNode(n.obj, env), n.name, margs, n.line, receiverTemp, n.col);
      }
      case "panic": {
        throw new OrcaError("E9000", `panic: ${fmt(n.value === null ? null : evalNode(n.value, env))}`, n.line);
      }
      case "tryop": {
        const v = evalNode(n.value, env);
        /* ? on an Option carries none out as well as an error Result */
        if (v === null || v === undefined) throw { [PROPAGATE]: { none: true } };
        if (v instanceof Result && !v.ok) throw { [PROPAGATE]: v };
        return v instanceof Result ? v.value : v;
      }
      default: throw new OrcaError("E1300", `cannot evaluate ${n.k}`, n.line);
    }
  }

  function makeStruct(decl, args, named = {}, line = 0) {
    const fields = new Map();
    const spread = args.find((a) => a && a.__spread);
    if (spread) {
      const base = spread.__spread;
      if (!base || !base[STRUCT] || base.type !== decl.name) {
        throw new OrcaError("E1507", `cannot update ${decl.name} from a different type`, line);
      }
      for (const [k, v] of base.fields) fields.set(k, cloneValue(v));
    }
    const declared = new Set(decl.fields.map((f) => f.name));
    for (const k of Object.keys(named)) {
      if (!declared.has(k)) throw new OrcaError("E1507", `${decl.name} has no field "${k}"`, line);
    }
    decl.fields.forEach((f, i) => {
      const hasNamed = Object.prototype.hasOwnProperty.call(named, f.name);
      const v = hasNamed ? named[f.name] : i < args.length && !(args[i] && args[i].__spread) ? args[i] : f.def ? evalNode(f.def, globals) : (fields.has(f.name) ? fields.get(f.name) : null);
      fields.set(f.name, v);
    });
    return { [STRUCT]: true, type: decl.name, fields };
  }

  // Orca structs are values: binding one copies it, so later writes stay local.
  function cloneValue(v) {
    if (v && v[STRUCT]) {
      const fields = new Map();
      for (const [k, x] of v.fields) fields.set(k, cloneValue(x));
      return { [STRUCT]: true, type: v.type, fields };
    }
    if (Array.isArray(v)) { const out2 = v.map(cloneValue); if (v[TUPLE]) out2[TUPLE] = true; return out2; }
    if (v instanceof Map) { const m = new Map(); for (const [k, x] of v) m.set(k, cloneValue(x)); return m; }
    return v;
  }

  function matchPattern(pat, value, env) {
    switch (pat.k) {
      case "wild": return true;
      case "alt": return pat.pats.some((p) => matchPattern(p, value, env));
      case "range": return typeof value === "number" && (pat.exclusive ? value >= pat.from && value < pat.to : value >= pat.from && value <= pat.to);
      case "bind": env.define(pat.name, value); return true;
      case "lit": return same(value, pat.v);
      case "some": return value !== null && matchPattern(pat.inner, value, env);
      case "variant": {
        if (value instanceof Result && (pat.name === "ok" || pat.name === "err")) {
          return value.ok === (pat.name === "ok") && (!pat.fields.length || matchPattern(pat.fields[0], value.value, env));
        }
        if (!value || !value[VARIANT] || value.name !== pat.name) return false;
        return pat.fields.every((p, i) => matchPattern(p, value.fields[i], env));
      }
      case "tuple": return Array.isArray(value) && pat.items.every((p, i) => matchPattern(p, value[i], env));
      case "listpat": {
        if (!Array.isArray(value) || value.length < pat.items.length) return false;
        if (!pat.rest && value.length !== pat.items.length) return false;
        if (!pat.items.every((p, i) => matchPattern(p, value[i], env))) return false;
        if (pat.rest) env.define(pat.rest, value.slice(pat.items.length));
        return true;
      }
      case "structpat": {
        if (!value || !value[STRUCT] || value.type !== pat.name) return false;
        return pat.fields.every(([fname, p]) => matchPattern(p, value.fields.get(fname), env));
      }
      default: return false;
    }
  }

  function evalMatch(n, env) {
    const subject = evalNode(n.subject, env);
    for (const arm of n.arms) {
      const local = new Env(env);
      if (matchPattern(arm.pat, subject, local)) {
        if (arm.guard && !truthy(evalNode(arm.guard, local), n.line)) continue;
        return Array.isArray(arm.body) ? execBlock(arm.body, local) : evalNode(arm.body, local);
      }
    }
    throw new OrcaError("E1210", `no match arm covers ${fmt(subject)}`, n.line);
  }

  function runDefers(env) {
    while (env.defers.length) {
      const st = env.defers.pop();
      execStmt(st, env);
    }
  }

  function execBlock(body, env, isFunction = false) {
    const child = new Env(env);
    let last = null;
    try {
      for (const st of body) {
        const r = execStmt(st, child);
        if (r === BREAK || r === CONTINUE || (r && (r.signal === "return" || r.signal === "break"))) return r;
        if (r !== undefined) last = r;
      }
      return last;
    } finally {
      runDefers(child);
    }
  }

  /* step by step: what a reader could see just before each line runs */
  const trace = opts.trace || null;
  const ours = trace && new Set(globals.vars.keys());
  function look(line, env) {
    if (trace.steps.length >= trace.max) { trace.cut = true; return; }
    const scopes = [], seen = new Set();
    let inside = "", count = 0;
    for (let e = env; e; e = e.parent) {
      if (e.call && !inside) inside = e.call;
      const here = [];
      for (const [k, v] of e.vars) {
        if (seen.has(k) || k.startsWith("__") || (e === globals && ours.has(k)) || (v && v[FN]) || typeof v === "function" || count >= 40) continue;
        seen.add(k);
        let text; try { text = fmt(v); } catch { text = "…"; }
        here.push([k, text.length > 240 ? text.slice(0, 240) + "…" : text, typeName(v)]);
        count++;
      }
      scopes.unshift(here);
    }
    trace.steps.push({ line, in: inside, vars: scopes.flat(), out: out.length });
  }

  function execStmt(st, env) {
    if (++steps > limit) throw new OrcaError("E9001", "the program ran too long", 0);
    if (trace && st.line && !["fn", "struct", "enum", "impl", "trait"].includes(st.k)) look(st.line, env);
    try {
      return execStmtInner(st, env);
    } catch (e) {
      if (e && e[FLOW]) return e[FLOW];
      if (e instanceof OrcaError) {
        if (!e.line) e.line = st.line || 0;
        if (!e.col) e.col = st.col || 0;
      }
      throw e;
    }
  }

  function execStmtInner(st, env) {
    switch (st.k) {
      case "let": {
        const v = cloneValue(evalNode(st.value, env));
        env.define(st.name, v);
        /* a name keeps the type it started with: `count = "five"` on an Int is
           the mistake lesson 2.5 is about */
        env.define("__type:" + st.name, st.value && st.value.k === "some" ? "Option" : typeName(v));
        /* what a call or a lookup gives back may be none next time, so ?? stays welcome */
        if (st.value && ["call", "method", "index", "member", "match", "ifexpr", "id", "pipemethod"].includes(st.value.k) || (st.value && st.value.k === "bin" && st.value.op === "|>")) env.define("__may:" + st.name, true);
        return undefined;
      }
      case "letpat": {
        const v = cloneValue(evalNode(st.value, env));
        if (!matchPattern(st.pat, v, env)) {
          const want = st.pat.items.length;
          throw new OrcaError("E1211", Array.isArray(v) ? `this let expects ${want}${st.pat.rest ? " or more" : ""} item${want === 1 ? "" : "s"}, the list has ${v.length}` : `this let expects a list, found ${typeName(v)}`, st.line, st.col);
        }
        return undefined;
      }
      case "multiassign": {
        let values = st.values.map((x) => evalNode(x, env));
        if (values.length === 1) {
          if (!Array.isArray(values[0]) || values[0].length !== st.targets.length) throw new OrcaError("E1211", `${st.targets.length} names on the left need ${st.targets.length} values on the right`, st.line, st.col);
          values = [...values[0]];
        }
        st.targets.forEach((target, i) => execStmtInner({ k: "assign", target, op: "=", value: { k: "lit", v: values[i] }, line: st.line, col: st.col }, env));
        return undefined;
      }
      case "repeat": {
        const times = Math.trunc(numeric(evalNode(st.count, env)));
        for (let i = 0; i < times; i++) {
          const r = execBlock(st.body, env);
          if (r === BREAK) break;
          if (r && r.signal === "break") { if (!r.label || r.label === st.label) break; return r; }
          if (r && r.signal === "return") return r;
        }
        return undefined;
      }
      case "letdestr": {
        const v = evalNode(st.value, env);
        st.names.forEach((nm, i) => {
          const val = st.tuple
            ? (Array.isArray(v) ? v[i] ?? null : null)
            : (v instanceof Map ? (v.has(nm) ? v.get(nm) : null) : v && v.fields ? v.fields.get(nm) ?? null : null);
          env.define(nm, cloneValue(val));
        });
        return undefined;
      }
      case "const": env.defineConst(st.name, evalNode(st.value, env)); return undefined;
      case "assign": {
        /* `name: Type = value` is a new binding in this scope, not a reassignment */
        if (st.decl && st.target && st.target.k === "id") {
          const v = evalNode(st.value, env);
          env.define(st.target.name, v);
          env.define("__type:" + st.target.name, typeName(v));
          return undefined;
        }
        /* the right side runs once, whatever the checks below need it for */
        const rhs = evalNode(st.value, env);
        if (st.target && st.target.k === "id") {
          const key = "__type:" + st.target.name;
          /* only the binding in this scope: a shadowed name keeps its own type */
          let scope = env, want = null;
          while (scope && !scope.vars.has(key)) scope = scope.parent;
          want = scope ? scope.vars.get(key) : null;
          if (want) {
            const got = typeName(rhs);
            /* a name that started as none, or as an Option, takes its type later */
            if (want === "None" || want === "Option") {
              if (want === "None" && rhs !== null) scope.vars.set(key, got);
            } else if (rhs === null && scope.vars.has("__may:" + st.target.name)) {
              /* it came from a lookup, so none was always one of its answers */
            } else if (got !== want && !(want === "Float" && got === "Int")) {
              const nice = (x) => (x === "Str" ? "String" : x);
              throw new OrcaError("E1203", `expected ${nice(want)}, found ${nice(got)}`, st.line);
            }
          }
        }
        if (st.target.k === "index") {
          const obj = evalNode(st.target.obj, env);
          const idx = evalNode(st.target.idx, env);
          const OPS2 = { "+=": "+", "-=": "-", "*=": "*", "/=": "/", "%=": "%" };
          const fresh = (cur) => (st.op && st.op !== "=" ? arith(OPS2[st.op], cur, rhs, st.line, st.col) : rhs);
          if (obj instanceof Map) { const key = String(idx); obj.set(key, fresh(obj.has(key) ? obj.get(key) : null)); return undefined; }
          if (Array.isArray(obj)) {
            const asked = numeric(idx);
            const i = asked < 0 ? asked + obj.length : asked;
            if (i < 0 || (st.op !== "=" && st.op && i >= obj.length)) throw new OrcaError("E1306", `index ${asked} is outside the list (length ${obj.length})`, st.line);
            while (obj.length < i) obj.push(null);
            obj[i] = fresh(obj[i]);
            return undefined;
          }
          throw new OrcaError("E1307", `cannot assign into ${typeName(obj)}`, st.line);
        }
        if (st.target.k === "member") {
          const isSelf = st.target.obj && st.target.obj.k === "id" && st.target.obj.name === "self";
          if (isSelf && CALL_OWNER.length && CALL_MUT[CALL_MUT.length - 1] === false) {
            throw new OrcaError("E1505", `this method takes self, so it cannot change ${st.target.name}; declare it mut self`, st.line);
          }
          const obj = evalNode(st.target.obj, env);
          let v = rhs;
          /* `self.balance += n` is a read, an add and a write, like the plain form */
          if (st.op && st.op !== "=") {
            const cur = obj && obj[STRUCT] ? obj.fields.get(st.target.name)
              : obj instanceof Map ? obj.get(st.target.name) : null;
            const op = { "+=": "+", "-=": "-", "*=": "*", "/=": "/", "%=": "%" }[st.op];
            v = evalNode({ k: "bin", op, left: { k: "lit", v: cur }, right: { k: "lit", v }, line: st.line }, env);
          }
          if (obj && obj[STRUCT]) { obj.fields.set(st.target.name, v); return undefined; }
          if (obj instanceof Map) { obj.set(st.target.name, v); return undefined; }
          throw new OrcaError("E1307", `${typeName(obj)} has no field "${st.target.name}"`, st.line);
        }
        if (st.target.k !== "id") throw new OrcaError("E1307", "only a name can be assigned", st.line);
        if (!env.has(st.target.name)) env.assign(st.target.name, null, st.line, st.col);
        const cur = env.get(st.target.name);
        let v = rhs;
        if (st.op !== "=") {
          const n = { "+=": "+", "-=": "-", "*=": "*", "/=": "/", "%=": "%" }[st.op];
          v = evalNode({ k: "bin", op: n, left: { k: "lit", v: cur }, right: { k: "lit", v }, line: st.line }, env);
        }
        if (!env.has(st.target.name)) throw new OrcaError("E1301", `"${st.target.name}" is not defined; declare it with let`, st.line);
        env.assign(st.target.name, v, st.line, st.col);
        return undefined;
      }
      case "test": {
        try {
          execBlock(st.body, env);
          TESTS.push({ name: st.name, ok: true });
        } catch (e) {
          if (!(e instanceof OrcaError)) throw e;
          TESTS.push({ name: st.name, ok: false, message: e.message });
        }
        return undefined;
      }
      case "extern": {
        const lang = String(st.lang || "js");
        env.define(st.name, {
          [FN]: true,
          name: st.name,
          native: (...a) => {
            const real = lang === "js" || lang === "javascript" || lang === "ts" || lang === "typescript";
            if (real) {
              const fn = JS_BRIDGE[st.name];
              if (fn) return fn(...a);
              return new Result(false, `the host has no js function "${st.name}"`);
            }
            /* every other language is a documented simulation in the browser */
            return new Map([
              ["value", `${st.name}(${a.map(fmt).join(", ")}) from ${lang}`],
              ["lang", lang],
              ["simulated", true],
            ]);
          },
        });
        return undefined;
      }
      case "use": {
        const path = st.path;
        if (/^std\./.test(path)) return undefined;
        const bare = path.replace(/^\.\//, "").replace(/\.orca$/, "");
        const candidates = [path, "./" + bare + ".orca", bare + ".orca", path + ".orca"];
        let src = null;
        for (const c of candidates) if (MEMFS.has(c)) { src = MEMFS.get(c); break; }
        /* a module this runner cannot see (a file the lesson did not create) leaves
           the program as it was, the way a stub import would */
        if (src === null) return undefined;
        const modEnv = new Env(globals);
        const ast = parse(String(src));
        const declKinds = ["fn", "struct", "enum", "impl", "const", "trait"];
        for (const m of ast) if (declKinds.includes(m.k)) execStmt(m, modEnv);
        for (const m of ast) if (!declKinds.includes(m.k)) execStmt(m, modEnv);
        const exported = st.names && st.names.length
          ? st.names
          : [...modEnv.vars.keys()].filter((k) => !k.startsWith("__"));
        for (const n of exported) {
          if (!modEnv.vars.has(n)) throw new OrcaError("E5103", `${path} does not export ${n}`, st.line);
          const v = modEnv.vars.get(n);
          if (v && v.__private === true) throw new OrcaError("E5102", `${n} is private to ${path}`, st.line);
          env.define(n, v);
        }
        return undefined;
      }
      case "fn": env.define(st.name, { [FN]: true, name: st.name, params: st.params, body: st.body, closure: env, bounds: st.bounds, ret: st.ret, __private: !!st.priv }); return undefined;
      case "say": {
        const parts = st.values ? st.values.map((v) => show(evalNode(v, env))) : [show(evalNode(st.value, env))];
        out.push(parts.join(""));
        return undefined;
      }
      case "expr": return st.value && st.value.k === "match" ? evalMatch(st.value, env) : evalNode(st.value, env);
      case "return": return { signal: "return", value: st.value ? evalNode(st.value, env) : null };
      case "break": return st.label ? { signal: "break", label: st.label } : BREAK;
      case "continue": return CONTINUE;
      case "if": {
        if (truthy(evalNode(st.cond, env), st.line)) return execBlock(st.then, env);
        if (st.alt) return execBlock(st.alt, env);
        return undefined;
      }
      case "while": {
        let guard = 0;
        while (truthy(evalNode(st.cond, env), st.line)) {
          if (++guard > 200000) throw new OrcaError("E9001", "this loop never ends", st.line);
          const r = execBlock(st.body, env);
          if (r === BREAK) break;
          if (r && r.signal === "break") { if (!r.label || r.label === st.label) break; return r; }
          if (r === CONTINUE) continue;
          if (r && r.signal === "return") return r;
        }
        return undefined;
      }
      case "loop": {
        let guard = 0;
        for (;;) {
          if (++guard > 200000) throw new OrcaError("E9001", "this loop never ends", st.line);
          const r = execBlock(st.body, env);
          if (r === BREAK) break;
          if (r && r.signal === "break") { if (!r.label || r.label === st.label) break; return r; }
          if (r && r.signal === "return") return r;
        }
        return undefined;
      }
      case "for": {
        /* `for i in 1..n` counts: building a list of n numbers is the one thing
           a loop over a range must not do */
        if (st.iter && st.iter.k === "range" && (!st.names || st.names.length <= 1)) {
          for (const i of walkRange(rangeOf(st.iter, env))) {
            const local = new Env(env);
            local.define(st.name, i);
            const r = execBlock(st.body, local);
            if (r === BREAK) break;
            if (r && r.signal === "break") { if (!r.label || r.label === st.label) break; return r; }
            if (r && r.signal === "return") return r;
          }
          return undefined;
        }
        const it = evalNode(st.iter, env);
        let at = 0;
        for (const v of itemsOf(it)) {
          const local = new Env(env);
          bindLoop(local, st.names && st.names.length ? st.names : [st.name], v, at++, true);
          const r = execBlock(st.body, local);
          if (r === BREAK) break;
          if (r && r.signal === "break") { if (!r.label || r.label === st.label) break; return r; }
          if (r && r.signal === "return") return r;
        }
        return undefined;
      }
      case "try": {
        try { return execBlock(st.body, env); }
        catch (e) {
          if (e instanceof OrcaError) {
            const local = new Env(env);
            if (st.name) local.define(st.name, e.message);
            return execBlock(st.handler, local);
          }
          throw e;
        }
      }
      case "defer": env.defers.push(st.body); return undefined;
      case "panic": throw new OrcaError("E9000", `panic: ${st.value ? fmt(evalNode(st.value, env)) : ""}`, st.line);
      case "block": return execBlock(st.body, env);
      case "struct": {
        structs.set(st.name, st);
        const ctor = { [FN]: true, name: st.name, [CTOR]: st };
        ctor.__private = new Set((st.fields || []).filter((f) => f.priv).map((f) => f.name));
        PRIVATE_FIELDS.set(st.name, ctor.__private);
        env.define(st.name, ctor);
        return undefined;
      }
      case "enum": {
        /* Variants are usable bare (Circle) and qualified (Shape.Circle), the
           way the book writes them, with positional or named arguments. */
        const ns = {};
        for (const v of st.variants) {
          const vname = typeof v === "string" ? v : v.name;
          const vfields = (typeof v === "string" ? [] : v.fields) || [];
          const ctor = {
            [FN]: true, name: vname, fieldNames: vfields,
            native: (...a) => {
              const last = a[a.length - 1];
              let vals = a;
              if (last && typeof last === "object" && last.__named) {
                const named = last.values;
                vals = vfields.map((f) => (f in named ? named[f] : null));
              }
              return { [VARIANT]: true, of: st.name, name: vname, fields: vals, fieldNames: vfields, parens: true };
            },
          };
          const unit = vfields.length === 0;
          const value = unit ? { [VARIANT]: true, of: st.name, name: vname, fields: [], fieldNames: [] } : ctor;
          env.define(vname, value);
          ns[vname] = value;
        }
        env.define(st.name, ns);
        return undefined;
      }
      case "trait": {
        const m = new Map();
        for (const fn of st.methods) m.set(fn.name, { hasDefault: (fn.body || []).length > 0, fn });
        /* a trait with a generic method or a `Self` return cannot be a dyn object */
        m.objectSafe = st.methods.every((fn) => !(fn.bounds && fn.bounds.size) && !/\bSelf\b/.test(String(fn.ret || "")));
        m.unsafeMethod = (st.methods.find((fn) => (fn.bounds && fn.bounds.size) || /\bSelf\b/.test(String(fn.ret || ""))) || {}).name || null;
        TRAITS.set(st.name, m);
        return undefined;
      }
      case "impl": {
        /* orphan rule: an impl needs the trait or the type declared in this program */
        if (st.trait) {
          let typeKnown = false;
          try { const g = globals.get(st.target); typeKnown = !!(g && g[CTOR]); } catch { typeKnown = false; }
          if (!typeKnown && !TRAITS.has(st.trait)) {
            throw new OrcaError("E1509", `impl ${st.trait} for ${st.target}: neither is declared here`, st.line);
          }
        }
        let m = METHOD_TABLE.get(st.target);
        if (!m) { m = new Map(); METHOD_TABLE.set(st.target, m); }
        for (const fn of st.methods) m.set(fn.name, { [FN]: true, name: fn.name, params: fn.params, body: fn.body, closure: env, __owner: st.target,
          __mutSelf: !!(fn.params && fn.params[0] && fn.params[0].mut) });
        if (st.trait) {
          if (!TRAIT_IMPLS.has(st.trait)) TRAIT_IMPLS.set(st.trait, new Set());
          const set = TRAIT_IMPLS.get(st.trait);
          if (set.has(st.target)) {
            throw new OrcaError("E1501", `${st.trait} is already implemented for ${st.target}`, st.line);
          }
          set.add(st.target);
          /* every trait method without a default must be implemented */
          const t = TRAITS.get(st.trait);
          if (t) {
            for (const [mname, entry] of t) {
              const own = st.methods.find((fn) => fn.name === mname);
              if (!own) {
                if (!entry.hasDefault) {
                  throw new OrcaError("E1503", `${st.target} is missing ${st.trait}.${mname}`, st.line);
                }
                continue;
              }
              const want = entry.fn;
              const norm = (x) => String(x || "").replace(/\s+/g, "");
              const genericTraitMethod = want.bounds && want.bounds.size;
              if (!genericTraitMethod && (norm(want.ret) !== norm(own.ret) || (want.params || []).length !== (own.params || []).length)) {
                throw new OrcaError("E1504", `${st.target}.${mname} does not match ${st.trait}.${mname}`, st.line);
              }
            }
          }
        }
        /* hang the method table on the type itself so static calls and dyn
           dispatch can reach it without closing over the interpreter */
        try {
          const ctor = env.get(st.target);
          if (ctor) { ctor.__methods = m; ctor.__traits = TRAIT_IMPLS; }
        } catch (e) {}
        return undefined;
      }
      case "pass": return undefined;
      default: return undefined;
    }
  }

  try {
    const program = parse(src);
    for (const st of program) {
      if (st && ["fn", "struct", "enum", "impl", "const", "trait"].includes(st.k)) execStmt(st, globals);
    }
    const main = globals.vars.get("main");
    if (main && main[FN]) callFunction(main, [], [], 0);
    else for (const st of program) {
      if (st && ["fn", "struct", "enum", "impl", "const"].includes(st.k)) continue;
      const r = execStmt(st, globals);
      if (r && r.signal === "return") break;
      lastWasExpr = Boolean(st && st.k === "expr");
      if (lastWasExpr) lastValue = r;
    }
    /* test blocks stay quiet in a normal run; `orca test` asks for the summary */
    if (TESTS.length) {
      const failed = TESTS.filter((x) => !x.ok);
      if (opts && opts.reportTests) {
        out.push(failed.length ? `✗ ${failed.length} of ${TESTS.length} tests failed: ${failed.map((x) => x.name).join(", ")}` : `✓ ${TESTS.length} test${TESTS.length === 1 ? "" : "s"} passed`);
      }
      if (failed.length) {
        return { ok: false, out, error: { code: "E9000", message: `test "${failed[0].name}" failed: ${failed[0].message}`, line: null } };
      }
    }
    if (trace) { const n = trace.steps.length; look(0, globals); if (trace.steps.length > n) trace.end = trace.steps.pop().vars; }
    if (session) {
      session.globals = globals;
      session.memfs = MEMFS;
      session.db = DB_STORE;
    }
    const result = { ok: true, out, error: null };
    if (lastWasExpr) result.value = lastValue === undefined ? null : lastValue;
    return result;
  } catch (e) {
    if (e instanceof OrcaError) return { ok: false, out, error: { code: e.code, message: e.message, line: e.line || null, col: e.col || null, len: e.len || null, suggestion: e.suggestion || null } };
    if (e && e[PROPAGATE]) return { ok: false, out, error: { code: "E1401", message: `an error was propagated with ? but main does not return Result: ${fmt(e[PROPAGATE])}`, line: null } };
    return { ok: false, out, error: { code: "E9000", message: String(e && e.message ? e.message : e), line: null } };
  }
}

/* The program one line at a time: { ok, out, error, steps: [{ line, in, vars: [[name, value, type]], out }], cut }.
   A step is the moment before its line runs; `out` is how many lines were printed by then, and the last step has
   line 0: the end. `cut` says that the program went on past `max` steps. */
export function steps(src, opts = {}) {
  const trace = { steps: [], max: opts.max || 2000, cut: false };
  const r = run(src, { ...opts, trace });
  const last = trace.steps[trace.steps.length - 1];
  if (!trace.cut && last) trace.steps.push({ line: r.error ? r.error.line || last.line : 0, in: "", vars: trace.end || last.vars, out: r.out.length, error: Boolean(r.error) });
  return { ok: r.ok, out: r.out, error: r.error, steps: trace.steps, cut: trace.cut };
}

/* ---------------------------------------------------------------- errors
   An error carries a code, a line and a column. explain() turns that into two
   sentences in the reader's language, and formatError() draws the source line
   with a caret under the place at fault. */

const ERROR_TEXT = {
  E0004: {
    en: { what: "This line is indented with a tab.", fix: "Indent with spaces instead: four spaces for each level." },
    ar: { what: "السطر ده متزحزح بـ Tab.", fix: "استخدم مسافات بدل الـTab: أربع مسافات لكل مستوى." },
  },
  E0005: {
    en: { what: "This character does not mean anything in Orca.", fix: "Remove it, or replace it with the punctuation the line needs." },
    ar: { what: "الحرف ده مش جزء من لغة أوركا.", fix: "امسحه، أو بدّله بعلامة الترقيم اللي السطر محتاجها." },
  },
  E0007: {
    en: { what: "This line is indented at a depth that matches no open block.", fix: "Line the indentation up with the block it belongs to, four spaces per level." },
    ar: { what: "زحزحة السطر ده مش مطابقة لأي بلوك مفتوح.", fix: "ظبّط المسافات على البلوك اللي السطر بيتبعه، أربع لكل مستوى." },
  },
  E0009: {
    en: { what: "A string starts here and never ends.", fix: "Close it with the same quote it opened with." },
    ar: { what: "نص بيبدأ هنا وما بيتقفلش.", fix: "اقفله بنفس علامة التنصيص اللي اتفتح بيها." },
  },
  E0010: {
    en: { what: "An interpolation ${...} inside a string is never closed.", fix: "Add the closing } where the expression ends." },
    ar: { what: "التعبير ${...} جوه النص ما اتقفلش.", fix: "حط الـ} في آخر التعبير." },
  },
  E0012: {
    en: { what: "An empty ${} interpolation.", fix: "Put an expression between the braces, or remove them." },
    ar: { what: "تعبير ${} فاضي.", fix: "حط تعبير بين القوسين، أو شيلهم." },
  },
  E0013: {
    en: { what: "The expression inside ${...} does not parse.", fix: "Fix the expression inside the string; it is ordinary Orca code." },
    ar: { what: "التعبير اللي جوه ${...} مش صحيح.", fix: "صلّح التعبير جوه النص، هو كود أوركا عادي." },
  },
  E0020: {
    en: { what: "The line ends in a different place than the grammar expects.", fix: "Write the token the message names, right where the caret points." },
    ar: { what: "السطر بينتهي في مكان غير اللي القواعد متوقعاه.", fix: "اكتب الرمز اللي الرسالة بتقوله، بالظبط عند مكان المؤشر." },
  },
  E0022: {
    en: { what: "This line opens a block, but the next line is not indented.", fix: "Indent the body under it by four spaces." },
    ar: { what: "السطر ده بيفتح بلوك، والسطر اللي بعده مش متزحزح.", fix: "زحزح جسم البلوك تحته بأربع مسافات." },
  },
  E0023: {
    en: { what: "A for loop is missing its \"in\".", fix: "Write it as: for item in items" },
    ar: { what: "حلقة for ناقصها كلمة in.", fix: "اكتبها كده: for item in items" },
  },
  E0024: {
    en: { what: "match needs its arms on indented lines.", fix: "Indent the arms under the match line." },
    ar: { what: "match محتاج فروعه في سطور متزحزحة.", fix: "زحزح الفروع تحت سطر match." },
  },
  E0025: {
    en: { what: "A match arm has no \"then\".", fix: "Write each arm as: pattern then result" },
    ar: { what: "فرع match ناقصه then.", fix: "اكتب كل فرع كده: pattern then result" },
  },
  E0026: {
    en: { what: "This token cannot begin an expression.", fix: "Check what comes before it: an operator may be missing, or a value." },
    ar: { what: "الرمز ده مايصحّش يبدأ تعبير.", fix: "بص على اللي قبله: ممكن يكون ناقص عامل أو قيمة." },
  },
  E0027: {
    en: { what: "The parser did not expect this token here.", fix: "Check the line before it: a value, a comma or a closing bracket may be missing." },
    ar: { what: "المحلل مش متوقع الرمز ده هنا.", fix: "راجع السطر اللي قبله: ممكن تكون ناقصة قيمة أو فاصلة أو قوس قافل." },
  },
  E0028: {
    en: { what: "A one-line if needs \"then\".", fix: "Write: if condition then value else other" },
    ar: { what: "الـif في سطر واحد محتاج then.", fix: "اكتبها: if condition then value else other" },
  },
  E0030: {
    en: { what: "This token cannot be part of a pattern.", fix: "A pattern is a literal, a range, _, a name, or a list or struct shape." },
    ar: { what: "الرمز ده مايصحّش يكون جزء من نمط.", fix: "النمط بيكون قيمة أو مدى أو _ أو اسم أو شكل list أو struct." },
  },
  E1202: {
    en: { what: "A condition is not a Bool.", fix: "Compare instead of testing a value directly: write x != 0 or x == \"\"." },
    ar: { what: "الشرط مش Bool.", fix: "اعمل مقارنة بدل ما تختبر القيمة على طول: اكتب x != 0 أو x == \"\"." },
  },
  E1203: {
    en: { what: "A value has the wrong type for what the code declares.", fix: "Convert it first, for example with int(x) or str(x)." },
    ar: { what: "القيمة نوعها غلط بالنسبة لما الكود بيقول عليه.", fix: "حوّلها الأول، مثلاً بـ int(x) أو str(x)." },
  },
  E1206: {
    en: { what: "This field is private to its struct.", fix: "Add a method on the struct that returns or changes it, and call that." },
    ar: { what: "الحقل ده private جوه الـstruct.", fix: "ضيف method على الـstruct ترجّعه أو تعدّله، ونادي عليها." },
  },
  E1210: {
    en: { what: "No match arm covers this value.", fix: "Add an arm with _ then ... so every value is covered." },
    ar: { what: "مفيش فرع match بيغطي القيمة دي.", fix: "ضيف فرع _ then ... عشان كل القيم تتغطى." },
  },
  E1211: {
    en: { what: "The names on the left and the values on the right do not match in number.", fix: "Write one name for each value, or catch what is left with ...rest." },
    ar: { what: "عدد الأسماء على الشمال مش نفس عدد القيم على اليمين.", fix: "اكتب اسم لكل قيمة، أو لمّ الباقي بـ ...rest." },
  },
  E1300: {
    en: { what: "The engine does not know how to evaluate this node.", fix: "This is a bug in the engine rather than in the program: report it." },
    ar: { what: "المحرك مش عارف ينفّذ العقدة دي.", fix: "ده باج في المحرك نفسه مش في برنامجك: بلّغ بيه." },
  },
  E1301: {
    en: { what: "A name is used here, and the program never declares it.", fix: "Declare it first with let, or fix the spelling." },
    ar: { what: "اسم مستخدم هنا والبرنامج ما عرّفوش.", fix: "عرّفه الأول بـ let، أو صلّح الإملاء." },
  },
  E1302: {
    en: { what: "This name was declared with const, so its value is fixed.", fix: "Declare it with let if it has to change, or give the new value its own name." },
    ar: { what: "الاسم ده متعرّف بـ const، فقيمته ثابتة.", fix: "عرّفه بـ let لو لازم يتغير، أو خلّي القيمة الجديدة في اسم جديد." },
  },
  E1303: {
    en: { what: "This value has no such method.", fix: "Check the method name, or convert the value to the type that has it." },
    ar: { what: "القيمة دي ملهاش الدالة دي.", fix: "راجع اسم الدالة، أو حوّل القيمة للنوع اللي عنده الدالة." },
  },
  E1304: {
    en: { what: "This operator is not supported between these values.", fix: "Check the types on both sides; the same operator may work on other types." },
    ar: { what: "العامل ده مش مدعوم بين القيمتين دول.", fix: "راجع نوعي الطرفين؛ نفس العامل ممكن يشتغل مع أنواع تانية." },
  },
  E1305: {
    en: { what: "This operation cannot be carried out.", fix: "Guard it: check the divisor is not 0, and that the value really is a function." },
    ar: { what: "العملية دي ماينفعش تتنفذ.", fix: "احميها: اتأكد إن المقسوم عليه مش 0، وإن القيمة فعلًا دالة." },
  },
  E1306: {
    en: { what: "This index is outside the list.", fix: "Check the length first: if i < items.len() ..." },
    ar: { what: "الاندكس ده بره الـlist.", fix: "راجع الطول الأول: if i < items.len() ..." },
  },
  E1307: {
    en: { what: "This assignment does not point at something that can be changed.", fix: "Assign to a field the value really has, or to a plain name." },
    ar: { what: "التعيين ده مش بيشاور على حاجة ينفع تتغير.", fix: "عيّن لحقل موجود فعلًا، أو لاسم عادي." },
  },
  E1401: {
    en: { what: "An error travelled out with ?, but main does not return a Result.", fix: "Handle it with catch, or make the function return Result." },
    ar: { what: "خطأ خرج بـ?، لكن main مش بيرجع Result.", fix: "عالجه بـ catch، أو خلّي الدالة ترجع Result." },
  },
  E1402: {
    en: { what: "A Result and an Option are being mixed.", fix: "Return ok(...) or err(...) from a function that returns Result, and a plain value from one that returns an Option." },
    ar: { what: "في خلط بين Result وOption.", fix: "رجّع ok(...) أو err(...) من دالة بترجع Result، وقيمة عادية من دالة بترجع Option." },
  },
  E1403: {
    en: { what: "?? needs an Option or a Result on its left.", fix: "Use ?? only on a value that can be none or an err." },
    ar: { what: "?? محتاج Option أو Result على شماله.", fix: "استخدم ?? بس على قيمة ممكن تكون none أو err." },
  },
  E1404: {
    en: { what: "catch needs a Result.", fix: "Only a Result can be caught; check the value with if first." },
    ar: { what: "catch محتاج Result.", fix: "الـResult بس هو اللي يتعمله catch؛ افحص القيمة بـ if الأول." },
  },
  E1405: {
    en: { what: "The error type does not match what the function declares.", fix: "Return the error type the signature names, or change the signature." },
    ar: { what: "نوع الخطأ مش مطابق لما الدالة بتعلنه.", fix: "رجّع نوع الخطأ اللي التوقيع بيقوله، أو غيّر التوقيع." },
  },
  E1406: {
    en: { what: "try has no catch.", fix: "Add catch e ... after the block, or remove the try." },
    ar: { what: "try من غير catch.", fix: "ضيف catch e ... بعد البلوك، أو شيل الـtry." },
  },
  E1501: {
    en: { what: "This trait is implemented twice for the same type.", fix: "Keep one impl block per type and trait." },
    ar: { what: "الـtrait ده متعمله impl مرتين لنفس النوع.", fix: "سيب impl واحد لكل نوع وtrait." },
  },
  E1502: {
    en: { what: "This type has no such function.", fix: "Check the name; constructors are declared as fn new(...) inside impl." },
    ar: { what: "النوع ده مفيهوش الدالة دي.", fix: "راجع الاسم؛ الـconstructor بيتكتب fn new(...) جوه impl." },
  },
  E1503: {
    en: { what: "A trait method has no implementation for this type.", fix: "Add the missing method inside impl, or give the trait a default body." },
    ar: { what: "دالة trait مفيهاش تنفيذ للنوع ده.", fix: "ضيف الدالة الناقصة جوه impl، أو ادي الـtrait جسم افتراضي." },
  },
  E1504: {
    en: { what: "This implementation does not match the trait's signature.", fix: "Make the parameter and return types identical to the trait's." },
    ar: { what: "التنفيذ ده مش مطابق لتوقيع الـtrait.", fix: "خلّي أنواع الباراميترات والقيمة الراجعة زي الـtrait بالظبط." },
  },
  E1505: {
    en: { what: "This method changes self but takes it without mut.", fix: "Declare it fn name(mut self, ...)." },
    ar: { what: "الدالة دي بتغيّر self بس ماخداهوش mut.", fix: "اكتبها fn name(mut self, ...)." },
  },
  E1507: {
    en: { what: "This update does not fit the declared type.", fix: "Give every field the type the struct declares, or change the struct." },
    ar: { what: "التحديث ده مش مناسب للنوع المعلن.", fix: "ادي كل حقل النوع اللي الـstruct بيقوله، أو غيّر الـstruct." },
  },
  E1508: {
    en: { what: "This generic bound is not satisfied, or the trait cannot be used as dyn.", fix: "Implement the trait for the type, and keep trait methods free of self-less generics." },
    ar: { what: "الشرط على النوع العام مش متحقق، أو الـtrait مايصحّش يكون dyn.", fix: "اعمل impl للـtrait على النوع، وخلي دوال الـtrait من غير generics." },
  },
  E1509: {
    en: { what: "Neither the trait nor the type is declared in this module.", fix: "Implement the trait where one of the two lives." },
    ar: { what: "لا الـtrait ولا النوع متعرّفين في الموديول ده.", fix: "اعمل الـimpl في المكان اللي واحد منهم موجود فيه." },
  },
  E1510: {
    en: { what: "A mut self method is called on a temporary value.", fix: "Store it in a let first, then call the method on the name." },
    ar: { what: "دالة mut self بتتنادى على قيمة مؤقتة.", fix: "خزّنها في let الأول، وبعدين نادي الدالة على الاسم." },
  },
  E5102: {
    en: { what: "This name is private to its module.", fix: "Export it by declaring it without private, or add a public function that uses it." },
    ar: { what: "الاسم ده private جوه الموديول.", fix: "اعلنه من غير private، أو ضيف دالة عامة تستخدمه." },
  },
  E5103: {
    en: { what: "The module does not define this name.", fix: "Check the spelling, and that the file declares it at the top level." },
    ar: { what: "الموديول مش معرّف الاسم ده.", fix: "راجع الإملاء، وإن الملف معرّفه في المستوى الأعلى." },
  },
  E9000: {
    en: { what: "The program stopped itself: an assertion failed or panic was called.", fix: "Read the message above it, then fix the value or the expectation." },
    ar: { what: "البرنامج وقف نفسه: تأكيد فشل أو panic اتنادى.", fix: "اقرا الرسالة فوقيه، وصلّح القيمة أو التوقع." },
  },
  E9001: {
    en: { what: "The program ran longer than it is allowed to.", fix: "Look for a loop that never ends, or a recursion without a base case." },
    ar: { what: "البرنامج اشتغل أطول من المسموح.", fix: "دوّر على حلقة مالهاش نهاية، أو recursion من غير حالة توقف." },
  },
  E9002: {
    en: { what: "This host cannot do what the program asked for.", fix: "Run it where the capability exists, or guard the call." },
    ar: { what: "البيئة دي مش قادرة تعمل اللي البرنامج طلبه.", fix: "شغّله في بيئة فيها الإمكانية، أو احمي النداء." },
  },
  E9003: {
    en: { what: "A standard library call was given something it cannot use.", fix: "Read the call's arguments: the message names what was wrong." },
    ar: { what: "دالة مكتبة واخدة حاجة مش صالحة.", fix: "راجع مدخلات النداء: الرسالة بتقول إيه الغلط بالظبط." },
  },
};

const LABELS = {
  en: { error: "error", warn: "warning", what: "what happened", fix: "what to do", did: "Did you mean", end: "?" },
  ar: { error: "خطأ", warn: "تحذير", what: "إيه اللي حصل", fix: "اعمل إيه", did: "يمكن تقصد", end: "؟" },
};

const LINT_TEXT = {
  L1001: {
    en: { what: "This name is declared and then never read.", fix: "Use it, or remove the line that declares it." },
    ar: { what: "الاسم ده متعرّف وبعدها ما اتقريش ولا مرة.", fix: "استخدمه، أو امسح السطر اللي بيعرّفه." },
  },
  L1002: {
    en: { what: "A Result is returned here and nobody looks at it, so an error would pass silently.", fix: "Handle it: `let x = call() catch |e| ...`, `call()?`, or assert_ok(call())." },
    ar: { what: "دالة بترجع Result والنتيجة مش بيتعمل بيها حاجة، فالخطأ هيعدي في صمت.", fix: "عالجها: let x = call() catch |e| ...، أو call()?، أو assert_ok(call())." },
  },
  L1003: {
    en: { what: "This value is compared with none, but none is only what an Option can be.", fix: "For a Result use catch or ?, and for a plain value compare with what it can really be." },
    ar: { what: "القيمة دي بتتقارن بـnone، والـnone مالهاش معنى غير مع Option.", fix: "لو Result استخدم catch أو ?، ولو قيمة عادية قارنها بحاجة ممكن تكونها فعلًا." },
  },
  L1004: {
    en: { what: "This binding is declared with let and never changes.", fix: "Write const instead: it says the value stays, and the compiler can check it." },
    ar: { what: "المتغير ده متعرّف بـlet وعمره ما بيتغير.", fix: "اكتبه const: بيقول إن القيمة ثابتة، والمترجم يقدر يتأكد." },
  },
};

/* the closest name in a pool, so a typo is named instead of only rejected */
function closestFrom(name, pool) {
  const want = String(name);
  if (want.length < 3) return null;
  let best = null, bestScore = Infinity;
  let seen = 0;
  for (const candidate of pool) {
    if (++seen > 400) break;
    if (typeof candidate !== "string" || candidate === want || candidate.startsWith("__")) continue;
    if (Math.abs(candidate.length - want.length) > 2) continue;
    const d = editDistance(want.toLowerCase(), candidate.toLowerCase(), 3);
    if (d < bestScore) { bestScore = d; best = candidate; }
  }
  const limit = want.length <= 4 ? 1 : want.length <= 8 ? 2 : 3;
  return bestScore <= limit ? best : null;
}

function closestName(name, env) {
  const pool = [];
  for (let e = env; e && pool.length < 400; e = e.parent) {
    for (const k of e.vars.keys()) {
      if (typeof k !== "string" || k.startsWith("__")) continue;
      if (pool.length >= 400) break;
      pool.push(k);
    }
  }
  return closestFrom(name, pool);
}

const BUILTIN_METHODS = [
  "len", "upper", "lower", "trim", "split", "join", "contains", "replace", "chars", "reverse",
  "index_of", "repeat", "pad_start", "pad_end", "to_string", "format", "starts_with", "ends_with",
  "lines", "bytes_len", "to_int", "to_float", "strip_diacritics", "normalize_arabic",
  "to_arabic_digits", "to_latin_digits", "push", "pop", "peek", "insert", "remove", "remove_at",
  "get", "set", "slice", "map", "filter", "reduce", "sort", "sort_by", "find", "any", "all",
  "clear", "is_empty", "to_list", "keys", "values", "entries", "has", "first", "last", "take",
  "skip", "chunk", "sum", "min", "max", "flatten", "unique", "len_of",
  "words", "title", "capitalize", "trim_start", "trim_end", "center", "truncate", "slug", "distance",
  "is_digit", "is_alpha", "is_upper", "is_lower", "remove_prefix", "remove_suffix", "tally",
  "window", "pairs", "group_by", "partition", "take_while", "drop_while", "scan", "flat_map", "each",
  "min_by", "max_by", "average", "product", "none_of", "to_map", "zip_with", "without", "rotate",
  "transpose", "to_hex", "to_bin", "digits", "is_prime", "is_between", "map_values", "update",
  "invert", "sort_by_value", "sort_by_key", "find_key", "and_then", "map_err", "or_else", "distinct",
  "sorted", "sorted_by", "enumerate", "zip", "count", "get_or", "merge",
];

/* edit distance with a swap counted as one edit, so coutn finds count */
function editDistance(a, b, cap) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowBest = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      if (cur[j] < rowBest) rowBest = cur[j];
    }
    if (rowBest > cap) return cap + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

function pickLang(lang) {
  if (lang === "ar" || lang === "en") return lang;
  if (typeof lang === "string" && lang.toLowerCase().startsWith("ar")) return "ar";
  if (typeof navigator !== "undefined" && navigator && typeof navigator.language === "string" && navigator.language.toLowerCase().startsWith("ar")) return "ar";
  return "en";
}

/* two sentences: what happened, and what to do about it */
export function explainError(err, lang) {
  const code = err && err.code ? err.code : "E9000";
  const use = pickLang(lang);
  const labels = LABELS[use];
  const table = ERROR_TEXT[code] || LINT_TEXT[code];
  const entry = table ? (table[use] || table.en) : null;
  const message = String((err && err.message) || "");
  let what = entry ? entry.what : (use === "ar" ? "حصل خطأ في تنفيذ البرنامج." : "The program hit an error.");
  let fix = entry ? entry.fix : (use === "ar" ? "اقرا الرسالة وحدد مكان الغلط." : "Read the message and start from the place the caret points at.");

  /* the message itself carries the detail for a few codes */
  const quoted = /^"(.+?)"/.exec(message);
  const isDefined = /^"(.+?)" is not defined/.exec(message);
  if (code === "E1305") {
    if (/division by zero/i.test(message)) {
      what = use === "ar" ? "قسمة على صفر: البرنامج بيقسم على قيمة صفر." : "Division by zero: the program divides by zero.";
      fix = use === "ar" ? "اتأكد إن المقام مش صفر قبل القسمة." : "Check the divisor is not zero before dividing.";
    } else if (/is not a function/i.test(message)) {
      what = use === "ar" ? "بتنادي حاجة مش دالة." : "You are calling something that is not a function.";
      fix = use === "ar" ? "راجع اسم الدالة، أو اكتب دالة بنفس الاسم." : "Check the name, or write a function with that name.";
    }
  }
  if (code === "E1301" && isDefined) {
    const name = isDefined[1];
    what = use === "ar"
      ? `الاسم "${name}" مستخدم هنا والبرنامج ما عرّفوش.`
      : `The name "${name}" is used here, and the program never declares it.`;
  }
  if (code === "E0005") {
    const ch = /unexpected character "(.+?)"/.exec(message);
    if (ch) {
      const c = ch[1];
      if (c === ";") {
        what = use === "ar" ? "أوركا مفيهاش ; — السطر بينتهي عند آخر حرف فيه." : "Orca has no semicolons: a line ends at its last character.";
        fix = use === "ar" ? "امسح الـ; وخلي كل جملة في سطر." : "Delete the ; and keep one statement per line.";
      } else if (c === "{" || c === "}") {
        what = use === "ar" ? "أوركا بتجمّع الكود بالمسافات، مش بالأقواس المعقوفة." : "Orca groups code with indentation, not with braces.";
        fix = use === "ar" ? "امسح القوس وزحزح الجسم بأربع مسافات." : "Remove the brace and indent the body by four spaces.";
      } else if (c === "$") {
        what = use === "ar" ? "أوركا مفيهاش متغيرات بتبدأ بـ $." : "Orca has no $ variables.";
        fix = use === "ar" ? "استخدم let name = ... وجوّه النص ${name}." : "Use let name = ... and ${name} inside a string.";
      } else {
        what = use === "ar" ? `الحرف "${c}" مش جزء من لغة أوركا.` : `The character "${c}" does not mean anything in Orca.`;
      }
    }
  }
  if (code === "E1303") {
    const m = /^"(.+?)" is not a method of (.+)$/.exec(message);
    if (m) {
      what = use === "ar" ? `النوع ${m[2]} مفيهوش الدالة "${m[1]}".` : `${m[2]} has no method "${m[1]}".`;
    }
  }
  if (code === "E1306") {
    const m = /^index (\S+) is outside the list \(length (\d+)\)$/.exec(message);
    if (m) {
      what = use === "ar" ? `الاندكس ${m[1]} بره الـlist اللي طولها ${m[2]}.` : `The index ${m[1]} is outside a list of length ${m[2]}.`;
    }
  }
  if (err && err.suggestion) {
    fix += use === "ar" ? ` ${labels.did} "${err.suggestion}"${labels.end}` : ` ${labels.did} "${err.suggestion}"${labels.end}`;
  }
  return { what, fix, labels, lang: use };
}

const expandTabs = (line) => String(line).replace(/\t/g, "    ");

const escapeHtml = (text) => String(text)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

/* the error as data, so a text block and an HTML block say the same thing */
export function errorReport(err, src, opts = {}) {
  const lang = pickLang(opts.lang);
  const labels = LABELS[lang];
  const info = explainError(err, lang);
  const file = opts.file || "<program>";
  const code = (err && err.code) || "E9000";
  const message = String((err && err.message) || "");
  const line = Number(err && err.line) || 0;
  const col = Number(err && err.col) || 0;
  const kind = String(code).startsWith("L") ? labels.warn : labels.error;
  const report = {
    file, lang, code, message, line, col,
    labels, kind,
    header: `${file}${line ? `:${line}${col ? `:${col}` : ""}` : ""}: ${kind} ${code}: ${message}`,
    snippet: null,
    what: info.what,
    fix: info.fix,
  };
  if (line && typeof src === "string" && src.length) {
    const lines = src.replace(/\r\n?/g, "\n").split("\n");
    const raw = lines[line - 1];
    if (raw !== undefined) {
      let text = expandTabs(raw);
      let caretAt = Math.max(0, (col || 1) - 1);
      let lead = "";
      let tail = "";
      if (text.length > 100) {
        const from = Math.max(0, caretAt - 40);
        const to = Math.min(text.length, from + 100);
        lead = from > 0 ? "…" : "";
        tail = to < text.length ? "…" : "";
        text = text.slice(from, to);
        caretAt -= from;
      }
      const width = Math.max(1, Math.min(Number(err && err.len) || 1, Math.max(1, text.length - caretAt)));
      report.snippet = {
        number: line,
        text: lead + text + tail,
        caretAt: lead ? caretAt + 1 : caretAt,
        width,
      };
    }
  }
  return report;
}

/* the block as HTML: every piece escaped, so a page can show it as it is */
export function formatErrorHtml(err, src, opts = {}) {
  const r = errorReport(err, src, opts);
  const num = r.snippet ? String(r.snippet.number) : "";
  const pad = " ".repeat(num.length);
  const rows = [`<span class="orca-error-head">${escapeHtml(r.header)}</span>`];
  if (r.snippet) {
    rows.push(`  ${escapeHtml(num)} | ${escapeHtml(r.snippet.text)}`);
    rows.push(`  ${escapeHtml(pad)} | ${" ".repeat(r.snippet.caretAt)}<span class="orca-error-caret">${"^".repeat(r.snippet.width)}</span>`);
  }
  rows.push(`  <span class="orca-error-label">${escapeHtml(r.labels.what)}:</span> ${escapeHtml(r.what)}`);
  rows.push(`  <span class="orca-error-label">${escapeHtml(r.labels.fix)}:</span> ${escapeHtml(r.fix)}`);
  return `<pre class="orca-error">${rows.join("\n")}</pre>`;
}

/* the source line, a caret under the place at fault, then the two sentences */
export function formatError(err, src, opts = {}) {
  if (opts.format === "html") return formatErrorHtml(err, src, opts);
  const r = errorReport(err, src, opts);
  const out = [r.header];
  if (r.snippet) {
    const num = String(r.snippet.number);
    const pad = " ".repeat(num.length);
    out.push(`  ${num} | ${r.snippet.text}`);
    out.push(`  ${pad} | ${" ".repeat(r.snippet.caretAt)}${"^".repeat(r.snippet.width)}`);
  }
  out.push(`  ${r.labels.what}: ${r.what}`);
  out.push(`  ${r.labels.fix}: ${r.fix}`);
  const text = out.join("\n");
  if (!opts.color) return text;
  const red = "\u001b[31m", bold = "\u001b[1m", off = "\u001b[0m";
  return text.replace(`${r.kind} ${r.code}`, `${bold}${red}${r.kind} ${r.code}${off}`);
}

/* ---------------------------------------------------------------- lint
   Four things that are almost always a mistake: a name nobody reads, a Result
   nobody handles, a comparison with none, and a let that could be const. A
   finding has the same shape as an error, so formatError() shows it as well. */

const LINT_RESULT = /^Result\b/;

export function lint(src, opts = {}) {
  const program = parse(src);
  const findings = [];
  const decls = [];
  const uses = new Map();
  const writes = new Set();
  const receivers = new Set();
  const asArgument = new Set();
  const resultFns = new Set();
  const resultLocals = new Set();

  /* first pass: which functions promise a Result */
  const collectFns = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(collectFns); return; }
    if (n.k === "fn" && n.ret && LINT_RESULT.test(String(n.ret))) resultFns.add(n.name);
    for (const [key, v] of Object.entries(n)) {
      if (key === "k" || key === "line" || key === "col") continue;
      if (v && typeof v === "object") collectFns(v);
    }
  };
  collectFns(program);

  const use = (name) => { if (typeof name === "string") uses.set(name, (uses.get(name) || 0) + 1); };
  const sourceLines = String(src === undefined || src === null ? "" : src).replace(/\r\n?/g, "\n").split("\n");
  const nameCol = (node, name) => {
    const row = sourceLines[(node.line || 1) - 1] || "";
    const at2 = row.indexOf(String(name), Math.max(0, (node.col || 1) - 1));
    return at2 < 0 ? (node.col || 0) : at2 + 1;
  };
  const at = (code, message, node, len, col) => findings.push({
    code, message,
    line: node.line || 0,
    col: col === undefined ? (node.col || 0) : col,
    len: len === undefined ? Math.max(1, String(node.name || "").length) : len,
    severity: "warning",
  });
  const isResultCall = (n) => Boolean(n && n.k === "call" && n.fn && n.fn.k === "id" && resultFns.has(n.fn.name));

  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    switch (n.k) {
      case "let":
      case "const": {
        decls.push(n);
        if (n.value) {
          walk(n.value);
          if (isResultCall(n.value)) resultLocals.add(n.name);
        }
        return;
      }
      case "assign": {
        /* `xs[0] = 1` and `p.x = 1` change the name they start from */
        for (let root = n.target; root; root = root.obj) if (root.k === "id") writes.add(root.name);
        walk(n.target);
        walk(n.value);
        return;
      }
      case "multiassign": {
        for (const target of n.targets) for (let root = target; root; root = root.obj) if (root.k === "id") writes.add(root.name);
        walk(n.targets);
        walk(n.values);
        return;
      }
      case "id": use(n.name); return;
      case "interp": {
        for (const part of n.parts || []) {
          if (part && typeof part.expr === "string") {
            for (const m of part.expr.matchAll(/[\p{L}_][\p{L}\p{N}_]*/gu)) use(m[0]);
          }
        }
        return;
      }
      case "method": {
        if (n.obj && n.obj.k === "id") receivers.add(n.obj.name);
        walk(n.obj);
        (n.args || []).forEach(walk);
        (n.named || []).forEach((pair) => walk(pair[1]));
        return;
      }
      case "call": {
        walk(n.fn);
        (n.args || []).forEach((arg) => { if (arg && arg.k === "id") asArgument.add(arg.name); walk(arg); });
        (n.named || []).forEach((pair) => walk(pair[1]));
        return;
      }
      case "expr": {
        if (isResultCall(n.value)) {
          const name = n.value.fn.name;
          at("L1002", `the Result from "${name}" is dropped here`, n.value.fn, String(name).length);
        }
        walk(n.value);
        return;
      }
      case "bin": {
        if ((n.op === "==" || n.op === "!=") && n.right && n.right.k === "lit" && n.right.v === null) {
          const left = n.left || {};
          const looksWrong = (left.k === "id" && resultLocals.has(left.name))
            || (left.k === "lit" && left.v !== null)
            || left.k === "list" || left.k === "map";
          if (looksWrong) {
            const what = left.k === "id" ? `"${left.name}"` : "this value";
            at("L1003", `${what} is compared with none`, n.left || n, left.k === "id" ? String(left.name).length : 1);
          }
        }
        walk(n.left);
        walk(n.right);
        return;
      }
      default: {
        for (const [key, v] of Object.entries(n)) {
          if (key === "k" || key === "line" || key === "col") continue;
          if (v && typeof v === "object") walk(v);
        }
      }
    }
  };
  walk(program);

  const literalish = (n) => Boolean(n && (n.k === "lit" || n.k === "interp" || n.k === "list" || n.k === "map"));
  for (const decl of decls) {
    const name = decl.name;
    if (typeof name !== "string" || name.startsWith("_")) continue;
    const read = uses.get(name) || 0;
    if (read === 0) {
      at("L1001", `"${name}" is declared here and never used`, decl, name.length, nameCol(decl, name));
      continue;
    }
    if (decl.k === "let" && literalish(decl.value) && !writes.has(name) && !receivers.has(name) && !asArgument.has(name)) {
      at("L1004", `"${name}" is declared with let and never changes`, decl, name.length, nameCol(decl, name));
    }
  }
  findings.sort((a, b) => (a.line - b.line) || (a.col - b.col));
  return { findings, count: findings.length };
}

/* ---------------------------------------------------------------- formatting
   format() rewrites a program with the layout the book uses: four spaces per
   level, one blank line between top-level declarations, no trailing spaces, one
   space where the grammar needs a separator. It never touches the inside of a
   string, and it is idempotent: format(format(x)) === format(x). */

const FMT_NO_SPACE_BEFORE = new Set([")", "]", "}", ",", ":", ".", "?"]);
const FMT_NO_SPACE_AFTER = new Set(["(", "[", "{", ".", "@"]);
const FMT_TIGHT = new Set(["..", "..<"]);
const FMT_TOP_DECL = new Set(["fn", "struct", "enum", "impl", "trait", "test", "pub"]);

const fmtGap = (prev, next) => (next.col > prev.col + String(prev.raw || "").length);

const fmtSpaceBetween = (prev, next) => {
  if (!prev) return false;
  if (next.kind === "COMMENT") return true;
  const p = prev.value, n = next.value;
  /* | is a closure delimiter and a pattern alternative, and < > are either a
     comparison or a type parameter: keep what the author wrote there */
  if (p === "|" || n === "|" || p === "<" || n === "<" || p === ">" || n === ">") return fmtGap(prev, next);
  if (p === "|>" && n === ".") return true;
  if (p === "...") return false;
  if (n === "[" && prev.kind === "KW") return true;
  if (FMT_NO_SPACE_BEFORE.has(n)) return false;
  if (FMT_NO_SPACE_AFTER.has(p)) return false;
  if (FMT_TIGHT.has(p) || FMT_TIGHT.has(n)) return false;
  if (n === "(" || n === "[") {
    if (prev.kind === "IDENT" || p === ")" || p === "]") return false;
    if (prev.kind === "KW") return fmtGap(prev, next);
    return true;
  }
  if (p === "," || p === ":") return true;
  if ((p === "-" || p === "+") && prev.unary) return false;
  return true;
};

const fmtUnary = (pieces, tk) => {
  if (tk.value !== "-" && tk.value !== "+") return false;
  const prev = pieces[pieces.length - 1];
  if (!prev) return true;
  if (prev.kind === "KW") return true;
  if (prev.kind === "IDENT" && prev.value === "by" && pieces.some((x) => x.value === ".." || x.value === "..<")) return true;
  if (prev.value === "," || prev.value === ":") return true;
  if (prev.kind === "OP") return !(prev.value === ")" || prev.value === "]" || prev.value === "}");
  return false;
};

export function format(src, opts = {}) {
  const text = String(src === undefined || src === null ? "" : src).replace(/\r\n?/g, "\n");
  const toks = tokenize(text, { trivia: true });
  const width = opts.indent === undefined ? 4 : Math.max(1, Math.trunc(Number(opts.indent) || 4));
  const unit = " ".repeat(width);
  const lines = [];
  let pieces = [];
  let depth = 0;
  let lineDepth = 0;
  let blanks = 0;

  const flush = () => {
    if (!pieces.length) return;
    let body = "";
    pieces.forEach((piece, i) => {
      body += (i && fmtSpaceBetween(pieces[i - 1], piece) ? " " : "") + String(piece.raw);
    });
    lines.push((unit.repeat(lineDepth) + body).replace(/\s+$/, ""));
    pieces = [];
  };

  /* a comment above the next declaration belongs to it, not to the block that
     has just ended: the tokens that close the block come after the comment */
  const widths = [0];
  const ahead = (at) => {
    let k = at + 1, closes = false;
    while (toks[k] && (toks[k].kind === "NEWLINE" || toks[k].kind === "COMMENT" || toks[k].kind === "DEDENT")) {
      if (toks[k].kind === "DEDENT") closes = true;
      k++;
    }
    return { closes, tk: toks[k] || null };
  };
  const isDecl = (tk) => Boolean(tk && tk.kind === "KW" && FMT_TOP_DECL.has(tk.value));
  const startLine = (tk, at) => {
    lineDepth = depth;
    let decl = isDecl(tk);
    if (tk.kind === "COMMENT") {
      const next = ahead(at);
      if (next.closes) lineDepth = Math.min(depth, widths.filter((w) => w <= tk.col - 1).length - 1);
      decl = isDecl(next.tk);
    }
    const lastLine = lines.length ? lines[lines.length - 1] : "";
    const lastBlank = lastLine === "";
    if (blanks >= 2 && !lastBlank) lines.push("");
    if (blanks === 1 && !lastBlank && lineDepth === 0 && decl && !lastLine.startsWith("#")) lines.push("");
    blanks = 0;
  };

  for (let at = 0; at < toks.length; at++) {
    const tk = toks[at];
    if (tk.kind === "NEWLINE") { flush(); blanks++; continue; }
    if (tk.kind === "INDENT") { flush(); depth++; widths.push(Number(tk.value)); continue; }
    if (tk.kind === "DEDENT") { flush(); depth = Math.max(0, depth - 1); if (widths.length > 1) widths.pop(); continue; }
    if (tk.kind === "EOF") break;
    if (tk.kind === "COMMENT" && String(tk.raw).includes("\n")) {
      flush();
      startLine(tk, at);
      const rows = String(tk.raw).split("\n");
      rows.forEach((row, i) => lines.push(i === 0 ? unit.repeat(lineDepth) + row.replace(/\s+$/, "") : row.replace(/\s+$/, "")));
      blanks = 0;
      continue;
    }
    if (!pieces.length) startLine(tk, at);
    pieces.push({ kind: tk.kind, value: tk.value, raw: tk.raw === null || tk.raw === undefined ? String(tk.value) : tk.raw, col: tk.col, unary: fmtUnary(pieces, tk) });
  }
  flush();
  while (lines.length && lines[0] === "") lines.shift();
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines.length ? lines.join("\n") + "\n" : "";
}

/* one session for a REPL: the names, the files and the tables survive a line */
export function createSession() {
  const session = { globals: null, memfs: new Map(), db: new Map(), history: [] };
  return {
    run(src, runOpts = {}) {
      const result = run(src, Object.assign({}, runOpts, { session }));
      session.history.push(String(src));
      return result;
    },
    /* the names the program itself declared, in the order they were defined */
    names() {
      if (!session.globals) return [];
      const builtins = session.builtins || new Set();
      return [...session.globals.vars.keys()].filter((k) => !String(k).startsWith("__") && !builtins.has(k));
    },
    reset() { session.globals = null; session.memfs.clear(); session.db.clear(); session.history.length = 0; },
    get session() { return session; },
  };
}

if (typeof window !== "undefined") window.OrcaLang = { VERSION, run, createSession, formatError, formatErrorHtml, errorReport, explainError, format, tokenize, lint };
