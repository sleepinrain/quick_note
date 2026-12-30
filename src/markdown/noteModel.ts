import { normalizeTagList } from "../tags/normalizeTags";
import type { Note } from "../types/note";
import { deriveTitle } from "./deriveTitle";

/**
 * Normalize the fields Quick Note derives instead of storing independently:
 * the title comes from the Markdown content and tags are trimmed, lowercased
 * and de-duplicated. Writes always pass through this helper so the database,
 * browser fallback and UI share one definition.
 */
export function normalizeNote(note: Note): Note {
  return {
    ...note,
    title: deriveTitle(note.content),
    tags: normalizeTagList(note.tags),
  };
}
