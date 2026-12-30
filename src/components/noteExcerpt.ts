import { deriveTitle } from "../markdown/deriveTitle";
import { markdownToPlainText } from "../markdown/plainText";
import { buildExcerpt } from "../utils/excerpt";

/**
 * Build the one-line summary shown in the note list and Quick Search.
 *
 * The note title is always derived from the first non-empty line, so that line
 * is removed before the excerpt is cut: a note starting with
 * `# Ideas for the garden` should not repeat "Ideas for the garden" as its own
 * summary. When only the title is present there is no body left and
 * `buildExcerpt` returns its "No content yet." placeholder.
 */
export function buildNoteExcerpt(
  content: string,
  query = "",
  maxLength = 140,
): string {
  const plainText = markdownToPlainText(content);
  const lines = plainText.split("\n");
  const title = deriveTitle(content);
  let firstLineIndex = 0;

  while (firstLineIndex < lines.length && lines[firstLineIndex].trim() === "") {
    firstLineIndex += 1;
  }

  if (firstLineIndex < lines.length) {
    const firstLine = lines[firstLineIndex].trim();
    // deriveTitle truncates long first lines with an ellipsis; compare against
    // the untruncated prefix so those notes still lose their title line.
    const titlePrefix = title.replace(/…$/, "");

    if (firstLine === title || firstLine.startsWith(titlePrefix)) {
      firstLineIndex += 1;
    }
  }

  return buildExcerpt(lines.slice(firstLineIndex).join("\n"), query, maxLength);
}
