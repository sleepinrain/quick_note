const DEFAULT_MAX_LENGTH = 140;
const CONTEXT_BEFORE_MATCH = 32;

/**
 * Build a compact, single-line excerpt for search results. When the query
 * matches inside the content, keep some context before the match so the hit is
 * visible instead of always cutting the excerpt from the beginning.
 */
export function buildExcerpt(
  content: string,
  query = "",
  maxLength: number = DEFAULT_MAX_LENGTH,
): string {
  const text = content.replace(/\s+/g, " ").trim();

  if (!text) {
    return "No content yet.";
  }

  const limit = Math.max(16, Math.floor(maxLength));
  const term = query.trim().replace(/^#+/, "").trim();
  let start = 0;

  if (term) {
    const matchIndex = text.toLowerCase().indexOf(term.toLowerCase());

    if (matchIndex > limit * 0.6) {
      start = Math.max(0, matchIndex - CONTEXT_BEFORE_MATCH);
    }
  }

  let excerpt = text.slice(start, start + limit);

  if (start > 0) {
    excerpt = `…${excerpt}`;
  }

  if (start + limit < text.length) {
    excerpt = `${excerpt}…`;
  }

  return excerpt;
}
