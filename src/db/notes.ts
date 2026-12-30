import type { Note } from "../types/note";
import { getDatabase } from "./client";
import { replaceNoteTags } from "./tags";
import type { ParsedQuery } from "../search/parseQuery";
import { containsPattern } from "../search/like";
import { rowsToNotes, type NoteRow } from "./transform";
import type { TagUsage } from "../tags/tagTree";

async function selectNotes(
  whereClause = "",
  bindValues: unknown[] = [],
): Promise<Note[]> {
  const db = await getDatabase();

  const rows = await db.select<NoteRow[]>(
    `
    SELECT
      n.id,
      n.title,
      n.content,
      n.created_at,
      n.updated_at,
      t.name AS tag_name
    FROM notes AS n
    LEFT JOIN note_tags AS nt ON nt.note_id = n.id
    LEFT JOIN tags AS t ON t.id = nt.tag_id
    ${whereClause}
    ORDER BY n.updated_at DESC, t.name ASC
    `,
    bindValues,
  );

  return rowsToNotes(rows);
}

export function listNotes(): Promise<Note[]> {
  return selectNotes();
}

export async function getNoteById(noteId: string): Promise<Note | null> {
  const notes = await selectNotes("WHERE n.id = $1", [noteId]);

  return notes[0] ?? null;
}

/**
 * A tag filter matches the tag itself and nested tags (`work` matches
 * `work/urgent` but not `workout`). The same placeholder is intentionally
 * reused inside the subquery; SQLite binds numbered parameters once.
 */
function tagExistsCondition(placeholder: string): string {
  return `
    EXISTS (
      SELECT 1
      FROM note_tags AS filter_nt
      INNER JOIN tags AS filter_t ON filter_t.id = filter_nt.tag_id
      WHERE filter_nt.note_id = n.id
        AND (
          filter_t.name = ${placeholder}
          OR substr(filter_t.name, 1, length(${placeholder}) + 1) = ${placeholder} || '/'
        )
    )
  `;
}

export async function searchNotes(
  query: ParsedQuery,
  tagFilters: string[] = [],
): Promise<Note[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let parameterIndex = 1;

  const nextPlaceholder = () => `$${parameterIndex++}`;

  if (query.type === "tag") {
    const placeholder = nextPlaceholder();
    conditions.push(tagExistsCondition(placeholder));
    values.push(query.value);
  } else if (query.type === "text") {
    const placeholder = nextPlaceholder();
    conditions.push(
      `(n.title LIKE ${placeholder} ESCAPE '!' OR n.content LIKE ${placeholder} ESCAPE '!')`,
    );
    values.push(containsPattern(query.value));
  }

  for (const filter of tagFilters) {
    const normalizedFilter = filter.trim().toLowerCase();

    if (!normalizedFilter) {
      continue;
    }

    const placeholder = nextPlaceholder();
    conditions.push(tagExistsCondition(placeholder));
    values.push(normalizedFilter);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  return selectNotes(whereClause, values);
}

export async function listTagUsages(): Promise<TagUsage[]> {
  const db = await getDatabase();

  const rows = await db.select<Array<{ note_id: string; name: string }>>(
    `
    SELECT nt.note_id AS note_id, t.name AS name
    FROM note_tags AS nt
    INNER JOIN tags AS t ON t.id = nt.tag_id
    ORDER BY t.name ASC, nt.note_id ASC
    `,
  );

  return rows.map((row) => ({ noteId: row.note_id, tag: row.name }));
}

export async function insertNote(note: Note): Promise<void> {
  const db = await getDatabase();

  await db.execute(
    `
    INSERT INTO notes (id, title, content, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5)
    `,
    [note.id, note.title, note.content, note.createdAt, note.updatedAt],
  );

  if (note.tags.length > 0) {
    await replaceNoteTags(note.id, note.tags);
  }
}

export async function updateNote(note: Note): Promise<void> {
  const db = await getDatabase();

  await db.execute(
    `
    UPDATE notes
    SET title = $1, content = $2, updated_at = $3
    WHERE id = $4
    `,
    [note.title, note.content, note.updatedAt, note.id],
  );
  await replaceNoteTags(note.id, note.tags);
}

/**
 * Updates only the Markdown content, its derived title cache and the modified
 * timestamp. Quick capture never claims ownership of tags, so a save from that
 * window must not replace `note_tags` or touch `created_at`.
 */
export async function updateNoteContent(
  noteId: string,
  title: string,
  content: string,
  updatedAt: string,
): Promise<void> {
  const db = await getDatabase();

  const result = await db.execute(
    `
    UPDATE notes
    SET title = $1, content = $2, updated_at = $3
    WHERE id = $4
    `,
    [title, content, updatedAt, noteId],
  );

  if (result.rowsAffected === 0) {
    throw new Error("The note to update was not found");
  }
}

export async function deleteNote(noteId: string): Promise<void> {
  const db = await getDatabase();

  await db.execute("DELETE FROM notes WHERE id = $1", [noteId]);
}
