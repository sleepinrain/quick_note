import type { Note } from "../types/note";

export type NoteRow = {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
  tag_name: string | null;
};

export function rowToNote(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    tags: [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function rowsToNotes(rows: NoteRow[]): Note[] {
  const notesById = new Map<string, Note>();

  for (const row of rows) {
    let note = notesById.get(row.id);

    if (!note) {
      note = rowToNote(row);
      notesById.set(row.id, note);
    }

    if (row.tag_name !== null) {
      note.tags.push(row.tag_name);
    }
  }

  return [...notesById.values()];
}
