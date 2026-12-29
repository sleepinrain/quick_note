import type { AppSettings } from "./settings";

export type NotesChangedReason = "created" | "updated" | "deleted" | "tags";

export type NotesChangedPayload = {
  noteId: string | null;
  reason: NotesChangedReason;
};

export type NoteEventPayload = {
  noteId: string;
};

export type AppEventMap = {
  "notes-changed": NotesChangedPayload;
  "open-preview": NoteEventPayload;
  "edit-note": NoteEventPayload;
  "new-note": null;
  "focus-search-input": null;
  "settings-changed": AppSettings;
};
