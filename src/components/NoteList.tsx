import { deriveTitle } from "../markdown/deriveTitle";
import type { Note } from "../types/note";
import { formatUpdatedAt } from "../utils/formatDate";
import { SearchIcon } from "./icons";
import { buildNoteExcerpt } from "./noteExcerpt";

const MAX_VISIBLE_TAGS = 3;
const EXCERPT_LENGTH = 130;

type NoteListProps = {
  notes: Note[];
  selectedNoteId: string | null;
  onSelectNote: (noteId: string) => void;
  loading: boolean;
  emptyMessage: string;
};

/**
 * Middle column list. Every note is summarised from its Markdown source:
 * the title comes from the first non-empty line and the excerpt is built from
 * the plain-text conversion, so raw Markdown syntax never leaks into the list.
 */
export function NoteList({
  notes,
  selectedNoteId,
  onSelectNote,
  loading,
  emptyMessage,
}: NoteListProps) {
  return (
    <div
      className="note-list"
      role="region"
      aria-label="Notes"
      data-testid="note-list"
    >
      <div className="note-list-items">
        {loading ? (
          <p
            className="note-list-empty"
            role="status"
            data-testid="note-list-empty"
          >
            <span className="spinner spinner-small" aria-hidden="true" />
            Loading notes…
          </p>
        ) : notes.length === 0 ? (
          <div
            className="note-list-empty"
            role="status"
            data-testid="note-list-empty"
          >
            <span className="note-list-empty-icon" aria-hidden="true">
              <SearchIcon size={18} />
            </span>
            <span>{emptyMessage}</span>
          </div>
        ) : (
          notes.map((note) => {
            const isActive = note.id === selectedNoteId;
            const title = deriveTitle(note.content);
            const excerpt = buildNoteExcerpt(note.content, "", EXCERPT_LENGTH);
            const hiddenTags = note.tags.length - MAX_VISIBLE_TAGS;

            return (
              <button
                type="button"
                key={note.id}
                className={
                  isActive ? "note-list-item is-active" : "note-list-item"
                }
                aria-current={isActive ? "true" : undefined}
                data-testid="note-list-item"
                data-note-id={note.id}
                data-active={isActive ? "true" : "false"}
                title={title}
                onMouseDown={(event) => {
                  if (event.button === 0) {
                    // Select on mouse-down: the editor's blur-save may re-sort
                    // the list before `click` would fire, so waiting for click
                    // could drop the selection. The parent flushes the draft
                    // synchronously before switching.
                    onSelectNote(note.id);
                  }
                }}
                onClick={(event) => {
                  // Keyboard activation (Enter/Space) produces a click with
                  // detail 0; pointer clicks were already handled on mousedown.
                  if (event.detail === 0) {
                    onSelectNote(note.id);
                  }
                }}
              >
                <span className="note-item-title">{title}</span>
                <span className="note-item-excerpt">{excerpt}</span>
                <span className="note-item-meta">
                  <time className="note-item-time" dateTime={note.updatedAt}>
                    {formatUpdatedAt(note.updatedAt)}
                  </time>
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
    </div>
  );
}
