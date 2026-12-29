import type { Note } from "../types/note";
import { getDatabase } from "./client";
import { replaceNoteTags } from "./tags";
import type { ParsedQuery } from "../search/parseQuery";
import { containsPattern } from "../search/like";
import { rowsToNotes, type NoteRow } from "./transform";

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

export function searchNotes(query: ParsedQuery): Promise<Note[]> {
  switch (query.type) {
    case "recent":
      return listNotes();

    case "tag":
      return selectNotes(
        `
        WHERE EXISTS (
          SELECT 1
          FROM note_tags AS search_nt
          INNER JOIN tags AS search_t ON search_t.id = search_nt.tag_id
          WHERE search_nt.note_id = n.id
            AND search_t.name = $1
        )
        `,
        [query.value],
      );

    case "text":
      return selectNotes(
        `
        WHERE n.title LIKE $1 ESCAPE '!'
           OR n.content LIKE $1 ESCAPE '!'
        `,
        [containsPattern(query.value)],
      );
  }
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

export async function deleteNote(noteId: string): Promise<void> {
  const db = await getDatabase();

  await db.execute("DELETE FROM notes WHERE id = $1", [noteId]);
}
