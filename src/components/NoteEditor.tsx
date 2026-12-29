import type { Note } from "../types/note";
import { formatUpdatedAt } from "../utils/formatDate";
import { AlertIcon, CheckIcon, TrashIcon } from "./icons";
import { TagInput } from "./TagInput";

export type EditorSaveState = "idle" | "saving" | "saved" | "error";

type NoteEditorProps = {
  note: Note;
  saveState: EditorSaveState;
  onUpdateNote: (updates: Pick<Note, "title" | "content" | "tags">) => void;
  onSaveNote: () => void;
  onDeleteNote: () => void;
  onSaveTags: (tags: string[]) => void;
};

/**
 * Controlled editor. Title/content are saved when the field loses focus and
 * tags are saved when their field blurs or Enter is pressed. The main window
 * decides whether a write is actually needed.
 */
export function NoteEditor({
  note,
  saveState,
  onUpdateNote,
  onSaveNote,
  onDeleteNote,
  onSaveTags,
}: NoteEditorProps) {
  const displayTitle = note.title.trim() || "Untitled note";

  function handleTitleChange(title: string) {
    onUpdateNote({ title, content: note.content, tags: note.tags });
  }

  function handleContentChange(content: string) {
    onUpdateNote({ title: note.title, content, tags: note.tags });
  }

  return (
    <section
      className="note-editor"
      aria-label="Note editor"
      data-testid="note-editor"
    >
      <div className="editor-toolbar">
        <div className="editor-heading">
          <p className="eyebrow">Editing</p>
          <h2 className="editor-note-title">{displayTitle}</h2>
          <p className="editor-updated">
            Updated {formatUpdatedAt(note.updatedAt)}
          </p>
        </div>

        <div className="editor-actions">
          <span
            className={`save-indicator ${saveState}`}
            data-testid="editor-save-status"
            role="status"
            aria-live="polite"
          >
            {saveState === "saving" ? (
              <>
                <span className="spinner spinner-small" aria-hidden="true" />
                Saving changes…
              </>
            ) : saveState === "error" ? (
              <>
                <AlertIcon size={14} />
                Couldn&apos;t save
              </>
            ) : (
              <>
                <CheckIcon size={14} />
                Up to date
              </>
            )}
          </span>
          <button
            type="button"
            className="danger-ghost-button"
            onClick={onDeleteNote}
            title="Delete this note"
            data-testid="delete-note"
          >
            <TrashIcon size={15} />
            Delete
          </button>
        </div>
      </div>

      <label className="field-group">
        <span className="field-label">Title</span>
        <input
          className="text-input title-input"
          value={note.title}
          onChange={(event) => handleTitleChange(event.currentTarget.value)}
          onBlur={onSaveNote}
          placeholder="Note title"
          autoComplete="off"
          spellCheck={false}
          data-testid="note-title-input"
        />
      </label>

      <label className="field-group field-group-grow">
        <span className="field-label">Content</span>
        <textarea
          className="text-input content-input"
          value={note.content}
          onChange={(event) => handleContentChange(event.currentTarget.value)}
          onBlur={onSaveNote}
          placeholder="Write a short note..."
          spellCheck
          data-testid="note-content-input"
        />
      </label>

      {/* Keyed by note id so a different note's tags appear in the same render
          as its title/content, without a one-frame flash of the old draft. */}
      <TagInput key={note.id} tags={note.tags} onChange={onSaveTags} />
    </section>
  );
}
