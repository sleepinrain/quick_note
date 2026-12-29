import type { ParsedQuery } from "../search/parseQuery";
import type { Note } from "../types/note";
import { isTauriRuntime } from "../platform/runtime";
import * as browserNotes from "../platform/browserNotes";
import * as sqliteNotes from "../db/notes";

/**
 * Single entry point for note persistence. The desktop app stores notes in
 * SQLite through the Tauri SQL plugin; browser preview mode uses localStorage.
 */
export function listNotes(): Promise<Note[]> {
  return isTauriRuntime() ? sqliteNotes.listNotes() : browserNotes.listNotes();
}

export function getNoteById(noteId: string): Promise<Note | null> {
  return isTauriRuntime()
    ? sqliteNotes.getNoteById(noteId)
    : browserNotes.getNoteById(noteId);
}

export function searchNotes(query: ParsedQuery): Promise<Note[]> {
  return isTauriRuntime()
    ? sqliteNotes.searchNotes(query)
    : browserNotes.searchNotes(query);
}

export function insertNote(note: Note): Promise<void> {
  return isTauriRuntime()
    ? sqliteNotes.insertNote(note)
    : browserNotes.insertNote(note);
}

export function updateNote(note: Note): Promise<void> {
  return isTauriRuntime()
    ? sqliteNotes.updateNote(note)
    : browserNotes.updateNote(note);
}

export function deleteNote(noteId: string): Promise<void> {
  return isTauriRuntime()
    ? sqliteNotes.deleteNote(noteId)
    : browserNotes.deleteNote(noteId);
}
