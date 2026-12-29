/**
 * Escape user input for a SQLite `LIKE` pattern using `!` as the escape
 * character. Without this, a query containing `%` or `_` would be treated as a
 * wildcard instead of a literal character.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[!%_]/g, (character) => `!${character}`);
}

export function containsPattern(value: string): string {
  return `%${escapeLikePattern(value)}%`;
}
