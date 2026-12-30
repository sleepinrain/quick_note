import type {
  MarkdownIt,
  RendererRule,
  StateBlock,
  StateInline,
  Token,
} from "markdown-it";
import {
  findUnescapedDelimiter,
  matchInlineMath,
} from "./mathSyntax";
import {
  renderMathErrorFallback,
  renderMathToHtml,
} from "./mathRender";

export type MathRenderSlot = { marker: string; html: string };

export type MathRenderEnv = {
  mathMarkerPrefix?: string;
  mathSlots?: MathRenderSlot[];
};

function ensureEnv(env: unknown): Required<MathRenderEnv> {
  const record = (env ?? {}) as MathRenderEnv;

  if (typeof record.mathMarkerPrefix !== "string") {
    record.mathMarkerPrefix = "\uE000QNMATH-";
  }

  if (!Array.isArray(record.mathSlots)) {
    record.mathSlots = [];
  }

  return {
    mathMarkerPrefix: record.mathMarkerPrefix,
    mathSlots: record.mathSlots,
  };
}

/**
 * Builds a per-render marker prefix guaranteed not to occur in the source so
 * placeholders cannot collide with user text. Math slots are injected after
 * DOMPurify has sanitized the regular Markdown output.
 */
export function createMathRenderEnv(source: string): Required<MathRenderEnv> {
  let prefix = "\uE000QNMATH";

  while (source.includes(prefix)) {
    prefix += "\uE000";
  }

  return {
    mathMarkerPrefix: `${prefix}-`,
    mathSlots: [],
  };
}

function registerMathSlot(
  env: unknown,
  tex: string,
  displayMode: boolean,
): string {
  const { mathMarkerPrefix, mathSlots } = ensureEnv(env);
  const marker = `${mathMarkerPrefix}${mathSlots.length}\uE001`;
  const rendered = renderMathToHtml(tex, displayMode);

  mathSlots.push({
    marker,
    html: rendered.ok
      ? rendered.html
      : renderMathErrorFallback(tex, rendered.error, displayMode),
  });

  return marker;
}

/** Replaces placeholder markers with KaTeX HTML after sanitization. */
export function injectMathSlots(html: string, env: unknown): string {
  const { mathSlots } = ensureEnv(env);
  let output = html;

  for (const slot of mathSlots) {
    output = output.split(slot.marker).join(slot.html);
  }

  return output;
}

function mathBlockRule(
  state: StateBlock,
  startLine: number,
  endLine: number,
  silent: boolean,
): boolean {
  if (state.sCount[startLine] - state.blkIndent >= 4) {
    return false;
  }

  const start = state.bMarks[startLine] + state.tShift[startLine];
  const firstLineEnd = state.eMarks[startLine];
  const firstLine = state.src.slice(start, firstLineEnd);

  let opener: "$$" | "\\[" | null = null;
  let closer: "$$" | "\\]" | null = null;

  if (firstLine.startsWith("$$")) {
    opener = "$$";
    closer = "$$";
  } else if (firstLine.startsWith("\\[")) {
    opener = "\\[";
    closer = "\\]";
  }

  if (opener === null || closer === null) {
    return false;
  }

  const contentStart = start + opener.length;
  let closePos = -1;
  let closingLine = startLine;
  const sameLineClose = findUnescapedDelimiter(
    state.src,
    closer,
    contentStart,
    firstLineEnd,
  );

  if (sameLineClose !== -1) {
    if (
      state.src.slice(sameLineClose + closer.length, firstLineEnd).trim() !== ""
    ) {
      // Not a standalone display block; let the inline rule handle it.
      return false;
    }

    closePos = sameLineClose;
  } else {
    for (let line = startLine + 1; line < endLine; line += 1) {
      const lineStart = state.bMarks[line] + state.tShift[line];
      const lineEnd = state.eMarks[line];
      const candidate = findUnescapedDelimiter(
        state.src,
        closer,
        lineStart,
        lineEnd,
      );

      if (
        candidate !== -1 &&
        state.src.slice(candidate + closer.length, lineEnd).trim() === ""
      ) {
        closePos = candidate;
        closingLine = line;
        break;
      }
    }

    if (closePos === -1) {
      return false;
    }
  }

  const tex = state.src.slice(contentStart, closePos);

  if (tex.trim() === "") {
    return false;
  }

  if (silent) {
    return true;
  }

  const token = state.push("math_block", "math", 0);

  token.block = true;
  token.content = tex;
  token.markup = opener;
  token.map = [startLine, closingLine + 1];
  state.line = closingLine + 1;
  return true;
}

function mathInlineRule(state: StateInline, silent: boolean): boolean {
  const newline = state.src.indexOf("\n", state.pos);
  const limit = Math.min(
    newline === -1 ? state.posMax : newline,
    state.posMax,
  );
  const span = matchInlineMath(state.src, state.pos, limit);

  if (!span) {
    return false;
  }

  if (silent) {
    return true;
  }

  const token = state.push("math_inline", "math", 0);

  token.content = span.tex;
  token.markup = span.markup;
  token.meta = { displayMode: span.display };
  state.pos = span.to;
  return true;
}

const renderMathBlock: RendererRule = (
  tokens: Token[],
  idx: number,
  _options,
  env,
) => {
  const token = tokens[idx];
  const marker = registerMathSlot(env, token.content, true);

  return `<div class="md-math-block">${marker}</div>\n`;
};

const renderMathInline: RendererRule = (
  tokens: Token[],
  idx: number,
  _options,
  env,
) => {
  const token = tokens[idx];
  const displayMode = token.meta?.displayMode === true;
  const marker = registerMathSlot(env, token.content, displayMode);
  const classes = displayMode
    ? "md-math-inline md-math-inline-display"
    : "md-math-inline";

  return `<span class="${classes}">${marker}</span>`;
};

/**
 * markdown-it plugin for KaTeX math. Parsing rules mirror `mathSyntax.ts` so
 * the rendered preview and the in-editor formula widgets agree on delimiters.
 */
export function markdownMathPlugin(md: MarkdownIt): void {
  md.block.ruler.before("fence", "math_block", mathBlockRule, {
    alt: ["paragraph", "reference", "blockquote", "list"],
  });
  md.inline.ruler.before("escape", "math_inline", mathInlineRule);
  md.renderer.rules.math_block = renderMathBlock;
  md.renderer.rules.math_inline = renderMathInline;
}
