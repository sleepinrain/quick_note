import type { ParsedQuery } from "../search/parseQuery";
import type { Note } from "../types/note";

/**
 * Browser preview storage. The desktop app uses SQLite; when the frontend is
 * opened in a normal browser (development or Playwright) the same repository
 * functions fall back to this localStorage implementation so every UI flow can
 * be exercised without native windows.
 */
const NOTES_STORAGE_KEY = "quick-note.notes.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseStoredNote(value: unknown): Note | null {
  if (!isRecord(value)) {
    return null;
  }

  const { id, title, content, tags, createdAt, updatedAt } = value;

  if (
    typeof id !== "string" ||
    typeof title !== "string" ||
    typeof content !== "string" ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string"
  ) {
    return null;
  }

  return {
    id,
    title,
    content,
    tags: Array.isArray(tags)
      ? tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    createdAt,
    updatedAt,
  };
}

function cloneNote(note: Note): Note {
  return { ...note, tags: [...note.tags] };
}

function readNotes(): Note[] {
  let raw: string | null = null;

  try {
    raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
  } catch (error) {
    console.error("Failed to read browser notes", error);
    return [];
  }

  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    const notes: Note[] = [];

    for (const item of parsed) {
      const note = parseStoredNote(item);

      if (note) {
        notes.push(note);
      }
    }

    return notes;
  } catch (error) {
    console.error("Failed to parse browser notes", error);
    return [];
  }
}

function writeNotes(notes: Note[]): void {
  try {
    window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch (error) {
    console.error("Failed to save browser notes", error);
    throw new Error("Browser storage is unavailable or full");
  }
}

function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort(
    (left, right) =>
      right.updatedAt.localeCompare(left.updatedAt) ||
      right.createdAt.localeCompare(left.createdAt) ||
      left.id.localeCompare(right.id),
  );
}

export async function listNotes(): Promise<Note[]> {
  return sortNotes(readNotes()).map(cloneNote);
}

export async function getNoteById(noteId: string): Promise<Note | null> {
  const note = readNotes().find((candidate) => candidate.id === noteId);

  return note ? cloneNote(note) : null;
}

export async function searchNotes(query: ParsedQuery): Promise<Note[]> {
  const notes = readNotes();

  switch (query.type) {
    case "recent":
      return sortNotes(notes).map(cloneNote);

    case "tag":
      return sortNotes(
        notes.filter((note) => note.tags.includes(query.value)),
      ).map(cloneNote);

    case "text": {
      const needle = query.value.toLowerCase();

      return sortNotes(
        notes.filter(
          (note) =>
            note.title.toLowerCase().includes(needle) ||
            note.content.toLowerCase().includes(needle),
        ),
      ).map(cloneNote);
    }
  }
}

export async function insertNote(note: Note): Promise<void> {
  const notes = readNotes();

  if (notes.some((candidate) => candidate.id === note.id)) {
    throw new Error("A note with this id already exists");
  }

  notes.push(cloneNote(note));
  writeNotes(notes);
}

export async function updateNote(note: Note): Promise<void> {
  const notes = readNotes();
  const index = notes.findIndex((candidate) => candidate.id === note.id);

  if (index === -1) {
    throw new Error("The note to update was not found");
  }

  notes[index] = {
    ...cloneNote(note),
    createdAt: notes[index].createdAt,
  };
  writeNotes(notes);
}

export async function deleteNote(noteId: string): Promise<void> {
  const notes = readNotes();
  const remaining = notes.filter((note) => note.id !== noteId);

  if (remaining.length !== notes.length) {
    writeNotes(remaining);
  }
}
