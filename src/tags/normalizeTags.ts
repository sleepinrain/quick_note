/** Normalize a single tag: trim surrounding whitespace, drop leading `#`, lowercase. */
export function normalizeTagName(value: string): string {
  return value.trim().replace(/^#+/, "").trim().toLowerCase();
}

/**
 * Normalize tags from the comma-separated text input. Empty entries are
 * dropped and duplicates are removed while preserving first-seen order.
 */
export function normalizeTags(value: string): string[] {
  const normalizedTags = value
    .split(",")
    .map(normalizeTagName)
    .filter(Boolean);

  return [...new Set(normalizedTags)];
}

/** Normalize an already-split tag list (used by the chip-based tag editor). */
export function normalizeTagList(tags: string[]): string[] {
  const normalizedTags = tags.map(normalizeTagName).filter(Boolean);

  return [...new Set(normalizedTags)];
}
