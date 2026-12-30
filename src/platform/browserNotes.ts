import { CURRENT_SCHEMA_VERSION } from "../db/schema";
import { migrateLegacyNote } from "../markdown/legacyMigration";
import { normalizeNote } from "../markdown/noteModel";
import type { ParsedQuery } from "../search/parseQuery";
import { tagMatchesFilter, type TagUsage } from "../tags/tagTree";
import type { Note } from "../types/note";

/**
 * Browser preview storage. The desktop app uses SQLite; when the frontend is
 * opened in a normal browser (development or Playwright) the same repository
 * functions fall back to this localStorage implementation so every UI flow can
 * be exercised without native windows.
 */
const NOTES_STORAGE_KEY = "quick-note.notes.v1";
const SCHEMA_VERSION_KEY = "quick-note.notes.schema-version";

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

function parseStoredNotes(raw: string | null): Note[] {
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

function readStoredVersion(): number {
  try {
    const raw = window.localStorage.getItem(SCHEMA_VERSION_KEY);
    const parsed = Number.parseInt(raw ?? "", 10);

    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredVersion(): void {
  try {
    window.localStorage.setItem(
      SCHEMA_VERSION_KEY,
      String(CURRENT_SCHEMA_VERSION),
    );
  } catch (error) {
    console.error("Failed to save browser notes schema version", error);
  }
}

/**
 * Apply the same v1 -> v2 migration as the SQLite database: old title +
 * plain content become Markdown content with a leading H1. Tags are separate
 * and untouched. Seeding helpers for tests should write schema version 2 so
 * intentionally provided Markdown fixtures are not migrated again.
 */
function migrateIfNeeded(): void {
  if (readStoredVersion() >= CURRENT_SCHEMA_VERSION) {
    return;
  }

  let raw: string | null = null;

  try {
    raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
  } catch (error) {
    console.error("Failed to read browser notes", error);
    return;
  }

  const notes = parseStoredNotes(raw);

  try {
    writeNotes(notes.map(migrateLegacyNote));
    writeStoredVersion();
  } catch (error) {
    // A read-only / full storage must not turn every query into an exception;
    // the in-memory migrated list is still returned for this session.
    console.error("Failed to persist browser notes migration", error);
  }
}

function readNotes(): Note[] {
  migrateIfNeeded();

  try {
    return parseStoredNotes(window.localStorage.getItem(NOTES_STORAGE_KEY));
  } catch (error) {
    console.error("Failed to read browser notes", error);
    return [];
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

function matchesTagFilters(note: Note, tagFilters: string[]): boolean {
  return tagFilters.every((filter) =>
    note.tags.some((tag) => tagMatchesFilter(tag, filter)),
  );
}

export async function listNotes(): Promise<Note[]> {
  return sortNotes(readNotes()).map(cloneNote);
}

export async function getNoteById(noteId: string): Promise<Note | null> {
  const note = readNotes().find((candidate) => candidate.id === noteId);

  return note ? cloneNote(note) : null;
}

export async function searchNotes(
  query: ParsedQuery,
  tagFilters: string[] = [],
): Promise<Note[]> {
  const notes = readNotes();
  let matching: Note[];

  switch (query.type) {
    case "recent":
      matching = notes;
      break;

    case "tag":
      matching = notes.filter((note) =>
        note.tags.some((tag) => tagMatchesFilter(tag, query.value)),
      );
      break;

    case "text": {
      const needle = query.value.toLowerCase();

      matching = notes.filter(
        (note) =>
          note.title.toLowerCase().includes(needle) ||
          note.content.toLowerCase().includes(needle),
      );
      break;
    }
  }

  return sortNotes(
    matching.filter((note) => matchesTagFilters(note, tagFilters)),
  ).map(cloneNote);
}

export async function listTagUsages(): Promise<TagUsage[]> {
  const usages: TagUsage[] = [];

  for (const note of readNotes()) {
    for (const tag of note.tags) {
      usages.push({ noteId: note.id, tag });
    }
  }

  return usages;
}

export async function insertNote(note: Note): Promise<void> {
  const notes = readNotes();

  if (notes.some((candidate) => candidate.id === note.id)) {
    throw new Error("A note with this id already exists");
  }

  notes.push(normalizeNote(cloneNote(note)));
  writeNotes(notes);
}

export async function updateNote(note: Note): Promise<void> {
  const notes = readNotes();
  const index = notes.findIndex((candidate) => candidate.id === note.id);

  if (index === -1) {
    throw new Error("The note to update was not found");
  }

  notes[index] = {
    ...normalizeNote(cloneNote(note)),
    createdAt: notes[index].createdAt,
  };
  writeNotes(notes);
}

export async function updateNoteContent(
  noteId: string,
  title: string,
  content: string,
  updatedAt: string,
): Promise<void> {
  const notes = readNotes();
  const index = notes.findIndex((candidate) => candidate.id === noteId);

  if (index === -1) {
    throw new Error("The note to update was not found");
  }

  notes[index] = {
    ...notes[index],
    title,
    content,
    updatedAt,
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
