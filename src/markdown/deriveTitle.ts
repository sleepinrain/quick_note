import { markdownToPlainText } from "./plainText";

export const UNTITLED_NOTE_TITLE = "Untitled note";

const MAX_TITLE_LENGTH = 80;

/**
 * Quick Note has no separate title field: the title shown in the note list and
 * preview is derived from the first non-empty line of the Markdown document
 * (a leading `# Heading` simply yields `Heading`). Returns "Untitled note"
 * for empty content.
 */
export function deriveTitle(markdown: string): string {
  const plainText = markdownToPlainText(markdown);
  const firstLine = plainText.split("\n").find((line) => line.trim().length > 0);

  if (!firstLine) {
    return UNTITLED_NOTE_TITLE;
  }

  const characters = Array.from(firstLine.trim());

  if (characters.length <= MAX_TITLE_LENGTH) {
    return characters.join("");
  }

  return `${characters.slice(0, MAX_TITLE_LENGTH - 1).join("").trimEnd()}…`;
}

/**
 * Remove a leading H1 when it is the note's derived title, so a preview shown
 * under the derived-title header does not repeat the same heading three times
 * (header, Markdown source, rendered preview). Notes without a leading title
 * heading are returned unchanged.
 */
export function stripLeadingTitleHeading(markdown: string): string {
  const normalized = markdown.replace(/\r\n?/g, "\n");
  const title = deriveTitle(normalized);

  const lines = normalized.split("\n");
  let index = 0;

  while (index < lines.length && lines[index].trim() === "") {
    index += 1;
  }

  if (index >= lines.length) {
    return normalized;
  }

  if (!/^\s{0,3}#[ \t]+/.test(lines[index])) {
    return normalized;
  }

  // Comparing deriveTitle of the heading line handles long titles (both are
  // truncated to the same 80 characters), emphasis inside the heading, and a
  // closing `##` sequence.
  if (deriveTitle(lines[index]) !== title) {
    return normalized;
  }

  const rest = lines.slice(index + 1);

  while (rest.length > 0 && rest[0].trim() === "") {
    rest.shift();
  }

  return rest.join("\n");
}
