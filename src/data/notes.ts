import type { ParsedQuery } from "../search/parseQuery";
import type { Note } from "../types/note";
import type { TagUsage } from "../tags/tagTree";
import { deriveTitle } from "../markdown/deriveTitle";
import { normalizeNote } from "../markdown/noteModel";
import { isTauriRuntime } from "../platform/runtime";
import * as browserNotes from "../platform/browserNotes";
import * as sqliteNotes from "../db/notes";

/**
 * Single entry point for note persistence. The desktop app stores notes in
 * SQLite through the Tauri SQL plugin; browser preview mode uses localStorage.
 *
 * Titles are always derived from Markdown content and tags are normalized
 * before writing, regardless of which backend is active.
 */
export function listNotes(): Promise<Note[]> {
  return isTauriRuntime() ? sqliteNotes.listNotes() : browserNotes.listNotes();
}

export function getNoteById(noteId: string): Promise<Note | null> {
  return isTauriRuntime()
    ? sqliteNotes.getNoteById(noteId)
    : browserNotes.getNoteById(noteId);
}

export function searchNotes(
  query: ParsedQuery,
  tagFilters: string[] = [],
): Promise<Note[]> {
  return isTauriRuntime()
    ? sqliteNotes.searchNotes(query, tagFilters)
    : browserNotes.searchNotes(query, tagFilters);
}

export function listTagUsages(): Promise<TagUsage[]> {
  return isTauriRuntime()
    ? sqliteNotes.listTagUsages()
    : browserNotes.listTagUsages();
}

export function insertNote(note: Note): Promise<void> {
  const normalized = normalizeNote(note);

  return isTauriRuntime()
    ? sqliteNotes.insertNote(normalized)
    : browserNotes.insertNote(normalized);
}

export function updateNote(note: Note): Promise<void> {
  const normalized = normalizeNote(note);

  return isTauriRuntime()
    ? sqliteNotes.updateNote(normalized)
    : browserNotes.updateNote(normalized);
}

/**
 * Persists a content-only edit (used by the quick-capture window). Tags and
 * creation time stay untouched, so tagging or editing metadata elsewhere is
 * never overwritten by an autosave from another window.
 */
export function updateNoteContent(
  noteId: string,
  content: string,
  updatedAt: string,
): Promise<void> {
  const title = deriveTitle(content);

  return isTauriRuntime()
    ? sqliteNotes.updateNoteContent(noteId, title, content, updatedAt)
    : browserNotes.updateNoteContent(noteId, title, content, updatedAt);
}

export function deleteNote(noteId: string): Promise<void> {
  return isTauriRuntime()
    ? sqliteNotes.deleteNote(noteId)
    : browserNotes.deleteNote(noteId);
}
