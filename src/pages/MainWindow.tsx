import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { toErrorMessage, useAppSettings } from "../components/AppSettingsProvider";
import { BrandMark } from "../components/BrandMark";
import { EmptyState } from "../components/EmptyState";
import {
  AlertIcon,
  BoltIcon,
  CloseIcon,
  InfoIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
} from "../components/icons";
import { NoteEditor, type EditorSaveState } from "../components/NoteEditor";
import { NoteList } from "../components/NoteList";
import { SettingsPanel } from "../components/SettingsPanel";
import {
  deleteNote as deleteStoredNote,
  getNoteById,
  insertNote,
  searchNotes,
  updateNote as updateStoredNote,
} from "../data/notes";
import { showQuickSearch } from "../desktop/commands";
import { notifyNotesChanged, useAppEvent } from "../desktop/events";
import {
  clearInitialNoteId,
  getInitialNoteId,
} from "../platform/runtime";
import { parseQuery } from "../search/parseQuery";
import { formatShortcut } from "../settings/shortcut";
import { getAppInfo, type AppInfo } from "../tauri/appInfo";
import type { Note } from "../types/note";

type NoteFields = Pick<Note, "title" | "content" | "tags">;
type Notice = { tone: "error" | "info"; text: string };
type DatabaseStatus = "loading" | "ready" | "error";

function buildNewNote(): Note {
  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    title: "",
    content: "",
    tags: [],
    createdAt: now,
    updatedAt: now,
  };
}

function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort(
    (left, right) =>
      right.updatedAt.localeCompare(left.updatedAt) ||
      right.createdAt.localeCompare(left.createdAt) ||
      left.id.localeCompare(right.id),
  );
}

function pickFields(note: Note): NoteFields {
  return { title: note.title, content: note.content, tags: [...note.tags] };
}

function sameStringList(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function sameFields(left: NoteFields, right: NoteFields): boolean {
  return (
    left.title === right.title &&
    left.content === right.content &&
    sameStringList(left.tags, right.tags)
  );
}

function reportEventError(error: unknown) {
  console.error("Failed to notify other windows", error);
}

export function MainWindow() {
  const { settings, shortcutStatus, isDesktop } = useAppSettings();

  const [initialNoteId] = useState<string | null>(() => getInitialNoteId());
  const [notes, setNotes] = useState<Note[]>([]);
  const [searchValue, setSearchValue] = useState("");
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [databaseStatus, setDatabaseStatus] =
    useState<DatabaseStatus>("loading");
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [savePhase, setSavePhase] = useState<EditorSaveState>("idle");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const wasSettingsOpenRef = useRef(false);
  const notesRef = useRef<Note[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchValueRef = useRef("");
  const selectedIdRef = useRef<string | null>(null);
  const pendingSelectRef = useRef<string | null>(initialNoteId);
  const initialNoteIdRef = useRef<string | null>(initialNoteId);

  // Local edit tracking keeps in-progress typing from being overwritten by a
  // list refresh that started before the edit was persisted.
  const editVersionRef = useRef(new Map<string, number>());
  const persistedVersionRef = useRef(new Map<string, number>());
  const baselineRef = useRef(new Map<string, NoteFields>());

  // Writes are serialised so a blur-save and a delete (or a new-note followed
  // by typing) can never reach storage out of order.
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const queryEpochRef = useRef(0);
  const queryRequestRef = useRef(0);

  function invalidateQueries() {
    queryEpochRef.current += 1;
  }

  function applyNotes(update: Note[] | ((previous: Note[]) => Note[])) {
    const next =
      typeof update === "function" ? update(notesRef.current) : update;

    notesRef.current = next;
    setNotes(next);
  }

  function selectNote(noteId: string | null) {
    selectedIdRef.current = noteId;
    setSelectedNoteId(noteId);
  }

  function bumpRefresh() {
    setRefreshToken((token) => token + 1);
  }

  function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
    const queued = writeQueueRef.current.then(task);

    writeQueueRef.current = queued.then(
      () => undefined,
      () => undefined,
    );

    return queued;
  }

  function mergeServerNotes(serverNotes: Note[], isRecent: boolean): Note[] {
    const localNotes = notesRef.current;
    const localById = new Map(localNotes.map((note) => [note.id, note]));
    const merged: Note[] = [];

    for (const serverNote of serverNotes) {
      const localNote = localById.get(serverNote.id);

      if (!localNote) {
        merged.push(serverNote);
        continue;
      }

      const localVersion = editVersionRef.current.get(serverNote.id) ?? 0;
      const persistedVersion =
        persistedVersionRef.current.get(serverNote.id) ?? 0;

      merged.push(localVersion > persistedVersion ? localNote : serverNote);
    }

    if (isRecent) {
      const serverIds = new Set(serverNotes.map((note) => note.id));

      for (const localNote of localNotes) {
        if (serverIds.has(localNote.id)) {
          continue;
        }

        const localVersion = editVersionRef.current.get(localNote.id) ?? 0;
        const persistedVersion =
          persistedVersionRef.current.get(localNote.id) ?? 0;

        // Keep a note whose insert is still queued so it does not blink out
        // of the list while the write completes.
        if (localVersion > persistedVersion) {
          merged.push(localNote);
        }
      }
    }

    // The server result is the persisted baseline used to skip no-op saves.
    for (const serverNote of serverNotes) {
      baselineRef.current.set(serverNote.id, pickFields(serverNote));
    }

    return sortNotes(merged);
  }

  // Load the list whenever the query or the refresh token changes.
  useEffect(() => {
    const epoch = queryEpochRef.current;
    const requestId = ++queryRequestRef.current;
    const parsedQuery = parseQuery(searchValue);
    const isRecent = parsedQuery.type === "recent";
    let cancelled = false;

    searchNotes(parsedQuery)
      .then((serverNotes) => {
        if (
          cancelled ||
          requestId !== queryRequestRef.current ||
          epoch !== queryEpochRef.current
        ) {
          return;
        }

        const mergedNotes = mergeServerNotes(serverNotes, isRecent);
        applyNotes(mergedNotes);
        setDatabaseStatus("ready");

        const pendingId = pendingSelectRef.current;
        let nextSelectedId = selectedIdRef.current;

        if (pendingId !== null) {
          const pendingFound = mergedNotes.some(
            (note) => note.id === pendingId,
          );

          if (pendingFound) {
            nextSelectedId = pendingId;
            pendingSelectRef.current = null;

            if (initialNoteIdRef.current === pendingId) {
              initialNoteIdRef.current = null;
              clearInitialNoteId();
            }
          } else if (isRecent) {
            pendingSelectRef.current = null;

            if (initialNoteIdRef.current === pendingId) {
              initialNoteIdRef.current = null;
              clearInitialNoteId();
              setNotice({
                tone: "info",
                text: "That note is no longer available. Showing your most recent notes instead.",
              });
            } else {
              setNotice({
                tone: "error",
                text: "That note is no longer available. It may have been deleted.",
              });
            }
          }
        }

        if (
          !nextSelectedId ||
          !mergedNotes.some((note) => note.id === nextSelectedId)
        ) {
          nextSelectedId = mergedNotes[0]?.id ?? null;
        }

        if (nextSelectedId !== selectedIdRef.current) {
          selectNote(nextSelectedId);
        }
      })
      .catch((error: unknown) => {
        if (
          cancelled ||
          requestId !== queryRequestRef.current ||
          epoch !== queryEpochRef.current
        ) {
          return;
        }

        console.error("Failed to load notes", error);
        setDatabaseStatus("error");
      });

    return () => {
      cancelled = true;
    };
    // mergeServerNotes/applyNotes only read refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue, refreshToken]);

  useEffect(() => {
    let cancelled = false;

    getAppInfo()
      .then((info) => {
        if (!cancelled) {
          setAppInfo(info);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to load app info", error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-dismiss informational notices; errors stay until dismissed.
  useEffect(() => {
    if (!notice || notice.tone !== "info") {
      return;
    }

    const timer = window.setTimeout(() => {
      setNotice((current) => (current === notice ? null : current));
    }, 6000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);

  // Switching notes starts a fresh editor status line.
  useEffect(() => {
    setSavePhase("idle");
  }, [selectedNoteId]);

  // Return focus to the Settings button after the dialog closes, independent
  // of whether this browser focuses buttons on mouse click.
  useEffect(() => {
    if (wasSettingsOpenRef.current && !settingsOpen) {
      settingsButtonRef.current?.focus();
    }

    wasSettingsOpenRef.current = settingsOpen;
  }, [settingsOpen]);

  const selectedNote = useMemo(
    () => notes.find((note) => note.id === selectedNoteId) ?? null,
    [notes, selectedNoteId],
  );

  async function handleOpenQuickSearch() {
    setNotice(null);

    try {
      await showQuickSearch();
    } catch (error) {
      console.error("Failed to open quick search", error);
      setNotice({
        tone: "error",
        text: `Couldn't open Quick Search. ${toErrorMessage(error)}`,
      });
    }
  }

  function handleSearchChange(value: string) {
    searchValueRef.current = value;
    setSearchValue(value);
  }

  function handleClearSearch() {
    handleSearchChange("");
    searchInputRef.current?.focus();
  }

  function handleRetryLoad() {
    setDatabaseStatus("loading");
    invalidateQueries();
    bumpRefresh();
  }

  // A tray/shortcut event can switch notes while a field still has DOM focus
  // (no click happened, so no blur fired). Blur first so the editor saves the
  // note that is being left before the selection changes underneath it.
  function commitActiveEditorField() {
    const activeElement = document.activeElement;

    if (
      activeElement instanceof HTMLElement &&
      activeElement.closest(".note-editor")
    ) {
      activeElement.blur();
    }
  }

  function handleCreateNote() {
    const note = buildNewNote();
    const previousSearch = searchValueRef.current;

    commitActiveEditorField();
    editVersionRef.current.set(note.id, 1);
    applyNotes((currentNotes) => [note, ...currentNotes]);
    selectNote(note.id);
    setNotice(null);

    if (previousSearch !== "") {
      handleSearchChange("");
    }

    invalidateQueries();

    const write = enqueueWrite(async () => {
      await insertNote(note);
    });

    write
      .then(() => {
        persistedVersionRef.current.set(note.id, 1);
        baselineRef.current.set(note.id, pickFields(note));
        void notifyNotesChanged({ noteId: note.id, reason: "created" }).catch(
          reportEventError,
        );
        invalidateQueries();
        bumpRefresh();
      })
      .catch((error: unknown) => {
        console.error("Failed to create note", error);
        editVersionRef.current.delete(note.id);
        persistedVersionRef.current.delete(note.id);
        baselineRef.current.delete(note.id);
        applyNotes((currentNotes) =>
          currentNotes.filter((candidate) => candidate.id !== note.id),
        );

        if (selectedIdRef.current === note.id) {
          selectNote(notesRef.current[0]?.id ?? null);
        }

        setDatabaseStatus("error");
        setNotice({
          tone: "error",
          text: "Couldn't create a new note. Your other notes are unchanged.",
        });

        if (previousSearch !== "") {
          handleSearchChange(previousSearch);
        }

        invalidateQueries();
        bumpRefresh();
      });
  }

  function handleSelectNote(noteId: string) {
    if (selectedIdRef.current === noteId) {
      return;
    }

    selectNote(noteId);
    setNotice(null);
  }

  function handleUpdateNote(updates: NoteFields) {
    const noteId = selectedIdRef.current;

    if (!noteId) {
      return;
    }

    editVersionRef.current.set(
      noteId,
      (editVersionRef.current.get(noteId) ?? 0) + 1,
    );

    applyNotes((currentNotes) =>
      currentNotes.map((note) =>
        note.id === noteId ? { ...note, ...updates } : note,
      ),
    );

    setSavePhase((phase) => (phase === "error" ? "idle" : phase));
  }

  function saveNoteSnapshot(
    current: Note,
    updates: Partial<NoteFields>,
    reason: "updated" | "tags",
  ) {
    const noteId = current.id;
    const version = editVersionRef.current.get(noteId) ?? 0;
    const snapshot: Note = {
      ...current,
      ...updates,
      // Keep the same tags array reference for title/content saves so the tag
      // editor does not treat a routine save as new incoming data.
      tags: updates.tags ? [...updates.tags] : current.tags,
      updatedAt: new Date().toISOString(),
    };

    // Reflect the new timestamp and any patch immediately; the refresh after
    // the write re-sorts the list by updatedAt.
    applyNotes((currentNotes) =>
      currentNotes.map((note) => (note.id === noteId ? snapshot : note)),
    );

    invalidateQueries();
    setSavePhase("saving");

    const write = enqueueWrite(async () => {
      await updateStoredNote(snapshot);
      persistedVersionRef.current.set(
        noteId,
        Math.max(persistedVersionRef.current.get(noteId) ?? 0, version),
      );
      baselineRef.current.set(noteId, pickFields(snapshot));
    });

    write
      .then(() => {
        setSavePhase("saved");
        void notifyNotesChanged({ noteId, reason }).catch(reportEventError);
        invalidateQueries();
        bumpRefresh();
      })
      .catch((error: unknown) => {
        console.error("Failed to save note", error);
        setSavePhase("error");
        setDatabaseStatus("error");
      });
  }

  function handleSaveNote() {
    const noteId = selectedIdRef.current;

    if (!noteId) {
      return;
    }

    const current = notesRef.current.find((note) => note.id === noteId);

    if (!current) {
      return;
    }

    const baseline = baselineRef.current.get(noteId);

    if (baseline && sameFields(baseline, pickFields(current))) {
      return;
    }

    saveNoteSnapshot(current, {}, "updated");
  }

  function handleSaveTags(tags: string[]) {
    const noteId = selectedIdRef.current;

    if (!noteId) {
      return;
    }

    const current = notesRef.current.find((note) => note.id === noteId);

    if (!current) {
      return;
    }

    const baseline = baselineRef.current.get(noteId);

    if (baseline && sameStringList(baseline.tags, tags)) {
      if (!sameStringList(current.tags, tags)) {
        applyNotes((currentNotes) =>
          currentNotes.map((note) =>
            note.id === noteId ? { ...note, tags: [...tags] } : note,
          ),
        );
      }

      return;
    }

    editVersionRef.current.set(
      noteId,
      (editVersionRef.current.get(noteId) ?? 0) + 1,
    );

    saveNoteSnapshot(current, { tags: [...tags] }, "tags");
  }

  function handleDeleteNote() {
    const noteId = selectedIdRef.current;

    if (!noteId) {
      return;
    }

    const remainingNotes = notesRef.current.filter(
      (note) => note.id !== noteId,
    );

    applyNotes(remainingNotes);
    selectNote(remainingNotes[0]?.id ?? null);
    editVersionRef.current.delete(noteId);
    persistedVersionRef.current.delete(noteId);
    baselineRef.current.delete(noteId);
    setNotice(null);
    invalidateQueries();

    const write = enqueueWrite(async () => {
      await deleteStoredNote(noteId);
    });

    write
      .then(() => {
        void notifyNotesChanged({ noteId, reason: "deleted" }).catch(
          reportEventError,
        );
        invalidateQueries();
        bumpRefresh();
      })
      .catch((error: unknown) => {
        console.error("Failed to delete note", error);
        setDatabaseStatus("error");
        setNotice({
          tone: "error",
          text: "Couldn't delete that note. It is still in your list.",
        });
        invalidateQueries();
        bumpRefresh();
      });
  }

  async function handleEditNoteRequest(noteId: string) {
    const knownLocally = notesRef.current.some((note) => note.id === noteId);

    if (!knownLocally) {
      try {
        const fetchedNote = await getNoteById(noteId);

        if (!fetchedNote) {
          setNotice({
            tone: "error",
            text: "That note is no longer available. It may have been deleted.",
          });
          return;
        }
      } catch (error) {
        console.error("Failed to look up note", error);
        setNotice({
          tone: "error",
          text: "Couldn't open that note. Try selecting it from the list.",
        });
        return;
      }
    }

    // Clear any active search first and remember the target so the next
    // (recent) list load selects it — even if the list has not loaded yet.
    commitActiveEditorField();
    pendingSelectRef.current = noteId;
    if (initialNoteIdRef.current !== null) {
      initialNoteIdRef.current = null;
      clearInitialNoteId();
    }

    selectNote(noteId);
    setNotice(null);

    if (searchValueRef.current !== "") {
      handleSearchChange("");
    }

    invalidateQueries();
    bumpRefresh();
  }

  function openSettings() {
    setSettingsOpen(true);
  }

  function closeSettings() {
    setSettingsOpen(false);
  }

  useAppEvent("edit-note", ({ noteId }) => {
    void handleEditNoteRequest(noteId);
  });

  useAppEvent("new-note", () => {
    handleCreateNote();
  });

  const parsedSearch = parseQuery(searchValue);
  const activeFilter = parsedSearch.type !== "recent";
  const formattedShortcut = formatShortcut(settings.shortcut);
  const shortcutError = shortcutStatus?.error?.trim() ?? "";
  const shortcutConfigured = shortcutStatus?.configured ?? settings.shortcut;
  const shortcutWarningVisible = shortcutError.length > 0;
  const storageLabel = isDesktop ? "SQLite" : "Local storage";
  const databaseLabel =
    databaseStatus === "ready"
      ? "ready"
      : databaseStatus === "loading"
        ? "loading"
        : "error";
  const listEmptyMessage =
    databaseStatus === "error" && notes.length === 0
      ? "Notes couldn't be loaded."
      : activeFilter
        ? `No notes match “${searchValue.trim()}”.`
        : "No notes yet.";
  const listLoading = databaseStatus === "loading" && notes.length === 0;
  const editorTip =
    isDesktop && settings.shortcut
      ? `Tip: press ${formattedShortcut} anywhere to open Quick Search.`
      : null;

  function handleSearchInputChange(event: ChangeEvent<HTMLInputElement>) {
    handleSearchChange(event.currentTarget.value);
  }

  return (
    <>
      <div
        className="app-shell"
        data-testid="app-shell"
        inert={settingsOpen ? true : undefined}
        aria-hidden={settingsOpen ? true : undefined}
      >
        <header className="app-header">
          <div className="header-top">
            <div className="brand">
              <BrandMark size={42} className="brand-mark" />
              <div className="brand-text">
                <div className="brand-title-row">
                  <h1>{appInfo?.name ?? "Quick Note"}</h1>
                  {appInfo ? (
                    <span className="app-version">v{appInfo.version}</span>
                  ) : null}
                </div>
                <p className="brand-tagline">Small notes, quick to find.</p>
              </div>
            </div>

            <div className="header-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  void handleOpenQuickSearch();
                }}
                title={
                  settings.shortcut
                    ? `Open Quick Search (${formattedShortcut})`
                    : "Open Quick Search"
                }
                data-testid="open-quick-search"
              >
                <BoltIcon size={16} />
                Quick search
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={handleCreateNote}
                data-testid="new-note"
              >
                <PlusIcon size={16} />
                New note
              </button>
              <button
                ref={settingsButtonRef}
                type="button"
                className="secondary-button"
                onClick={openSettings}
                aria-haspopup="dialog"
                title="Open settings"
                data-testid="open-settings"
              >
                <SlidersIcon size={16} />
                Settings
              </button>
            </div>
          </div>

          <div className="search-row">
            <div className="search-field">
              <SearchIcon size={17} className="search-field-icon" />
              <input
                ref={searchInputRef}
                className="search-input"
                type="search"
                aria-label="Search notes"
                placeholder="Search notes or #tag"
                value={searchValue}
                onChange={handleSearchInputChange}
                autoComplete="off"
                spellCheck={false}
                data-testid="note-search"
              />
            </div>
            <span
              className={`database-pill ${databaseStatus}`}
              data-testid="database-status"
              data-status={databaseStatus}
              role="status"
              aria-live="polite"
              title={
                isDesktop
                  ? "Notes are stored in a local SQLite database."
                  : "Browser preview stores notes in localStorage."
              }
            >
              <span className="status-dot" aria-hidden="true" />
              {storageLabel}: {databaseLabel}
            </span>
          </div>
        </header>

        {shortcutWarningVisible ? (
          <div
            className="alert alert-warning shortcut-warning"
            role="alert"
            data-testid="shortcut-warning"
          >
            <AlertIcon size={18} />
            <div className="alert-body">
              <p className="alert-title">Global shortcut unavailable</p>
              <p className="alert-text">
                {shortcutConfigured
                  ? `${formatShortcut(shortcutConfigured)} couldn't be registered. `
                  : ""}
                {shortcutError} Open Quick Search from this window
                {isDesktop ? " or the tray" : ""} instead.
              </p>
            </div>
            <button
              type="button"
              className="secondary-button small"
              onClick={openSettings}
              data-testid="shortcut-warning-settings"
            >
              Open Settings
            </button>
          </div>
        ) : null}

        {databaseStatus === "error" ? (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="database-error"
          >
            <AlertIcon size={18} />
            <div className="alert-body">
              <p className="alert-title">Local storage ran into a problem.</p>
              <p className="alert-text">
                Your latest change may not be saved. Check that{" "}
                {isDesktop ? "the database" : "browser storage"} is available,
                then try again.
              </p>
            </div>
            <button
              type="button"
              className="secondary-button small"
              onClick={handleRetryLoad}
              data-testid="database-retry"
            >
              Retry
            </button>
          </div>
        ) : null}

        {notice ? (
          <div
            className={`alert ${
              notice.tone === "error" ? "alert-error" : "alert-info"
            } app-notice`}
            role={notice.tone === "error" ? "alert" : "status"}
            data-testid="app-notice"
            data-tone={notice.tone}
          >
            {notice.tone === "error" ? (
              <AlertIcon size={17} />
            ) : (
              <InfoIcon size={17} />
            )}
            <div className="alert-body">
              <p className="alert-text">{notice.text}</p>
            </div>
            <button
              type="button"
              className="icon-button small"
              aria-label="Dismiss message"
              onClick={() => setNotice(null)}
              data-testid="dismiss-notice"
            >
              <CloseIcon size={15} />
            </button>
          </div>
        ) : null}

        <section className="workspace" aria-label="Notes workspace">
          <NoteList
            notes={notes}
            selectedNoteId={selectedNoteId}
            onSelectNote={handleSelectNote}
            loading={listLoading}
            emptyMessage={listEmptyMessage}
          />

          {selectedNote ? (
            <NoteEditor
              note={selectedNote}
              saveState={savePhase}
              onUpdateNote={handleUpdateNote}
              onSaveNote={handleSaveNote}
              onDeleteNote={handleDeleteNote}
              onSaveTags={handleSaveTags}
            />
          ) : databaseStatus === "error" && notes.length === 0 ? (
            <EmptyState mode="error" onRetry={handleRetryLoad} />
          ) : listLoading ? (
            <EmptyState mode="loading" />
          ) : activeFilter ? (
            <EmptyState
              mode="no-results"
              query={searchValue}
              onClearSearch={handleClearSearch}
            />
          ) : notes.length === 0 ? (
            <EmptyState
              mode="no-notes"
              onCreateNote={handleCreateNote}
              tip={editorTip}
            />
          ) : (
            <EmptyState mode="no-selection" onCreateNote={handleCreateNote} />
          )}
        </section>
      </div>

      {settingsOpen ? <SettingsPanel onClose={closeSettings} /> : null}
    </>
  );
}
