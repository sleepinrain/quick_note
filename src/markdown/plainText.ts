/**
 * Convert a Markdown document to readable plain text.
 *
 * Used for note-list and quick-search excerpts and for deriving a note title
 * from its first non-empty line. This is intentionally a lightweight,
 * dependency-free conversion for display; the rendered preview uses
 * markdown-it. Keep it deterministic so it can be unit tested in Node.
 */
export function markdownToPlainText(markdown: string): string {
  let text = markdown.replace(/\r\n?/g, "\n");

  // Protect backslash-escaped punctuation first so later emphasis/link rules
  // cannot consume an escaped `*`, `_`, bracket, etc.
  const escapedCharacters: string[] = [];
  text = text.replace(
    /\\([\\`*_{}[\]()#+\-.!>])/g,
    (_match, character: string) => {
      escapedCharacters.push(character);
      return `\uE000${escapedCharacters.length - 1}\uE001`;
    },
  );

  // Fenced code fences: keep the code text, drop the fence lines.
  text = text.replace(/^\s{0,3}(?:```|~~~)[^\n]*$/gm, "");

  // Images and links keep their readable label.
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1");
  text = text.replace(/<((?:https?:\/\/|mailto:)[^>]+)>/g, "$1");

  // Line breaks and HTML tags.
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<[^>]+>/g, " ");

  // Block markers.
  // ATX headings with no content (`#`, `# ###`) are empty headings.
  text = text.replace(/^\s{0,3}#{1,6}[ \t]*#*[ \t]*$/gm, "");
  // ATX headings may end with an optional closing sequence (`# Title ##`).
  text = text.replace(
    /^(\s{0,3}#{1,6}[ \t]+.*?)[ \t]+#+[ \t]*$/gm,
    "$1",
  );
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  text = text.replace(/^\s{0,3}(?:>\s?)+/gm, "");
  text = text.replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, "");
  text = text.replace(/^\s*[-*+]\s+/gm, "");
  text = text.replace(/^\s*\d+[.)]\s+/gm, "");
  text = text.replace(/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/gm, "");
  text = text.replace(
    /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm,
    "",
  );

  // Inline formatting.
  text = text.replace(/`+([^`]*)`+/g, "$1");
  text = text.replace(/\*\*\*(.+?)\*\*\*/g, "$1");
  text = text.replace(
    /(?<![\p{L}\p{N}_])___(.+?)___(?![\p{L}\p{N}_])/gu,
    "$1",
  );
  text = text.replace(/\*\*(.+?)\*\*/g, "$1");
  text = text.replace(
    /(?<![\p{L}\p{N}_])__(.+?)__(?![\p{L}\p{N}_])/gu,
    "$1",
  );
  text = text.replace(/\*(.+?)\*/g, "$1");
  // CommonMark does not treat intraword underscores as emphasis, so
  // `foo_bar_baz` must stay intact.
  text = text.replace(
    /(?<![\p{L}\p{N}_])_(.+?)_(?![\p{L}\p{N}_])/gu,
    "$1",
  );
  text = text.replace(/~~(.+?)~~/g, "$1");

  text = text.replace(
    /\uE000(\d+)\uE001/g,
    (_match, index: string) => escapedCharacters[Number(index)] ?? "",
  );

  // Table cell separators.
  text = text.replace(/\|/g, " ");

  return text
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
