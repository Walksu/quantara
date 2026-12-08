// Library Markdown. Raw HTML stays off. Tables, strike, tasks, footnotes and math are added here;
// news articles do not use this parser.
import katex from "katex";
import MarkdownIt, { type MarkdownIt as MarkdownParser, type StateBlock, type StateCore, type StateInline, type Token } from "markdown-it";
// @ts-ignore
import footnote from "markdown-it-footnote";

/** Private-use marks. Sanitize keeps the characters; the page turns them into checkbox text. */
export const TASK_OFF = "\uE010";
export const TASK_ON = "\uE011";

const md = new MarkdownIt({ html: false, linkify: false, breaks: false, typographer: false });

md.use(footnote);
md.inline.ruler.before("escape", "math", mathInline);
md.inline.ruler.after("escape", "strike", strike);
md.block.ruler.before("paragraph", "math_block", mathBlock);
md.core.ruler.after("inline", "library_task", taskList);
md.core.ruler.push("library_table_align", tableAlign);
md.renderer.rules.math = (tokens, idx) => tokens[idx]!.content;

/** The configured parser. Image rendering is attached by render.ts. */
export const libraryMarkdown: MarkdownParser = md;

function typeset(tex: string, display: boolean): string {
  return katex.renderToString(tex.trim(), {
    displayMode: display,
    throwOnError: false,
    trust: false,
    strict: "ignore",
  });
}

/** `$…$` / `$$…$$` and `\(...\)` / `\[...\]`. A price like `$100 和 $200` stays text. */
function mathInline(state: StateInline, silent: boolean): boolean {
  const src = state.src;
  const start = state.pos;
  const max = state.posMax;
  if (start >= max) return false;
  let display = false;
  let open = "";
  let close = "";
  if (src.startsWith("\\(", start)) {
    open = "\\(";
    close = "\\)";
  } else if (src.startsWith("\\[", start)) {
    open = "\\[";
    close = "\\]";
    display = true;
  } else if (src.charCodeAt(start) === 0x5c /* \ */) {
    return false;
  } else if (src.charCodeAt(start) === 0x24 /* $ */) {
    if (start > 0 && /[A-Za-z0-9]/.test(src.charAt(start - 1))) return false;
    if (src.charCodeAt(start + 1) === 0x24) {
      open = "$$";
      close = "$$";
      display = true;
    } else {
      open = "$";
      close = "$";
    }
  } else {
    return false;
  }
  const from = start + open.length;
  if (!display && open === "$" && (from >= max || isSpace(src.charCodeAt(from)))) return false;
  const end = findClose(src, from, max, close, display);
  if (end < 0) return false;
  const tex = src.slice(from, end);
  if (!tex.trim()) return false;
  if (!display && open === "$" && (isSpace(tex.charCodeAt(0)) || isSpace(tex.charCodeAt(tex.length - 1)))) return false;
  if (!silent) {
    state.pushPending();
    const token = state.push("math", "", 0);
    token.content = typeset(tex, display);
    token.block = display;
  }
  state.pos = end + close.length;
  return true;
}

function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  if (state.tShift[startLine]! - state.blkIndent >= 4) return false;
  const pos = state.bMarks[startLine]! + state.tShift[startLine]!;
  const max = state.eMarks[startLine]!;
  const first = state.src.slice(pos, max).trim();
  let content = "";
  let nextLine = startLine + 1;
  const single = /^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])$/.exec(first);
  if (single) {
    content = (single[1] ?? single[2] ?? "").trim();
  } else if (first === "$$" || first === "\\[") {
    const closing = first === "$$" ? "$$" : "\\]";
    const lines: string[] = [];
    for (; nextLine < endLine; nextLine++) {
      const linePos = state.bMarks[nextLine]! + state.tShift[nextLine]!;
      const line = state.src.slice(linePos, state.eMarks[nextLine]!).trim();
      if (line === closing) break;
      lines.push(state.src.slice(state.bMarks[nextLine]!, state.eMarks[nextLine]!));
    }
    if (nextLine >= endLine) return false;
    content = lines.join("\n").trim();
    nextLine += 1;
  } else {
    return false;
  }
  if (!content) return false;
  if (silent) return true;
  const token = state.push("math", "", 0);
  token.content = typeset(content, true);
  token.block = true;
  token.map = [startLine, nextLine];
  state.line = nextLine;
  return true;
}

function strike(state: StateInline, silent: boolean): boolean {
  const src = state.src;
  const pos = state.pos;
  if (src.charCodeAt(pos) !== 0x7e || src.charCodeAt(pos + 1) !== 0x7e) return false;
  const max = state.posMax;
  let end = pos + 2;
  for (; end < max - 1; end++) {
    if (src.charCodeAt(end) === 0x5c /* \ */) {
      end += 1;
      continue;
    }
    if (src.charCodeAt(end) === 0x0a) return false;
    if (src.charCodeAt(end) === 0x7e && src.charCodeAt(end + 1) === 0x7e) break;
  }
  if (!(end < max - 1 && src.charCodeAt(end) === 0x7e && src.charCodeAt(end + 1) === 0x7e)) return false;
  const content = src.slice(pos + 2, end);
  if (!content.trim()) return false;
  if (!silent) {
    state.pushPending();
    state.push("s_open", "del", 1);
    const inner: Token[] = [];
    state.md.inline.parse(content, state.md, state.env, inner);
    state.tokens.push(...inner);
    state.push("s_close", "del", -1);
  }
  state.pos = end + 2;
  return true;
}

/** Built-in tables emit `style`, which the cleaner drops. `align` is on its allow-list. */
function tableAlign(state: StateCore): void {
  for (const token of state.tokens) {
    if (token.type !== "th_open" && token.type !== "td_open") continue;
    const style = token.attrGet("style");
    if (typeof style !== "string") continue;
    const found = /^text-align:(left|center|right)$/.exec(style);
    if (!found) continue;
    token.attrSet("align", found[1]!);
    token.attrs = token.attrs?.filter(([name]) => name !== "style") ?? null;
  }
}

function taskList(state: StateCore): void {
  const tokens = state.tokens;
  for (let i = 2; i < tokens.length; i++) {
    const inline = tokens[i]!;
    if (inline.type !== "inline" || tokens[i - 1]!.type !== "paragraph_open" || tokens[i - 2]!.type !== "list_item_open") continue;
    const first = inline.children?.[0];
    if (!first || first.type !== "text") continue;
    const found = /^\[([ xX])\][ \t]+/.exec(first.content);
    if (!found) continue;
    const mark = found[1]!.toLowerCase() === "x" ? TASK_ON : TASK_OFF;
    first.content = mark + first.content.slice(found[0].length);
  }
}

function findClose(src: string, from: number, max: number, close: string, display: boolean): number {
  for (let i = from; i < max; i++) {
    if (src.charCodeAt(i) === 0x5c /* \ */) {
      i += 1;
      continue;
    }
    if (!display && src.charCodeAt(i) === 0x0a) return -1;
    if (!src.startsWith(close, i)) continue;
    if (close === "$" && src.charCodeAt(i + 1) === 0x24) continue;
    return i;
  }
  return -1;
}

function isSpace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}
