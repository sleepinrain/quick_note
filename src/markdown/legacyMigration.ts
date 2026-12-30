import type { Note } from "../types/note";
import { deriveTitle, UNTITLED_NOTE_TITLE } from "./deriveTitle";
import { markdownToPlainText } from "./plainText";

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function firstNonEmptyLine(content: string): string | null {
  for (const line of content.replace(/\r\n?/g, "\n").split("\n")) {
    if (line.trim()) {
      return line;
    }
  }

  return null;
}

function firstHeadingText(content: string): string | null {
  const line = firstNonEmptyLine(content);

  if (!line) {
    return null;
  }

  const match = /^\s{0,3}#\s+(.+?)\s*#*\s*$/.exec(line);

  return match ? collapseWhitespace(match[1]) : null;
}

function firstPlainTextLine(content: string): string | null {
  return markdownToPlainText(content).split("\n")[0]?.trim() || null;
}

/**
 * v0.1 stored a plain title separately from plain content. v0.2 edits Markdown
 * only, so migrate the old title into a leading H1 without losing content.
 * The function is idempotent: content whose first line already represents the
 * title (same H1, same plain-text line, or the already-migrated empty note) is
 * returned unchanged.
 */
export function migrateLegacyContent(title: string, content: string): string {
  const cleanTitle = collapseWhitespace(title);
  const normalizedContent = content.replace(/\r\n?/g, "\n");
  const trimmed = normalizedContent.trim();

  if (!cleanTitle) {
    return normalizedContent;
  }

  if (!trimmed) {
    // An already-migrated empty note gets the derived fallback title; do not
    // turn it into "# Untitled note" on a second pass.
    if (cleanTitle === UNTITLED_NOTE_TITLE) {
      return normalizedContent;
    }

    return `# ${cleanTitle}`;
  }

  if (trimmed === cleanTitle) {
    // The content already is the title text; keep the author's content verbatim
    // (a second migration pass must be a no-op here as well).
    return normalizedContent;
  }

  const heading = firstHeadingText(normalizedContent);

  if (heading && heading.toLowerCase() === cleanTitle.toLowerCase()) {
    return normalizedContent;
  }

  const firstPlainLine = firstPlainTextLine(normalizedContent);

  if (
    firstPlainLine &&
    firstPlainLine.toLowerCase() === cleanTitle.toLowerCase()
  ) {
    return normalizedContent;
  }

  return `# ${cleanTitle}\n\n${normalizedContent}`;
}

/**
 * Migrate a v0.1 note (separate title + plain content) into a Markdown note.
 * Tags are stored separately in note_tags and are intentionally untouched.
 */
export function migrateLegacyNote(note: Note): Note {
  const content = migrateLegacyContent(note.title, note.content);

  return {
    ...note,
    content,
    title: deriveTitle(content),
  };
}
