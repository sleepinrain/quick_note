import { useCallback, useEffect, useRef, useState } from "react";
import { toErrorMessage, useAppSettings } from "../components/AppSettingsProvider";
import { BrandMark } from "../components/BrandMark";
import { AlertIcon, CloseIcon, SearchIcon } from "../components/icons";
import { searchNotes } from "../data/notes";
import { hideQuickSearch, openNotePreview } from "../desktop/commands";
import { useAppEvent } from "../desktop/events";
import { deriveTitle } from "../markdown/deriveTitle";
import { parseQuery } from "../search/parseQuery";
import { formatShortcut } from "../settings/shortcut";
import type { Note } from "../types/note";
import { formatUpdatedAt } from "../utils/formatDate";
import { buildNoteExcerpt } from "../components/noteExcerpt";

const DEBOUNCE_MS = 100;

type SearchStatus = "loading" | "ready" | "error";

export function QuickSearchWindow() {
  const { settings } = useAppSettings();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [results, setResults] = useState<Note[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [status, setStatus] = useState<SearchStatus>("loading");
  const [refreshToken, setRefreshToken] = useState(0);
  const [openError, setOpenError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const openingRef = useRef(false);
  const requestRef = useRef(0);

  const focusInput = useCallback(() => {
    const input = inputRef.current;

    if (!input) {
      return;
    }

    input.focus({ preventScroll: true });
    input.select();
  }, []);

  // The search window should be ready to type in as soon as it appears.
  useEffect(() => {
    focusInput();
    window.addEventListener("focus", focusInput);

    return () => {
      window.removeEventListener("focus", focusInput);
    };
  }, [focusInput]);

  useAppEvent("focus-search-input", () => {
    focusInput();
  });

  // Debounce typing so a fast query only hits storage once it settles.
  useEffect(() => {
    if (query === debouncedQuery) {
      return;
    }

    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query, debouncedQuery]);

  // Search whenever the settled query or the data changes.
  useEffect(() => {
    let cancelled = false;
    const requestId = ++requestRef.current;
    const parsedQuery = parseQuery(debouncedQuery);

    setStatus("loading");

    searchNotes(parsedQuery)
      .then((foundNotes) => {
        if (cancelled || requestId !== requestRef.current) {
          return;
        }

        setResults(foundNotes);
        setStatus("ready");
        setOpenError(null);
        setSelectedNoteId((currentId) =>
          currentId && foundNotes.some((note) => note.id === currentId)
            ? currentId
            : (foundNotes[0]?.id ?? null),
        );
      })
      .catch((error: unknown) => {
        if (cancelled || requestId !== requestRef.current) {
          return;
        }

        console.error("Quick search failed", error);
        setStatus("error");
        setResults([]);
        setSelectedNoteId(null);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, refreshToken]);

  // Reflect edits, tag changes and deletions made in the main window while
  // keeping the current query.
  useAppEvent("notes-changed", () => {
    setDebouncedQuery(query);
    setRefreshToken((token) => token + 1);
  });

  // Keep the highlighted option visible when navigating with the keyboard.
  useEffect(() => {
    if (!selectedNoteId) {
      return;
    }

    document
      .getElementById(`quick-search-option-${selectedNoteId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedNoteId, results]);

  async function openSelectedNote(noteId: string) {
    if (openingRef.current) {
      return;
    }

    openingRef.current = true;
    setOpenError(null);

    try {
      // In the desktop app this hides Quick Search and shows the preview; in
      // the browser fallback the shared command opens (or reuses) the preview
      // popup and closes this one.
      await openNotePreview(noteId);
    } catch (error) {
      console.error("Failed to open note preview", error);
      setOpenError(toErrorMessage(error));
    } finally {
      openingRef.current = false;
    }
  }

  async function hideWindow() {
    try {
      await hideQuickSearch();
    } catch (error) {
      console.error("Failed to hide quick search", error);
      setOpenError(toErrorMessage(error));
    }
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) {
        return;
      }

      if (event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        void hideWindow();
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (results.length === 0) {
          return;
        }

        event.preventDefault();

        const step = event.key === "ArrowDown" ? 1 : -1;
        const currentIndex = results.findIndex(
          (note) => note.id === selectedNoteId,
        );
        const baseIndex =
          currentIndex === -1 ? (step === 1 ? -1 : 0) : currentIndex;
        const nextIndex =
          (baseIndex + step + results.length) % results.length;

        setSelectedNoteId(results[nextIndex].id);
        return;
      }

      if (event.key === "Enter") {
        const target = event.target;

        // Enter on the close / clear buttons should activate that button.
        if (target instanceof HTMLElement && target.closest("button")) {
          return;
        }

        if (!selectedNoteId) {
          return;
        }

        event.preventDefault();
        void openSelectedNote(selectedNoteId);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
    // openSelectedNote / hideWindow only touch refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, selectedNoteId]);

  const trimmedQuery = query.trim();
  const formattedShortcut = formatShortcut(settings.shortcut);
  const showLoading = status === "loading" && results.length === 0;
  const showError = status === "error";
  const showEmpty = status === "ready" && results.length === 0;

  function handleQueryChange(value: string) {
    setQuery(value);
    setOpenError(null);
  }

  function clearQuery() {
    setQuery("");
    setDebouncedQuery("");
    setOpenError(null);
    focusInput();
  }

  function retrySearch() {
    setStatus("loading");
    setRefreshToken((token) => token + 1);
  }

  return (
    <main className="quick-search-shell" data-testid="quick-search-window">
      <header className="quick-search-toolbar" data-tauri-drag-region>
        <div className="quick-search-brand" data-tauri-drag-region>
          <BrandMark size={22} />
          <div className="quick-search-brand-text" data-tauri-drag-region>
            <strong data-tauri-drag-region>Quick Search</strong>
            <span data-tauri-drag-region>Quick Note</span>
          </div>
        </div>
        <button
          type="button"
          className="icon-button window-close-button"
          aria-label="Hide quick search"
          title="Hide quick search (Esc)"
          onClick={() => {
            void hideWindow();
          }}
          data-testid="quick-search-close"
        >
          <CloseIcon size={16} />
        </button>
      </header>

      <div className="quick-search-input-wrap">
        <SearchIcon size={18} className="quick-search-input-icon" />
        <input
          ref={inputRef}
          className="quick-search-input"
          type="search"
          aria-label="Quick search"
          placeholder="Search notes or #tag"
          value={query}
          onChange={(event) => handleQueryChange(event.currentTarget.value)}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          role="searchbox"
          aria-controls="quick-search-results"
          aria-autocomplete="list"
          aria-activedescendant={
            selectedNoteId ? `quick-search-option-${selectedNoteId}` : undefined
          }
          data-testid="quick-search-input"
        />
        {query ? (
          <button
            type="button"
            className="quick-search-clear"
            aria-label="Clear search"
            title="Clear search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={clearQuery}
            data-testid="quick-search-clear"
          >
            <CloseIcon size={14} />
          </button>
        ) : null}
      </div>

      {openError ? (
        <div
          className="alert alert-error quick-search-error"
          role="alert"
          data-testid="quick-search-error"
        >
          <AlertIcon size={16} />
          <div className="alert-body">
            <p className="alert-text">
              Couldn&apos;t open the preview. {openError}
            </p>
          </div>
        </div>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {status === "ready"
          ? `${results.length} ${results.length === 1 ? "note" : "notes"} found`
          : ""}
      </p>

      {showError ? (
        <div
          className="quick-search-state"
          role="alert"
          data-testid="quick-search-error-state"
        >
          <div className="quick-search-state-icon" aria-hidden="true">
            <AlertIcon size={26} />
          </div>
          <h2>Search is unavailable.</h2>
          <p>Quick Note couldn&apos;t read your notes just now.</p>
          <button
            type="button"
            className="secondary-button small"
            onClick={retrySearch}
            data-testid="quick-search-retry"
          >
            Try again
          </button>
        </div>
      ) : showLoading ? (
        <div
          className="quick-search-state"
          data-testid="quick-search-loading"
          role="status"
        >
          <span className="spinner" aria-hidden="true" />
          <p>Searching notes…</p>
        </div>
      ) : showEmpty ? (
        <div
          className="quick-search-state"
          data-testid={
            trimmedQuery ? "quick-search-no-results" : "quick-search-empty"
          }
        >
          <div className="quick-search-state-icon" aria-hidden="true">
            <SearchIcon size={26} />
          </div>
          {trimmedQuery ? (
            <>
              <h2>No results found</h2>
              <p>
                No notes match &ldquo;{trimmedQuery}&rdquo;. Try a different
                word or a #tag.
              </p>
            </>
          ) : (
            <>
              <h2>No notes yet</h2>
              <p>
                Create your first note in the main window and it will show up
                here.
              </p>
            </>
          )}
        </div>
      ) : (
        <div
          id="quick-search-results"
          className="quick-search-results"
          role="listbox"
          aria-label="Search results"
          aria-busy={status === "loading"}
          data-testid="quick-search-results"
        >
          {results.map((note) => {
            const isSelected = note.id === selectedNoteId;
            const title = deriveTitle(note.content);

            return (
              <button
                type="button"
                role="option"
                id={`quick-search-option-${note.id}`}
                key={note.id}
                className={[
                  "quick-search-result",
                  isSelected ? "selected" : "",
                  note.tags.length > 0 ? "has-tags" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-selected={isSelected}
                tabIndex={-1}
                data-testid="quick-search-result"
                data-note-id={note.id}
                data-selected={isSelected ? "true" : "false"}
                onMouseEnter={() => setSelectedNoteId(note.id)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  void openSelectedNote(note.id);
                }}
                title={`Open preview: ${title}`}
              >
                <span className="qs-result-head">
                  <span className="qs-result-title">{title}</span>
                  <time
                    className="qs-result-time"
                    dateTime={note.updatedAt}
                  >
                    {formatUpdatedAt(note.updatedAt)}
                  </time>
                </span>
                {note.tags.length > 0 ? (
                  <span className="qs-result-tags">
                    {note.tags.map((tag) => (
                      <span key={tag} className="tag-chip">
                        #{tag}
                      </span>
                    ))}
                  </span>
                ) : null}
                <span className="qs-result-excerpt">
                  {buildNoteExcerpt(note.content, trimmedQuery)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <footer className="quick-search-footer">
        <div
          className="quick-search-shortcut-hint"
          data-testid="quick-search-shortcut-hint"
        >
          {formattedShortcut ? (
            <>
              <kbd>{formattedShortcut}</kbd>
              <span>opens Quick Search</span>
            </>
          ) : (
            <span>No global shortcut — set one in Settings.</span>
          )}
        </div>
        <div
          className="quick-search-keys"
          role="group"
          aria-label="Keyboard shortcuts"
        >
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>Enter</kbd> Open
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </div>
      </footer>
    </main>
  );
}
