import { BrandMark } from "./BrandMark";
import { AlertIcon, NoteIcon, PlusIcon, SearchIcon } from "./icons";

type EmptyStateProps =
  | { mode: "loading" }
  | { mode: "no-notes"; onCreateNote: () => void; tip?: string | null }
  | {
      mode: "no-results";
      query: string;
      tags?: string[];
      onClearSearch: () => void;
    }
  | { mode: "no-selection"; onCreateNote: () => void }
  | { mode: "error"; onRetry: () => void };

/**
 * Right-hand workspace placeholder used when there is no note to edit. Each
 * mode explains what happened and offers the single most useful next action
 * instead of leaving a blank panel.
 */
export function EmptyState(props: EmptyStateProps) {
  switch (props.mode) {
    case "loading":
      return (
        <section
          className="empty-state"
          data-testid="empty-state"
          data-empty-mode="loading"
          aria-busy="true"
        >
          <div className="empty-medallion" aria-hidden="true">
            <span className="spinner spinner-large" />
          </div>
          <p className="eyebrow">Loading</p>
          <h2>Gathering your notes…</h2>
          <p className="empty-description">This only takes a moment.</p>
        </section>
      );

    case "error":
      return (
        <section
          className="empty-state"
          data-testid="empty-state"
          data-empty-mode="error"
        >
          <div
            className="empty-medallion empty-medallion-error"
            aria-hidden="true"
          >
            <AlertIcon size={34} />
          </div>
          <p className="eyebrow">Storage issue</p>
          <h2>Your notes couldn&apos;t be loaded.</h2>
          <p className="empty-description">
            Local storage or the database did not answer. Your notes are safe —
            try loading them again.
          </p>
          <div className="empty-actions">
            <button
              type="button"
              className="primary-button"
              onClick={props.onRetry}
              data-testid="empty-retry"
            >
              Try again
            </button>
          </div>
        </section>
      );

    case "no-results": {
      const query = props.query.trim();
      const tags = props.tags ?? [];

      return (
        <section
          className="empty-state"
          data-testid="empty-state"
          data-empty-mode="no-results"
        >
          <div className="empty-medallion" aria-hidden="true">
            <SearchIcon size={32} />
          </div>
          <p className="eyebrow">No matches</p>
          <h2>Nothing matches those filters.</h2>
          <p className="empty-description">
            {query
              ? `No notes match “${query}”${
                  tags.length > 0 ? " with the selected tags" : ""
                }.`
              : "No notes carry all of the selected tags."}{" "}
            Try another word, remove a tag filter, or search for a #tag.
          </p>
          {tags.length > 0 || query ? (
            <div className="empty-query" aria-label="Active filters">
              {query ? (
                <span className="empty-query-chip">Search: {query}</span>
              ) : null}
              {tags.map((tag) => (
                <span key={tag} className="tag-chip">
                  #{tag}
                </span>
              ))}
            </div>
          ) : null}
          <div className="empty-actions">
            <button
              type="button"
              className="primary-button"
              onClick={props.onClearSearch}
              data-testid="clear-search-empty"
            >
              Clear search &amp; filters
            </button>
          </div>
        </section>
      );
    }

    case "no-selection":
      return (
        <section
          className="empty-state"
          data-testid="empty-state"
          data-empty-mode="no-selection"
        >
          <div className="empty-medallion" aria-hidden="true">
            <NoteIcon size={32} />
          </div>
          <p className="eyebrow">Nothing open</p>
          <h2>Pick a note to start.</h2>
          <p className="empty-description">
            Choose a note from the list, or create a fresh one.
          </p>
          <div className="empty-actions">
            <button
              type="button"
              className="primary-button"
              onClick={props.onCreateNote}
              data-testid="empty-create-note"
            >
              <PlusIcon size={16} />
              Create a note
            </button>
          </div>
        </section>
      );

    case "no-notes":
    default:
      return (
        <section
          className="empty-state"
          data-testid="empty-state"
          data-empty-mode="no-notes"
        >
          <div
            className="empty-medallion empty-medallion-brand"
            aria-hidden="true"
          >
            <BrandMark size={58} />
          </div>
          <p className="eyebrow">A clean page</p>
          <h2>Start with a quick note.</h2>
          <p className="empty-description">
            Write Markdown, add a few tags, and find it again in seconds. The
            first line of your note becomes its title.
          </p>
          <div className="empty-actions">
            <button
              type="button"
              className="primary-button"
              onClick={props.onCreateNote}
              data-testid="empty-create-note"
            >
              <PlusIcon size={16} />
              Create a note
            </button>
          </div>
          {props.tip ? <p className="empty-tip">{props.tip}</p> : null}
        </section>
      );
  }
}
