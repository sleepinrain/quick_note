/**
 * Pure math-delimiter scanning shared by the preview plugin and the editor
 * widgets. Supported forms:
 *
 *   $...$      inline math (single line, no padding whitespace inside)
 *   $$...$$    display math; standalone lines render as block math
 *   \(...\)    inline math (single line)
 *   \[...\]    display math; standalone lines render as block math
 *
 * Escaped delimiters are ignored. The editor additionally excludes code,
 * HTML and URL ranges reported by the Markdown syntax tree before scanning.
 */

export type MathDelimiter = "$" | "$$" | "\\(" | "\\[";

export type MathSpan = {
  /** Start of the opening delimiter. */
  from: number;
  /** Position just after the closing delimiter. */
  to: number;
  /** Start/end of the TeX source between the delimiters. */
  contentFrom: number;
  contentTo: number;
  /** Raw TeX source (delimiters excluded). */
  tex: string;
  /** Display (block) vs inline TeX layout. */
  display: boolean;
  /** Standalone display block that may be replaced as a block widget. */
  block: boolean;
  markup: MathDelimiter;
};

export type SourceRange = readonly [number, number];

/** True when `pos` is preceded by an odd number of backslashes. */
export function isEscaped(source: string, pos: number): boolean {
  let backslashes = 0;

  for (
    let index = pos - 1;
    index >= 0 && source.charCodeAt(index) === 92;
    index -= 1
  ) {
    backslashes += 1;
  }

  return backslashes % 2 === 1;
}

function lineEndAt(source: string, start: number): number {
  const newline = source.indexOf("\n", start);
  return newline === -1 ? source.length : newline;
}

function firstNonWhitespaceOffset(value: string): number {
  const match = /\S/.exec(value);
  return match ? match.index : -1;
}

/** Finds `delimiter` at or after `from`, ignoring escaped occurrences. */
export function findUnescapedDelimiter(
  source: string,
  delimiter: string,
  from: number,
  limit: number,
): number {
  let searchFrom = from;

  while (searchFrom < limit) {
    const found = source.indexOf(delimiter, searchFrom);

    if (found === -1 || found + delimiter.length > limit) {
      return -1;
    }

    if (!isEscaped(source, found)) {
      return found;
    }

    searchFrom = found + 1;
  }

  return -1;
}

function makeSpan(
  source: string,
  from: number,
  to: number,
  contentFrom: number,
  contentTo: number,
  display: boolean,
  block: boolean,
  markup: MathDelimiter,
): MathSpan | null {
  const tex = source.slice(contentFrom, contentTo);

  if (firstNonWhitespaceOffset(tex) === -1) {
    return null;
  }

  return {
    from,
    to,
    contentFrom,
    contentTo,
    tex,
    display,
    block,
    markup,
  };
}

/**
 * Matches standalone display math at the beginning of a line. Returns null
 * when the line does not start with `$$` / `\[` or no closing delimiter is
 * found; inline parsing can then still pick up a single-line formula.
 */
export function matchBlockMathAtLineStart(
  source: string,
  lineStart: number,
): MathSpan | null {
  const lineEnd = lineEndAt(source, lineStart);
  let pos = lineStart;
  let indent = 0;

  while (pos < lineEnd && source.charCodeAt(pos) === 32 && indent < 4) {
    pos += 1;
    indent += 1;
  }

  if (indent > 3) {
    return null;
  }

  let opener: "$$" | "\\[" | null = null;
  let closer: "$$" | "\\]" | null = null;

  if (source.startsWith("$$", pos)) {
    opener = "$$";
    closer = "$$";
  } else if (source.startsWith("\\[", pos)) {
    opener = "\\[";
    closer = "\\]";
  }

  if (opener === null || closer === null) {
    return null;
  }

  const contentStart = pos + opener.length;
  const sameLineClose = findUnescapedDelimiter(
    source,
    closer,
    contentStart,
    lineEnd,
  );

  if (sameLineClose !== -1) {
    if (source.slice(sameLineClose + closer.length, lineEnd).trim() !== "") {
      return null;
    }

    return makeSpan(
      source,
      pos,
      sameLineClose + closer.length,
      contentStart,
      sameLineClose,
      true,
      true,
      opener,
    );
  }

  if (lineEnd >= source.length) {
    return null;
  }

  let nextLineStart = lineEnd + 1;

  while (nextLineStart <= source.length) {
    const nextLineEnd = lineEndAt(source, nextLineStart);
    const close = findUnescapedDelimiter(
      source,
      closer,
      nextLineStart,
      nextLineEnd,
    );

    if (
      close !== -1 &&
      source.slice(close + closer.length, nextLineEnd).trim() === ""
    ) {
      return makeSpan(
        source,
        pos,
        close + closer.length,
        contentStart,
        close,
        true,
        true,
        opener,
      );
    }

    if (nextLineEnd >= source.length) {
      break;
    }

    nextLineStart = nextLineEnd + 1;
  }

  return null;
}

/**
 * Matches inline math at `start` within a single line (`lineEnd` is the
 * exclusive end of that line). Used by markdown-it's inline rule and by the
 * editor scanner.
 */
export function matchInlineMath(
  source: string,
  start: number,
  lineEnd: number,
): MathSpan | null {
  if (start >= lineEnd || isEscaped(source, start)) {
    return null;
  }

  if (source.startsWith("$$", start)) {
    const contentStart = start + 2;
    const close = findUnescapedDelimiter(source, "$$", contentStart, lineEnd);

    return close === -1
      ? null
      : makeSpan(
          source,
          start,
          close + 2,
          contentStart,
          close,
          true,
          false,
          "$$",
        );
  }

  if (source[start] === "$") {
    if (
      start + 1 >= lineEnd ||
      /\s/.test(source[start + 1] ?? "") ||
      source[start + 1] === "$"
    ) {
      return null;
    }

    let searchFrom = start + 1;

    while (searchFrom < lineEnd) {
      const close = findUnescapedDelimiter(source, "$", searchFrom, lineEnd);

      if (close === -1) {
        return null;
      }

      if (
        !/\s/.test(source[close - 1] ?? "") &&
        !/[0-9]/.test(source[close + 1] ?? "")
      ) {
        const span = makeSpan(
          source,
          start,
          close + 1,
          start + 1,
          close,
          false,
          false,
          "$",
        );

        if (span) {
          return span;
        }
      }

      searchFrom = close + 1;
    }

    return null;
  }

  if (source.startsWith("\\(", start)) {
    const contentStart = start + 2;
    const close = findUnescapedDelimiter(source, "\\)", contentStart, lineEnd);

    return close === -1
      ? null
      : makeSpan(
          source,
          start,
          close + 2,
          contentStart,
          close,
          false,
          false,
          "\\(",
        );
  }

  if (source.startsWith("\\[", start)) {
    const contentStart = start + 2;
    const close = findUnescapedDelimiter(source, "\\]", contentStart, lineEnd);

    return close === -1
      ? null
      : makeSpan(
          source,
          start,
          close + 2,
          contentStart,
          close,
          true,
          false,
          "\\[",
        );
  }

  return null;
}

function mergeRanges(ranges: readonly SourceRange[]): SourceRange[] {
  const sorted = ranges
    .filter(([from, to]) => to > from)
    .map(([from, to]) => [from, to] as [number, number])
    .sort((left, right) => left[0] - right[0] || left[1] - right[1]);

  const merged: Array<[number, number]> = [];

  for (const range of sorted) {
    const last = merged[merged.length - 1];

    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1]);
    } else {
      merged.push(range);
    }
  }

  return merged;
}

/**
 * Scans a whole Markdown document for math spans. Ranges that must not be
 * interpreted as math (code blocks, inline code, raw HTML, URLs) can be passed
 * in `excludedRanges`; the scan skips them completely.
 */
export function scanMathSpans(
  source: string,
  excludedRanges: readonly SourceRange[] = [],
): MathSpan[] {
  const excluded = mergeRanges(excludedRanges);
  const spans: MathSpan[] = [];
  let excludedIndex = 0;
  let pos = 0;

  while (pos < source.length) {
    while (
      excludedIndex < excluded.length &&
      excluded[excludedIndex][1] <= pos
    ) {
      excludedIndex += 1;
    }

    if (
      excludedIndex < excluded.length &&
      excluded[excludedIndex][0] <= pos &&
      pos < excluded[excludedIndex][1]
    ) {
      pos = excluded[excludedIndex][1];
      continue;
    }

    if (pos === 0 || source.charCodeAt(pos - 1) === 10) {
      const block = matchBlockMathAtLineStart(source, pos);

      if (block) {
        spans.push(block);
        pos = block.to;
        continue;
      }
    }

    const character = source[pos];

    if (
      !isEscaped(source, pos) &&
      (character === "$" || character === "\\")
    ) {
      const inline = matchInlineMath(source, pos, lineEndAt(source, pos));

      if (inline) {
        spans.push(inline);
        pos = inline.to;
        continue;
      }
    }

    pos += 1;
  }

  return spans;
}

/** First TeX content position suitable for placing the caret after a click. */
export function mathEditPosition(span: MathSpan): number {
  const leadingWhitespace = /^\s*/.exec(span.tex)?.[0].length ?? 0;
  const position = span.contentFrom + leadingWhitespace;

  return position > span.from && position <= span.to
    ? position
    : span.contentFrom;
}
