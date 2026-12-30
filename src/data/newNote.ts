import { deriveTitle } from "../markdown/deriveTitle";
import type { Note } from "../types/note";

/**
 * Builds an empty standalone note. The Markdown-first model has no separate
 * title input: the cached title is derived from the content and normalized
 * again by the data facade before it is written.
 */
export function buildNewNote(content = ""): Note {
  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    title: deriveTitle(content),
    content,
    tags: [],
    createdAt: now,
    updatedAt: now,
  };
}
