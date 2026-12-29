import type { Note } from "../types/note";
import { buildExcerpt } from "../utils/excerpt";
import { formatUpdatedAt } from "../utils/formatDate";

type NoteListProps = {
  notes: Note[];
  selectedNoteId: string | null;
  onSelectNote: (noteId: string) => void;
  loading: boolean;
  emptyMessage: string;
};

const MAX_VISIBLE_TAGS = 3;

export function NoteList({
  notes,
  selectedNoteId,
  onSelectNote,
  loading,
  emptyMessage,
}: NoteListProps) {
  return (
    <aside className="note-list" aria-label="Notes" data-testid="note-list">
      <div className="note-list-header">
        <span className="panel-label">Notes</span>
        <span
          className="count-pill"
          aria-label={`${notes.length} ${notes.length === 1 ? "note" : "notes"}`}
        >
          {notes.length}
        </span>
      </div>

      <div className="note-list-items">
        {loading ? (
          <p className="list-empty" data-testid="note-list-empty">
            Loading notes…
          </p>
        ) : notes.length === 0 ? (
          <p className="list-empty" data-testid="note-list-empty">
            {emptyMessage}
          </p>
        ) : (
          notes.map((note) => {
            const isActive = note.id === selectedNoteId;
            const title = note.title.trim() || "Untitled note";
            const hiddenTags = note.tags.length - MAX_VISIBLE_TAGS;

            return (
              <button
                type="button"
                key={note.id}
                className={
                  isActive ? "note-list-item active" : "note-list-item"
                }
                aria-current={isActive ? "true" : undefined}
                data-testid="note-list-item"
                data-note-id={note.id}
                onClick={() => onSelectNote(note.id)}
                onMouseDown={(event) => {
                  if (event.button !== 0) {
                    return;
                  }

                  // Clicking a note while its neighbour is being edited blurs
                  // the editor first. That blur-save refreshes and re-sorts the
                  // list, which can move the item out from under the pointer
                  // before `click` fires. Select on the next tick — after the
                  // blur-save has captured the note being edited — so switching
                  // notes never depends on the list staying still.
                  window.setTimeout(() => {
                    onSelectNote(note.id);
                  }, 0);
                }}
                title={title}
              >
                <span className="note-item-title">{title}</span>
                <span className="note-item-excerpt">
                  {buildExcerpt(note.content, "", 110)}
                </span>
                <span className="note-item-meta">
                  <span className="note-item-time">
                    {formatUpdatedAt(note.updatedAt)}
                  </span>
                  {note.tags.length > 0 ? (
                    <span className="note-item-tags">
                      {note.tags.slice(0, MAX_VISIBLE_TAGS).map((tag) => (
                        <span key={tag} className="tag-chip">
                          #{tag}
                        </span>
                      ))}
                      {hiddenTags > 0 ? (
                        <span
                          className="tag-chip tag-chip-more"
                          title={note.tags.map((tag) => `#${tag}`).join(" ")}
                        >
                          +{hiddenTags}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
