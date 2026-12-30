/**
 * Pure Markdown formatting helpers used by the editor toolbar and keymap.
 *
 * Every operation takes the full document text plus a selection range
 * (`from`/`to`, in UTF-16 code units) and returns the next document text
 * together with the selection that should be restored afterwards. The
 * functions never touch the DOM or CodeMirror, which keeps them easy to unit
 * test and lets the editor apply each result as a single undoable transaction.
 */

export type MarkdownFormatAction =
  | "h1"
  | "h2"
  | "h3"
  | "bold"
  | "italic"
  | "strike"
  | "inline-code"
  | "code-block"
  | "quote"
  | "bullet-list"
  | "ordered-list"
  | "task-list"
  | "link";

export type MarkdownFormatResult = {
  /** Document text after applying the command. */
  text: string;
  /** Selection anchor (start) after applying the command. */
  from: number;
  /** Selection head (end, exclusive) after applying the command. */
  to: number;
};

/** Toolbar order, grouped as: headings | inline | blocks | insert. */
export const MARKDOWN_FORMAT_ACTIONS: readonly MarkdownFormatAction[] = [
  "h1",
  "h2",
  "h3",
  "bold",
  "italic",
  "strike",
  "inline-code",
  "code-block",
  "quote",
  "bullet-list",
  "ordered-list",
  "task-list",
  "link",
];

/** Default indentation used by the Tab / Shift-Tab key bindings. */
export const MARKDOWN_INDENT = "  ";

type LineInfo = {
  /** Offset of the first character of the line. */
  start: number;
  /** Offset just past the line content (before a trailing newline / CR). */
  contentEnd: number;
  /** Offset just past the line terminator (or the end of the document). */
  end: number;
  /** Line content without its terminator. */
  content: string;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function normalizeRange(
  text: string,
  from: number,
  to: number,
): { from: number; to: number } {
  const safeFrom = Number.isFinite(from) ? Math.trunc(from) : 0;
  const safeTo = Number.isFinite(to) ? Math.trunc(to) : safeFrom;
  const a = clamp(safeFrom, 0, text.length);
  const b = clamp(safeTo, 0, text.length);
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

function splitLines(text: string): LineInfo[] {
  const lines: LineInfo[] = [];
  let start = 0;

  for (;;) {
    const newline = text.indexOf("\n", start);
    if (newline === -1) {
      let contentEnd = text.length;
      if (contentEnd > start && text[contentEnd - 1] === "\r") {
        contentEnd -= 1;
      }
      lines.push({
        start,
        contentEnd,
        end: text.length,
        content: text.slice(start, contentEnd),
      });
      return lines;
    }

    let contentEnd = newline;
    if (contentEnd > start && text[contentEnd - 1] === "\r") {
      contentEnd -= 1;
    }
    lines.push({
      start,
      contentEnd,
      end: newline + 1,
      content: text.slice(start, contentEnd),
    });
    start = newline + 1;
  }
}

function lineIndexAt(lines: LineInfo[], pos: number): number {
  for (let i = 0; i < lines.length; i += 1) {
    if (pos < lines[i].end) return i;
    if (pos === lines[i].end && i === lines.length - 1) return i;
  }
  return lines.length - 1;
}

/**
 * Lines touched by a selection. A selection that ends exactly at the start of
 * the next line (the usual "select whole lines" range) does not include that
 * next line.
 */
function affectedLineRange(
  lines: LineInfo[],
  from: number,
  to: number,
): { first: number; last: number } {
  const first = lineIndexAt(lines, from);
  const probe = to > from ? to - 1 : to;
  const last = Math.max(first, lineIndexAt(lines, probe));
  return { first, last };
}

/** Length of the Markdown block prefix at the start of a line (for cursor mapping). */
function leadingBlockPrefixLength(content: string): number {
  const quote = /^(\s*(?:>[ \t]?)+)/.exec(content);
  const offset = quote ? quote[0].length : 0;
  const rest = content.slice(offset);

  const heading = /^#{1,6}[ \t]+/.exec(rest);
  if (heading) return offset + heading[0].length;

  const task = /^[-*+][ \t]+\[[ xX]\][ \t]+/.exec(rest);
  if (task) return offset + task[0].length;

  const bullet = /^[-*+][ \t]+/.exec(rest);
  if (bullet) return offset + bullet[0].length;

  const ordered = /^\d+[.)][ \t]+/.exec(rest);
  if (ordered) return offset + ordered[0].length;

  return offset;
}

/** Returns the indentation delta when only leading spaces/tabs changed. */
function indentOnlyDelta(oldContent: string, newContent: string): number | null {
  if (newContent.endsWith(oldContent)) {
    const added = newContent.slice(0, newContent.length - oldContent.length);
    if (added.length > 0 && /^[ \t]+$/.test(added)) return added.length;
  }
  if (oldContent.endsWith(newContent)) {
    const removed = oldContent.slice(0, oldContent.length - newContent.length);
    if (removed.length > 0 && /^[ \t]+$/.test(removed)) return -removed.length;
  }
  return null;
}

/**
 * Maps a column in the old line content to the equivalent position in the
 * rewritten line. Block commands may add, remove or replace a prefix, so
 * cursors that sat inside/at the start of a prefix jump to the new prefix end
 * while cursors in the text body keep their relative position.
 */
function mapColumn(
  oldContent: string,
  newContent: string,
  oldColumn: number,
): number {
  const col = clamp(oldColumn, 0, oldContent.length);
  if (oldContent === newContent) return col;

  const indentDelta = indentOnlyDelta(oldContent, newContent);
  if (indentDelta !== null) {
    return clamp(col + indentDelta, 0, newContent.length);
  }

  const oldPrefix = leadingBlockPrefixLength(oldContent);
  const newPrefix = leadingBlockPrefixLength(newContent);
  const delta = newContent.length - oldContent.length;

  if (col === 0) {
    if (oldPrefix > 0 || newPrefix > 0) return newPrefix;
    return 0;
  }

  if (oldPrefix > 0 && col <= oldPrefix) {
    if (oldPrefix === newPrefix) return Math.min(col, newContent.length);
    return newPrefix;
  }

  return clamp(col + delta, 0, newContent.length);
}

/**
 * Rewrites the lines touched by a selection while preserving each line's
 * original terminator and restoring the selection over the equivalent text.
 */
function rewriteAffectedLines(
  text: string,
  from: number,
  to: number,
  rewrite: (contents: string[]) => string[],
): MarkdownFormatResult {
  const lines = splitLines(text);
  const { first, last } = affectedLineRange(lines, from, to);
  const oldContents = lines.slice(first, last + 1).map((line) => line.content);
  const newContents = rewrite(oldContents.slice());

  if (newContents.length !== oldContents.length) {
    throw new Error("Line rewrite must preserve the number of lines");
  }

  const changed = newContents.some(
    (content, index) => content !== oldContents[index],
  );
  if (!changed) return { text, from, to };

  const regionStart = lines[first].start;
  const regionEnd = lines[last].end;

  let newRegion = "";
  const newLineStarts: number[] = [];
  for (let i = 0; i < newContents.length; i += 1) {
    const line = lines[first + i];
    const eol = text.slice(line.contentEnd, line.end);
    newLineStarts.push(regionStart + newRegion.length);
    newRegion += newContents[i] + eol;
  }

  const nextText =
    text.slice(0, regionStart) + newRegion + text.slice(regionEnd);

  const firstOldContent = oldContents[0];
  const firstNewContent = newContents[0];
  const lastOldContent = oldContents[oldContents.length - 1];
  const lastNewContent = newContents[newContents.length - 1];

  const mapOffset = (
    lineIndexInSelection: number,
    oldContent: string,
    newContent: string,
    offset: number,
  ) => {
    const line = lines[first + lineIndexInSelection];
    const column = offset - line.start;
    const contentColumn = clamp(column, 0, oldContent.length);
    const mappedColumn = mapColumn(oldContent, newContent, contentColumn);
    const extra = column > oldContent.length ? column - oldContent.length : 0;
    return newLineStarts[lineIndexInSelection] + mappedColumn + extra;
  };

  const nextFrom = mapOffset(0, firstOldContent, firstNewContent, from);
  const nextTo = mapOffset(
    oldContents.length - 1,
    lastOldContent,
    lastNewContent,
    to,
  );

  return { text: nextText, from: nextFrom, to: nextTo };
}

/* -------------------------------------------------------------------------- */
/* Inline formatting                                                          */
/* -------------------------------------------------------------------------- */

function countRunBefore(text: string, pos: number, char: string): number {
  let count = 0;
  while (pos - count - 1 >= 0 && text[pos - count - 1] === char) count += 1;
  return count;
}

function countRunAfter(text: string, pos: number, char: string): number {
  let count = 0;
  while (pos + count < text.length && text[pos + count] === char) count += 1;
  return count;
}

/** Bold / strikethrough: symmetric `**` or `~~` markers with toggle support. */
function togglePairedMarker(
  text: string,
  from: number,
  to: number,
  marker: string,
): MarkdownFormatResult {
  const markerLength = marker.length;
  const selected = text.slice(from, to);
  const before = text.slice(Math.max(0, from - markerLength), from);
  const after = text.slice(to, Math.min(text.length, to + markerLength));

  if (from === to) {
    // Remove an empty pair the cursor sits inside: **|** → |.
    if (before === marker && after === marker) {
      return {
        text: text.slice(0, from - markerLength) + text.slice(to + markerLength),
        from: from - markerLength,
        to: from - markerLength,
      };
    }
    const next =
      text.slice(0, from) + marker + marker + text.slice(to);
    return { text: next, from: from + markerLength, to: from + markerLength };
  }

  // The selection itself includes the markers: **bold** → bold.
  if (
    selected.length > markerLength * 2 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker)
  ) {
    const inner = selected.slice(markerLength, selected.length - markerLength);
    return {
      text: text.slice(0, from) + inner + text.slice(to),
      from,
      to: from + inner.length,
    };
  }

  // Markers immediately surround the selection: **bold** → bold.
  if (before === marker && after === marker) {
    return {
      text: text.slice(0, from - markerLength) + selected + text.slice(to + markerLength),
      from: from - markerLength,
      to: to - markerLength,
    };
  }

  const next = text.slice(0, from) + marker + selected + marker + text.slice(to);
  return { text: next, from: from + markerLength, to: to + markerLength };
}

/**
 * Italic uses single `*` markers. Star runs are inspected so that toggling
 * italic on bold text nests correctly (`**x**` → `***x***` → `**x**`) instead
 * of stripping one character from a bold marker.
 */
function toggleItalic(
  text: string,
  from: number,
  to: number,
): MarkdownFormatResult {
  const selected = text.slice(from, to);

  if (from === to) {
    const beforeRun = countRunBefore(text, from, "*");
    const afterRun = countRunAfter(text, to, "*");
    if (beforeRun === 1 && afterRun === 1) {
      return {
        text: text.slice(0, from - 1) + text.slice(to + 1),
        from: from - 1,
        to: from - 1,
      };
    }
    return {
      text: text.slice(0, from) + "**" + text.slice(to),
      from: from + 1,
      to: from + 1,
    };
  }

  // Selection includes the italic markers: *text* (or one layer of ***text***).
  const leadStars = /^\*+/.exec(selected)?.[0].length ?? 0;
  const trailStars = /\*+$/.exec(selected)?.[0].length ?? 0;
  const starRunIsOdd =
    leadStars > 0 && leadStars === trailStars && leadStars % 2 === 1;
  if (
    starRunIsOdd &&
    selected.length > leadStars + trailStars &&
    (from === 0 || text[from - 1] !== "*") &&
    (to === text.length || text[to] !== "*")
  ) {
    const inner = selected.slice(1, -1);
    return {
      text: text.slice(0, from) + inner + text.slice(to),
      from,
      to: from + inner.length,
    };
  }

  const beforeRun = countRunBefore(text, from, "*");
  const afterRun = countRunAfter(text, to, "*");
  if (beforeRun % 2 === 1 && afterRun % 2 === 1) {
    // Inside an odd star run (e.g. *text* or ***text***): remove one layer.
    return {
      text: text.slice(0, from - 1) + selected + text.slice(to + 1),
      from: from - 1,
      to: to - 1,
    };
  }

  const next = text.slice(0, from) + "*" + selected + "*" + text.slice(to);
  return { text: next, from: from + 1, to: to + 1 };
}

/** Inline code with backtick handling (double backticks when content has one). */
function toggleInlineCode(
  text: string,
  from: number,
  to: number,
): MarkdownFormatResult {
  const selected = text.slice(from, to);

  if (from === to) {
    const beforeRun = countRunBefore(text, from, "`");
    const afterRun = countRunAfter(text, to, "`");
    if (beforeRun > 0 && beforeRun === afterRun) {
      return {
        text: text.slice(0, from - 1) + text.slice(to + 1),
        from: from - 1,
        to: from - 1,
      };
    }
    return {
      text: text.slice(0, from) + "``" + text.slice(to),
      from: from + 1,
      to: from + 1,
    };
  }

  // Selection includes the backticks: `code` / ``code`` → code.
  const leadTicks = /^`+/.exec(selected)?.[0].length ?? 0;
  const trailTicks = /`+$/.exec(selected)?.[0].length ?? 0;
  if (
    leadTicks > 0 &&
    leadTicks === trailTicks &&
    selected.length > leadTicks + trailTicks &&
    (from === 0 || text[from - 1] !== "`") &&
    (to === text.length || text[to] !== "`")
  ) {
    let inner = selected.slice(leadTicks, selected.length - leadTicks);
    if (
      inner.length >= 2 &&
      inner.startsWith(" ") &&
      inner.endsWith(" ") &&
      inner.trim().length > 0
    ) {
      inner = inner.slice(1, -1);
    }
    return {
      text: text.slice(0, from) + inner + text.slice(to),
      from,
      to: from + inner.length,
    };
  }

  const before = text.slice(Math.max(0, from - 2), from);
  const after = text.slice(to, Math.min(text.length, to + 2));
  const beforeThree = text.slice(Math.max(0, from - 3), from);
  const afterThree = text.slice(to, Math.min(text.length, to + 3));

  // Wrapped by padded double backticks: `` `a `` / `` code ``.
  if (beforeThree === "`` " && afterThree === " ``") {
    return {
      text: text.slice(0, from - 3) + selected + text.slice(to + 3),
      from: from - 3,
      to: to - 3,
    };
  }

  // Wrapped by double backticks (possibly with CommonMark space padding).
  if (before === "``" && after === "``") {
    let inner = selected;
    let padLeft = 0;
    if (
      inner.length >= 2 &&
      inner.startsWith(" ") &&
      inner.endsWith(" ") &&
      inner.trim().length > 0
    ) {
      inner = inner.slice(1, -1);
      padLeft = 1;
    }
    const nextFrom = Math.max(0, from - 2 - padLeft);
    return {
      text: text.slice(0, from - 2) + inner + text.slice(to + 2),
      from: nextFrom,
      to: nextFrom + inner.length,
    };
  }

  // Wrapped by single backticks (and not part of a longer run).
  const doubleBefore = from >= 2 && text[from - 2] === "`";
  const doubleAfter = to + 1 < text.length && text[to + 1] === "`";
  if (before.endsWith("`") && after.startsWith("`") && !doubleBefore && !doubleAfter) {
    return {
      text: text.slice(0, from - 1) + selected + text.slice(to + 1),
      from: from - 1,
      to: to - 1,
    };
  }

  let marker = "`";
  let padding = "";
  if (selected.includes("`")) {
    marker = "``";
    if (
      selected.startsWith("`") ||
      selected.endsWith("`") ||
      selected.startsWith(" ") ||
      selected.endsWith(" ")
    ) {
      padding = " ";
    }
  }
  const insert = marker + padding + selected + padding + marker;
  return {
    text: text.slice(0, from) + insert + text.slice(to),
    from: from + marker.length + padding.length,
    to: from + marker.length + padding.length + selected.length,
  };
}

/** Insert or unwrap a Markdown link. */
function applyLinkFormat(
  text: string,
  from: number,
  to: number,
): MarkdownFormatResult {
  const selected = text.slice(from, to);

  if (from === to) {
    const placeholder = "[text](url)";
    const start = from + 1;
    return {
      text: text.slice(0, from) + placeholder + text.slice(to),
      from: start,
      to: start + "text".length,
    };
  }

  // Selecting a complete link unwraps it back to its label.
  const existing = /^\[([^\]]*)\]\(([^)\s]*)\)$/.exec(selected);
  if (existing) {
    const label = existing[1];
    return {
      text: text.slice(0, from) + label + text.slice(to),
      from,
      to: from + label.length,
    };
  }

  // A bare URL becomes the target; the label is left for the user to type.
  if (/^(?:https?:\/\/|mailto:)\S+$/i.test(selected.trim())) {
    return {
      text: text.slice(0, from) + `[](${selected})` + text.slice(to),
      from: from + 1,
      to: from + 1,
    };
  }

  const label = selected;
  const replacement = `[${label}](url)`;
  const urlStart = from + label.length + 3;
  return {
    text: text.slice(0, from) + replacement + text.slice(to),
    from: urlStart,
    to: urlStart + "url".length,
  };
}

/* -------------------------------------------------------------------------- */
/* Line / block formatting                                                    */
/* -------------------------------------------------------------------------- */

/** Splits a leading blockquote prefix from the rest of the line. */
function splitQuotePrefix(content: string): { prefix: string; body: string } {
  const match = /^(\s*(?:>[ \t]?)+)/.exec(content);
  if (!match) return { prefix: "", body: content };
  return { prefix: match[0], body: content.slice(match[0].length) };
}

const HEADING_RE = /^(\s*)(#{1,6})([ \t]+|$)/;

function applyHeading(contents: string[], level: number): string[] {
  const targetPrefix = `${"#".repeat(level)} `;
  const parts = contents.map((content) => {
    const { prefix, body } = splitQuotePrefix(content);
    return { prefix, body, match: HEADING_RE.exec(body) };
  });
  const nonBlank = parts.filter((part) => part.body.trim().length > 0);
  const allAtLevel =
    nonBlank.length > 0 &&
    nonBlank.every(
      (part) => part.match !== null && part.match[2].length === level,
    );

  return parts.map((part) => {
    const { prefix, body, match } = part;
    if (body.trim().length === 0 && nonBlank.length > 0) {
      return prefix + body;
    }
    if (allAtLevel) {
      const nextBody = match ? `${match[1]}${body.slice(match[0].length)}` : body;
      return prefix + nextBody;
    }
    if (match) {
      return prefix + `${match[1]}${targetPrefix}${body.slice(match[0].length)}`;
    }
    const indent = /^(\s*)/.exec(body)?.[1] ?? "";
    return prefix + `${indent}${targetPrefix}${body.slice(indent.length)}`;
  });
}

const QUOTE_RE = /^(\s*)>[ \t]?/;

function applyQuote(contents: string[]): string[] {
  const nonBlank = contents.filter((content) => content.trim().length > 0);
  const allQuoted =
    nonBlank.length > 0 && nonBlank.every((content) => QUOTE_RE.test(content));

  return contents.map((content) => {
    if (content.trim().length === 0 && nonBlank.length > 0) return content;
    if (allQuoted) return content.replace(QUOTE_RE, "$1");
    const indent = /^(\s*)/.exec(content)?.[1] ?? "";
    return `${indent}> ${content.slice(indent.length)}`;
  });
}

type ListKind = "bullet-list" | "ordered-list" | "task-list";

const LIST_RE = /^(\s*)([-*+]|\d+[.)])([ \t]+)(\[[ xX]\](?:[ \t]+|$))?/;

type ListInfo = {
  indent: string;
  rest: string;
  kind: ListKind;
};

function classifyListBody(body: string): ListInfo | null {
  const match = LIST_RE.exec(body);
  if (!match) return null;
  const checkbox = match[4] ?? "";
  const kind: ListKind = checkbox
    ? "task-list"
    : /^[-*+]/.test(match[2])
      ? "bullet-list"
      : "ordered-list";
  return {
    indent: match[1],
    rest: body.slice(match[0].length),
    kind,
  };
}

function applyList(contents: string[], kind: ListKind): string[] {
  const parts = contents.map((content) => {
    const { prefix, body } = splitQuotePrefix(content);
    return { prefix, body, info: classifyListBody(body) };
  });
  const nonBlank = parts.filter((part) => part.body.trim().length > 0);
  const allSame =
    nonBlank.length > 0 &&
    nonBlank.every((part) => part.info !== null && part.info.kind === kind);

  let orderedCounter = 0;
  const markerFor = (): string => {
    if (kind === "bullet-list") return "- ";
    if (kind === "task-list") return "- [ ] ";
    orderedCounter += 1;
    return `${orderedCounter}. `;
  };

  return parts.map((part) => {
    const { prefix, body, info } = part;
    const isBlank = body.trim().length === 0;

    // Leave empty lines alone when at least one real line is selected.
    if (isBlank && nonBlank.length > 0) return prefix + body;

    if (allSame) {
      if (!info) return prefix + body;
      return prefix + `${info.indent}${info.rest}`;
    }

    if (info) {
      return prefix + `${info.indent}${markerFor()}${info.rest}`;
    }

    const indent = /^(\s*)/.exec(body)?.[1] ?? "";
    return prefix + `${indent}${markerFor()}${body.slice(indent.length)}`;
  });
}

const FENCE_OPEN_RE = /^\s{0,3}(`{3,}|~{3,})(.*)$/;

type FenceBlock = { open: number; close: number };

/**
 * Scans the document for closed fenced code blocks. A closing fence must use
 * the same character as its opening fence, be at least as long, and carry no
 * info string, so fences inside a block (e.g. nested examples) don't confuse
 * the pairing.
 */
function findFenceBlocks(lines: LineInfo[]): FenceBlock[] {
  const blocks: FenceBlock[] = [];
  let openIndex = -1;
  let openChar = "";
  let openLength = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const match = FENCE_OPEN_RE.exec(lines[i].content);
    if (!match) continue;
    const fence = match[1];
    const rest = match[2];
    if (openIndex === -1) {
      // CommonMark: backtick fence info strings may not contain backticks.
      if (fence[0] === "`" && rest.includes("`")) continue;
      openIndex = i;
      openChar = fence[0];
      openLength = fence.length;
    } else if (
      fence[0] === openChar &&
      fence.length >= openLength &&
      rest.trim().length === 0
    ) {
      blocks.push({ open: openIndex, close: i });
      openIndex = -1;
    }
  }

  return blocks;
}

function unwrapFencePair(
  text: string,
  lines: LineInfo[],
  pair: FenceBlock,
  from: number,
  to: number,
): MarkdownFormatResult {
  const openLine = lines[pair.open];
  const closeLine = lines[pair.close];
  const innerStart = openLine.end;
  const innerEnd = closeLine.start;
  let innerText = text.slice(innerStart, innerEnd);

  // When a block ends at EOF without a newline after the closing fence, the
  // last newline in the body is the separator the wrapper added before the
  // closing fence. Dropping it makes wrap → unwrap round-trip cleanly for
  // notes that don't end in a newline.
  const closingAtEofWithoutNewline =
    closeLine.end === closeLine.contentEnd && closeLine.end === text.length;
  if (closingAtEofWithoutNewline && innerText.endsWith("\n")) {
    innerText = innerText.slice(0, -1);
  }

  const nextText =
    text.slice(0, openLine.start) +
    innerText +
    text.slice(closeLine.end);

  const innerEndMapped = openLine.start + innerText.length;
  const mapOffset = (offset: number): number => {
    // At or before the opening fence → start of the unwrapped content.
    if (offset <= openLine.end) return offset <= openLine.start ? offset : openLine.start;
    // Inside the fenced content → shift left by the removed opening line.
    if (offset < closeLine.start) {
      return Math.min(offset - (openLine.end - openLine.start), innerEndMapped);
    }
    // On the closing fence → end of the unwrapped content. Offsets after the
    // closing line keep whatever followed the block, shifted left.
    return innerEndMapped + Math.max(0, offset - closeLine.end);
  };

  return {
    text: nextText,
    from: mapOffset(from),
    to: mapOffset(to),
  };
}

/**
 * Toggles a fenced code block:
 * - inside a fenced block (surrounding fences) → removes the fences;
 * - selection including the fence lines → removes the fences;
 * - otherwise wraps the affected lines in ``` fences.
 */
function toggleCodeBlock(
  text: string,
  from: number,
  to: number,
): MarkdownFormatResult {
  const lines = splitLines(text);
  const { first, last } = affectedLineRange(lines, from, to);
  const blocks = findFenceBlocks(lines);

  // Any overlapping closed fence is unwrapped, whether the cursor is inside
  // the body, on a fence line, or the selection contains/overlaps the block.
  const enclosingBlock = blocks.find(
    (block) => first <= block.close && last >= block.open,
  );
  if (enclosingBlock) {
    return unwrapFencePair(text, lines, enclosingBlock, from, to);
  }

  // Wrap the affected lines.
  const regionStart = lines[first].start;
  const regionEnd = lines[last].end;
  const before = text.slice(0, regionStart);
  const region = text.slice(regionStart, regionEnd);
  const after = text.slice(regionEnd);

  if (region.length === 0) {
    const block = "```\n\n```";
    const cursor = regionStart + "```\n".length;
    return { text: before + block + after, from: cursor, to: cursor };
  }

  const block = region.endsWith("\n")
    ? `\`\`\`\n${region}\`\`\`\n`
    : `\`\`\`\n${region}\n\`\`\``;
  const shift = "```\n".length;
  return {
    text: before + block + after,
    from: from + shift,
    to: to + shift,
  };
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Applies a formatting command to `text` for selection `[from, to)`.
 *
 * - Inline commands wrap the selection or toggle existing markers off; a
 *   collapsed cursor inserts an empty pair and places the caret inside.
 * - Heading / quote / list commands apply to every non-empty line touched by
 *   the selection; applying the same command again removes it.
 * - Code block wraps the affected lines in fences, or removes surrounding
 *   fences when the selection is already inside a fenced block.
 * - Link wraps the selection as `[label](url)` and selects the placeholder for
 *   the user to replace; a bare URL becomes the target and a selected link is
 *   unwrapped back to its label.
 */
export function applyMarkdownFormat(
  text: string,
  from: number,
  to: number,
  action: MarkdownFormatAction,
): MarkdownFormatResult {
  const range = normalizeRange(text, from, to);

  switch (action) {
    case "bold":
      return togglePairedMarker(text, range.from, range.to, "**");
    case "strike":
      return togglePairedMarker(text, range.from, range.to, "~~");
    case "italic":
      return toggleItalic(text, range.from, range.to);
    case "inline-code":
      return toggleInlineCode(text, range.from, range.to);
    case "link":
      return applyLinkFormat(text, range.from, range.to);
    case "h1":
      return rewriteAffectedLines(text, range.from, range.to, (contents) =>
        applyHeading(contents, 1),
      );
    case "h2":
      return rewriteAffectedLines(text, range.from, range.to, (contents) =>
        applyHeading(contents, 2),
      );
    case "h3":
      return rewriteAffectedLines(text, range.from, range.to, (contents) =>
        applyHeading(contents, 3),
      );
    case "quote":
      return rewriteAffectedLines(text, range.from, range.to, applyQuote);
    case "bullet-list":
      return rewriteAffectedLines(text, range.from, range.to, (contents) =>
        applyList(contents, "bullet-list"),
      );
    case "ordered-list":
      return rewriteAffectedLines(text, range.from, range.to, (contents) =>
        applyList(contents, "ordered-list"),
      );
    case "task-list":
      return rewriteAffectedLines(text, range.from, range.to, (contents) =>
        applyList(contents, "task-list"),
      );
    case "code-block":
      return toggleCodeBlock(text, range.from, range.to);
    default: {
      const exhaustive: never = action;
      void exhaustive;
      return { text, from: range.from, to: range.to };
    }
  }
}

/**
 * Indents every line touched by the selection by `indent` (default two
 * spaces). Used by the Tab key binding.
 */
export function indentMarkdownSelection(
  text: string,
  from: number,
  to: number,
  indent: string = MARKDOWN_INDENT,
): MarkdownFormatResult {
  const range = normalizeRange(text, from, to);
  if (indent.length === 0) return { text, from: range.from, to: range.to };
  return rewriteAffectedLines(text, range.from, range.to, (contents) =>
    contents.map((content) => indent + content),
  );
}

/**
 * Removes up to one indentation level from every line touched by the
 * selection. Used by the Shift-Tab key binding.
 */
export function outdentMarkdownSelection(
  text: string,
  from: number,
  to: number,
  indent: string = MARKDOWN_INDENT,
): MarkdownFormatResult {
  const range = normalizeRange(text, from, to);
  return rewriteAffectedLines(text, range.from, range.to, (contents) =>
    contents.map((content) => {
      if (content.startsWith("\t")) return content.slice(1);
      let remove = 0;
      while (remove < indent.length && content[remove] === " ") remove += 1;
      return content.slice(remove);
    }),
  );
}
