import { useCallback, useEffect, useRef, useState } from "react";
import { toErrorMessage, useAppSettings } from "../components/AppSettingsProvider";
import { BrandMark } from "../components/BrandMark";
import {
  AlertIcon,
  CloseIcon,
  PlusIcon,
  SearchIcon,
} from "../components/icons";
import { searchNotes } from "../data/notes";
import {
  hideQuickSearch,
  openNotePreview,
  openQuickNote,
} from "../desktop/commands";
import { useAppEvent } from "../desktop/events";
import { deriveTitle } from "../markdown/deriveTitle";
import { parseQuery } from "../search/parseQuery";
import { formatShortcut } from "../settings/shortcut";
import type { Note } from "../types/note";
import { formatUpdatedAt } from "../utils/formatDate";
import { buildNoteExcerpt } from "../components/noteExcerpt";

const DEBOUNCE_MS = 100;
const NEW_NOTE_KEY = "__new-note__";
const NEW_NOTE_OPTION_ID = "quick-search-new-note";

type SearchStatus = "loading" | "ready" | "error";
type OpenError = { title: string; message: string };

function optionElementId(selection: string | null): string | undefined {
  if (!selection) {
    return undefined;
  }

  return selection === NEW_NOTE_KEY
    ? NEW_NOTE_OPTION_ID
    : `quick-search-option-${selection}`;
}

export function QuickSearchWindow() {
  const { settings } = useAppSettings();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [results, setResults] = useState<Note[]>([]);
  // Enter on a freshly opened (empty) search should be able to create a note
  // immediately, even if the first recent-notes fetch is still in flight.
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    NEW_NOTE_KEY,
  );
  const [status, setStatus] = useState<SearchStatus>("loading");
  const [refreshToken, setRefreshToken] = useState(0);
  const [openError, setOpenError] = useState<OpenError | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const openingRef = useRef(false);
  const requestRef = useRef(0);

  const trimmedQuery = query.trim();
  const trimmedQueryRef = useRef(trimmedQuery);
  trimmedQueryRef.current = trimmedQuery;
  const newNoteSelected =
    trimmedQuery === "" && selectedItemId === NEW_NOTE_KEY;
  // Keep the create row hidden while the first fetch is still spinning or the
  // database is unavailable; clearing an existing query shows it immediately.
  const newNoteRowVisible =
    trimmedQuery === "" &&
    status !== "error" &&
    !(status === "loading" && results.length === 0);
  const activeOptionId =
    selectedItemId === NEW_NOTE_KEY && !newNoteRowVisible
      ? undefined
      : optionElementId(selectedItemId);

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
        setSelectedItemId((currentId) => {
          if (trimmedQueryRef.current === "") {
            if (currentId === NEW_NOTE_KEY) {
              return currentId;
            }

            if (
              currentId &&
              foundNotes.some((note) => note.id === currentId)
            ) {
              return currentId;
            }

            return NEW_NOTE_KEY;
          }

          // The input already has a query while this response belongs to the
          // previous empty query. Do not restore the New note selection under
          // a non-empty query; the newer search request will choose a result.
          if (debouncedQuery.trim() === "") {
            return currentId === NEW_NOTE_KEY ? null : currentId;
          }

          if (
            currentId &&
            currentId !== NEW_NOTE_KEY &&
            foundNotes.some((note) => note.id === currentId)
          ) {
            return currentId;
          }

          return foundNotes[0]?.id ?? null;
        });
      })
      .catch((error: unknown) => {
        if (cancelled || requestId !== requestRef.current) {
          return;
        }

        console.error("Quick search failed", error);
        setStatus("error");
        setResults([]);
        setSelectedItemId(null);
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
    const targetId = optionElementId(selectedItemId);

    if (!targetId) {
      return;
    }

    document
      .getElementById(targetId)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedItemId, results]);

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
      setOpenError({
        title: "Couldn't open the preview.",
        message: toErrorMessage(error),
      });
    } finally {
      openingRef.current = false;
    }
  }

  async function openNewNote() {
    if (openingRef.current) {
      return;
    }

    openingRef.current = true;
    setOpenError(null);

    try {
      await openQuickNote();
    } catch (error) {
      console.error("Failed to open a new note", error);
      setOpenError({
        title: "Couldn't open a new note.",
        message: toErrorMessage(error),
      });
    } finally {
      openingRef.current = false;
    }
  }

  async function hideWindow() {
    try {
      await hideQuickSearch();
    } catch (error) {
      console.error("Failed to hide quick search", error);
      setOpenError({
        title: "Couldn't close Quick Search.",
        message: toErrorMessage(error),
      });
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
        const optionIds = newNoteRowVisible
          ? [NEW_NOTE_KEY, ...results.map((note) => note.id)]
          : results.map((note) => note.id);

        if (optionIds.length === 0) {
          return;
        }

        event.preventDefault();

        const step = event.key === "ArrowDown" ? 1 : -1;
        const currentIndex = optionIds.indexOf(selectedItemId ?? "");
        const baseIndex =
          currentIndex === -1 ? (step === 1 ? -1 : 0) : currentIndex;
        const nextIndex =
          (baseIndex + step + optionIds.length) % optionIds.length;

        setSelectedItemId(optionIds[nextIndex]);
        return;
      }

      if (event.key === "Enter") {
        const target = event.target;

        // Enter on the close / clear buttons should activate that button.
        if (target instanceof HTMLElement && target.closest("button")) {
          return;
        }

        if (!selectedItemId) {
          return;
        }

        if (selectedItemId === NEW_NOTE_KEY) {
          if (!newNoteSelected) {
            return;
          }

          event.preventDefault();
          void openNewNote();
        } else {
          event.preventDefault();
          void openSelectedNote(selectedItemId);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
    // openSelectedNote / openNewNote / hideWindow only touch refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, selectedItemId, newNoteRowVisible, newNoteSelected]);

  const formattedShortcut = formatShortcut(settings.shortcut);
  const showLoading = status === "loading" && results.length === 0;
  const showError = status === "error";
  const showEmpty =
    status === "ready" && results.length === 0 && trimmedQuery !== "";

  function handleQueryChange(value: string) {
    setQuery(value);
    setOpenError(null);

    if (value.trim() === "") {
      setDebouncedQuery("");
      setSelectedItemId(NEW_NOTE_KEY);
    } else {
      setSelectedItemId((currentId) =>
        currentId === NEW_NOTE_KEY ? null : currentId,
      );
    }
  }

  function clearQuery() {
    setQuery("");
    setDebouncedQuery("");
    setSelectedItemId(NEW_NOTE_KEY);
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
          aria-activedescendant={activeOptionId}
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
              {openError.title} {openError.message}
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
          data-testid="quick-search-no-results"
        >
          <div className="quick-search-state-icon" aria-hidden="true">
            <SearchIcon size={26} />
          </div>
          <h2>No results found</h2>
          <p>
            No notes match &ldquo;{trimmedQuery}&rdquo;. Try a different word or
            a #tag.
          </p>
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
          {newNoteRowVisible ? (
            <button
              type="button"
              role="option"
              id={NEW_NOTE_OPTION_ID}
              className={[
                "quick-search-result",
                "quick-search-new-note",
                selectedItemId === NEW_NOTE_KEY ? "selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-selected={selectedItemId === NEW_NOTE_KEY}
              tabIndex={-1}
              data-testid="quick-search-new-note"
              data-selected={
                selectedItemId === NEW_NOTE_KEY ? "true" : "false"
              }
              onMouseEnter={() => setSelectedItemId(NEW_NOTE_KEY)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setSelectedItemId(NEW_NOTE_KEY);
                void openNewNote();
              }}
              title="Create a new note"
            >
              <span className="qs-new-note-icon" aria-hidden="true">
                <PlusIcon size={17} />
              </span>
              <span className="qs-new-note-body">
                <span className="qs-new-note-title">New note</span>
                <span className="qs-new-note-hint">
                  Blank Markdown note in a small window
                </span>
              </span>
              <kbd className="qs-new-note-key">Enter</kbd>
            </button>
          ) : null}

          {results.map((note) => {
            const isSelected = note.id === selectedItemId;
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
                onMouseEnter={() => setSelectedItemId(note.id)}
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
          <span data-testid="quick-search-enter-hint">
            <kbd>Enter</kbd> {newNoteSelected ? "New note" : "Open"}
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </div>
      </footer>
    </main>
  );
}
