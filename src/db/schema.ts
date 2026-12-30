/**
 * Current data/schema generation.
 *
 * v1: notes + tags + note_tags, plain content with a separate title column.
 * v2: title becomes a value derived from Markdown content (migrated from the
 *     old title column), tags stay independent in note_tags; app_meta tracks
 *     the migration version so read-only windows wait for it.
 */
export const CURRENT_SCHEMA_VERSION = 2;

export const DATABASE_SCHEMA = [
  `
  CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS note_tags (
    note_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    PRIMARY KEY (note_id, tag_id),
    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
  )
  `,
  `
  CREATE INDEX IF NOT EXISTS idx_notes_updated_at
  ON notes(updated_at)
  `,
  `
  CREATE INDEX IF NOT EXISTS idx_note_tags_tag_id
  ON note_tags(tag_id)
  `,
  `
  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )
  `,
];
