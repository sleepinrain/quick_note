export type Note = {
  id: string;
  /**
   * Derived from the first non-empty Markdown line before writing. Kept as a
   * cached column for list/search queries; the UI no longer edits it.
   */
  title: string;
  /** Markdown source. */
  content: string;
  /** Independent tags (Joplin-style), normalized to lowercase. */
  tags: string[];
  createdAt: string;
  updatedAt: string;
};
