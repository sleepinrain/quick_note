import type { AppSettings } from "./settings";

export type NotesChangedReason = "created" | "updated" | "deleted" | "tags";

export type NotesChangedPayload = {
  noteId: string | null;
  reason: NotesChangedReason;
  /** Present when a dedicated quick-note window performed the write. */
  source?: "quick-note";
};

export type NoteEventPayload = {
  noteId: string;
};

export type AppEventMap = {
  "notes-changed": NotesChangedPayload;
  "open-preview": NoteEventPayload;
  "edit-note": NoteEventPayload;
  "new-note": null;
  "new-quick-note": null;
  "quick-note-close-requested": null;
  "focus-search-input": null;
  "settings-changed": AppSettings;
};
