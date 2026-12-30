import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { toErrorMessage, useAppSettings } from "../components/AppSettingsProvider";
import { AppSidebar } from "../components/AppSidebar";
import { EmptyState } from "../components/EmptyState";
import {
  AlertIcon,
  CloseIcon,
  InfoIcon,
  SearchIcon,
} from "../components/icons";
import { SidebarIcon } from "../components/LayoutIcons";
import {
  MarkdownWorkspace,
  type EditorSaveState,
  type EditorViewMode,
} from "../components/MarkdownWorkspace";
import { NoteList } from "../components/NoteList";
import { SettingsPanel } from "../components/SettingsPanel";
import { buildNewNote } from "../data/newNote";
import {
  deleteNote as deleteStoredNote,
  getNoteById,
  insertNote,
  listNotes,
  listTagUsages,
  searchNotes,
  updateNote as updateStoredNote,
} from "../data/notes";
import { showQuickSearch } from "../desktop/commands";
import { notifyNotesChanged, useAppEvent } from "../desktop/events";
import { deriveTitle } from "../markdown/deriveTitle";
import {
  clearInitialNoteId,
  getInitialNoteId,
} from "../platform/runtime";
import { parseQuery } from "../search/parseQuery";
import { formatShortcut } from "../settings/shortcut";
import { normalizeTagList } from "../tags/normalizeTags";
import {
  listTagNamesByFrequency,
  type TagUsage,
} from "../tags/tagTree";
import { getAppInfo, type AppInfo } from "../tauri/appInfo";
import type { Note } from "../types/note";

/** Quiet period before an edit is written; blur and note switches flush sooner. */
const AUTOSAVE_DEBOUNCE_MS = 600;

type NoteFields = Pick<Note, "title" | "content" | "tags">;
type Notice = { tone: "error" | "info"; text: string };
type DatabaseStatus = "loading" | "ready" | "error";
type SaveReason = "updated" | "tags";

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

/**
 * Main window of Quick Note v0.2 — a Joplin-style three-column layout:
 *
 *   AppSidebar (All notes / tag tree / Settings) │ NoteList + search │ workspace
 *
 * The workspace edits Markdown only; the title is always derived from the
 * first line (`deriveTitle`) and never edited directly. Edits are applied
 * optimistically, saved after a short debounce, flushed on blur / note switch /
 * create / delete through a serial write queue, and broadcast with
 * `notes-changed` so Quick Search and Note Preview refresh themselves.
 */
export function MainWindow() {
  const { settings, shortcutStatus, isDesktop } = useAppSettings();

  const [initialNoteId] = useState<string | null>(() => getInitialNoteId());
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [searchValue, setSearchValue] = useState("");
  const [tagUsages, setTagUsages] = useState<TagUsage[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [databaseStatus, setDatabaseStatus] =
    useState<DatabaseStatus>("loading");
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [savePhase, setSavePhase] = useState<EditorSaveState>("idle");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<EditorViewMode>("split");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pendingEditorFocusId, setPendingEditorFocusId] = useState<
    string | null
  >(null);

  // Refs mirror asynchronous state so event handlers, timers and the serial
  // write queue always read the latest draft without stale closures.
  const notesRef = useRef<Note[]>([]);
  const selectedNoteRef = useRef<Note | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const selectedTagsRef = useRef<string[]>([]);
  const searchValueRef = useRef("");
  const totalCountRef = useRef(0);
  const viewModeRef = useRef<EditorViewMode>("split");

  const editVersionRef = useRef(new Map<string, number>());
  const persistedVersionRef = useRef(new Map<string, number>());
  const baselineRef = useRef(new Map<string, NoteFields>());
  // Fields captured by an insert that has not completed yet; edits on top of
  // it must be queued as updates after the insert.
  const insertSnapshotsRef = useRef(new Map<string, NoteFields>());
  // Fields of the most recent write queued per note: makes blur + switch (or
  // blur + click) idempotent instead of queueing duplicate snapshots.
  const pendingWriteFieldsRef = useRef(new Map<string, NoteFields>());
  const pendingWritePromisesRef = useRef(new Map<string, Promise<void>>());
  // Optimistic tag usages (per note) that must survive a list refresh started
  // before the tag write landed.
  const pendingTagUsagesRef = useRef(new Map<string, string[]>());
  // Notes created/deleted optimistically that storage may not reflect yet.
  const pendingInsertIdsRef = useRef(new Set<string>());
  const pendingDeleteIdsRef = useRef(new Set<string>());
  // Notes that can never be written again (failed insert or successful delete).
  const deadNoteIdsRef = useRef(new Set<string>());

  const savePhaseRef = useRef(new Map<string, EditorSaveState>());
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const queryEpochRef = useRef(0);
  const queryRequestRef = useRef(0);
  const tagRequestRef = useRef(0);
  const totalRequestRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingSelectRef = useRef<string | null>(initialNoteId);
  const initialNoteIdRef = useRef<string | null>(initialNoteId);
  const lastFiltersKeyRef = useRef<string | null>(null);

  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const toggleSidebarRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const wasSettingsOpenRef = useRef(false);

  function invalidateQueries() {
    queryEpochRef.current += 1;
  }

  function bumpRefresh() {
    setRefreshToken((token) => token + 1);
  }

  function applyNotes(update: Note[] | ((previous: Note[]) => Note[])) {
    const next =
      typeof update === "function" ? update(notesRef.current) : update;

    notesRef.current = next;
    setNotes(next);
  }

  function applySelected(note: Note | null) {
    const nextId = note?.id ?? null;

    selectedNoteRef.current = note;
    setSelectedNote(note);

    if (selectedIdRef.current !== nextId) {
      selectedIdRef.current = nextId;
      setSelectedNoteId(nextId);
      setSavePhase(nextId ? (savePhaseRef.current.get(nextId) ?? "idle") : "idle");
    }
  }

  function applySelectedTags(tags: string[]) {
    selectedTagsRef.current = tags;
    setSelectedTags(tags);
  }

  function applySearchValue(value: string) {
    searchValueRef.current = value;
    setSearchValue(value);
  }

  function applyTagUsages(usages: TagUsage[]) {
    setTagUsages(usages);
  }

  function applyTotalCount(count: number) {
    const safe = Math.max(0, count);

    totalCountRef.current = safe;
    setTotalCount(safe);
  }

  function applyViewMode(mode: EditorViewMode) {
    viewModeRef.current = mode;
    setViewMode(mode);
  }

  function setNoteSavePhase(noteId: string, phase: EditorSaveState) {
    savePhaseRef.current.set(noteId, phase);

    if (selectedIdRef.current === noteId) {
      setSavePhase(phase);
    }
  }

  function applyTagUsagesForNote(noteId: string, tags: string[]) {
    // Read the latest usages from the previous state updater so consecutive
    // edits in one tick cannot drop each other.
    setTagUsages((current) => {
      const next = [
        ...current.filter((usage) => usage.noteId !== noteId),
        ...tags.map((tag) => ({ noteId, tag })),
      ];

      return next;
    });
  }

  function findNoteById(noteId: string): Note | null {
    if (selectedNoteRef.current?.id === noteId) {
      return selectedNoteRef.current;
    }

    return notesRef.current.find((note) => note.id === noteId) ?? null;
  }

  function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
    const queued = writeQueueRef.current.then(task);

    writeQueueRef.current = queued.then(
      () => undefined,
      () => undefined,
    );

    return queued;
  }

  function clearDebounceTimer() {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }

  function scheduleAutosave(noteId: string) {
    clearDebounceTimer();
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void flushNote(noteId);
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  /**
   * Merge freshly queried server notes with local drafts. A note whose local
   * edit version is ahead of its persisted version keeps its optimistic copy so
   * a refresh that started before a write can never roll the editor back.
   */
  function mergeServerNotes(serverNotes: Note[], isRecent: boolean): Note[] {
    const localNotes = notesRef.current;
    const localById = new Map(localNotes.map((note) => [note.id, note]));
    const selected = selectedNoteRef.current;

    if (selected && !localById.has(selected.id)) {
      localById.set(selected.id, selected);
    }

    const merged: Note[] = [];
    const pendingDeletes = pendingDeleteIdsRef.current;
    const deadNotes = deadNoteIdsRef.current;

    for (const serverNote of serverNotes) {
      if (pendingDeletes.has(serverNote.id) || deadNotes.has(serverNote.id)) {
        continue;
      }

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

        // Keep notes whose insert or update is still queued so they do not
        // blink out of the list while the write completes.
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

  // Load the filtered list whenever the query, tag filters or refresh token
  // change. Query/filter changes are "query driven": the selection follows the
  // new result set (first match or the no-results state). Refreshes after a
  // save are not: if the edited note just left the active filter it stays open
  // in the editor so autosave never yanks a note away mid-sentence.
  useEffect(() => {
    const requestId = ++queryRequestRef.current;
    const epoch = queryEpochRef.current;
    const filtersKey = `${searchValue}\u0000${selectedTags.join("\u0001")}`;
    const queryDriven = lastFiltersKeyRef.current !== filtersKey;

    lastFiltersKeyRef.current = filtersKey;

    const parsedQuery = parseQuery(searchValue);
    const isRecent = parsedQuery.type === "recent";
    const tagFilters = [...selectedTags];
    let cancelled = false;

    searchNotes(parsedQuery, tagFilters)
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
        // A successful read must not hide a storage banner caused by a failed
        // save: only an explicit retry or a successful write clears that state.
        setDatabaseStatus((current) => (current === "error" ? "error" : "ready"));

        let nextSelected = selectedNoteRef.current;
        const pendingId = pendingSelectRef.current;

        if (pendingId !== null) {
          const pendingFound =
            mergedNotes.find((note) => note.id === pendingId) ?? null;

          if (pendingFound) {
            nextSelected = pendingFound;
            pendingSelectRef.current = null;

            if (initialNoteIdRef.current === pendingId) {
              initialNoteIdRef.current = null;
              clearInitialNoteId();
            }
          } else if (isRecent) {
            pendingSelectRef.current = null;
            nextSelected = null;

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

        if (queryDriven || !nextSelected) {
          const inList = nextSelected
            ? (mergedNotes.find((note) => note.id === nextSelected!.id) ?? null)
            : null;

          nextSelected = inList ?? mergedNotes[0] ?? null;
        } else {
          const inList =
            mergedNotes.find((note) => note.id === nextSelected!.id) ?? null;

          if (inList) {
            nextSelected = inList;
          }
          // Otherwise the open note is pinned outside the current filter.
        }

        if (nextSelected) {
          if (
            selectedIdRef.current !== nextSelected.id ||
            selectedNoteRef.current !== nextSelected
          ) {
            applySelected(nextSelected);
          }
        } else if (
          selectedIdRef.current !== null ||
          selectedNoteRef.current !== null
        ) {
          applySelected(null);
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
    // mergeServerNotes/apply* only read refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue, selectedTags, refreshToken]);

  // Tag tree data always comes from `listTagUsages`, with optimistic tag edits
  // overlaid so the sidebar reflects a chip change before its write settles.
  useEffect(() => {
    const requestId = ++tagRequestRef.current;
    let cancelled = false;

    listTagUsages()
      .then((serverUsages) => {
        if (cancelled || requestId !== tagRequestRef.current) {
          return;
        }

        const pendingTags = pendingTagUsagesRef.current;
        const pendingDeletes = pendingDeleteIdsRef.current;
        const deadNotes = deadNoteIdsRef.current;
        const merged = serverUsages.filter(
          (usage) =>
            !pendingTags.has(usage.noteId) &&
            !pendingDeletes.has(usage.noteId) &&
            !deadNotes.has(usage.noteId),
        );

        for (const [noteId, tags] of pendingTags) {
          for (const tag of tags) {
            merged.push({ noteId, tag });
          }
        }

        applyTagUsages(merged);
      })
      .catch((error: unknown) => {
        if (cancelled || requestId !== tagRequestRef.current) {
          return;
        }

        console.error("Failed to load tags", error);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  // "All notes" count. Pending optimistic creates/deletes are accounted for so
  // a refresh started before the write settled cannot make the badge flicker.
  useEffect(() => {
    const requestId = ++totalRequestRef.current;
    let cancelled = false;

    listNotes()
      .then((allNotes) => {
        if (cancelled || requestId !== totalRequestRef.current) {
          return;
        }

        const ids = new Set(allNotes.map((note) => note.id));
        let count = allNotes.length;

        for (const noteId of pendingInsertIdsRef.current) {
          if (!ids.has(noteId)) {
            count += 1;
          }
        }

        for (const noteId of pendingDeleteIdsRef.current) {
          if (ids.has(noteId)) {
            count -= 1;
          }
        }

        applyTotalCount(count);
      })
      .catch((error: unknown) => {
        if (cancelled || requestId !== totalRequestRef.current) {
          return;
        }

        console.error("Failed to count notes", error);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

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

  // Clear the one-shot "focus the editor" flag shortly after the editor that
  // consumed it has mounted, so remounting for a view switch never re-focuses.
  useEffect(() => {
    if (!pendingEditorFocusId) {
      return;
    }

    const timer = window.setTimeout(() => {
      setPendingEditorFocusId((current) =>
        current === pendingEditorFocusId ? null : current,
      );
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [pendingEditorFocusId, viewMode, selectedNoteId]);

  // Return focus to the Settings button after the dialog closes, independent of
  // whether the browser focuses buttons on mouse click. When the sidebar is
  // collapsed, fall back to the sidebar toggle so focus is never lost.
  useEffect(() => {
    if (wasSettingsOpenRef.current && !settingsOpen) {
      const settingsButton = settingsButtonRef.current;

      if (settingsButton && settingsButton.getClientRects().length > 0) {
        settingsButton.focus();
      } else {
        toggleSidebarRef.current?.focus();
      }
    }

    wasSettingsOpenRef.current = settingsOpen;
  }, [settingsOpen]);

  const tagSuggestions = useMemo(
    () => listTagNamesByFrequency(tagUsages),
    [tagUsages],
  );

  async function handleOpenQuickSearch() {
    setNotice(null);

    try {
      if (isDesktop) {
        // Wait for any queued draft write so Quick Search sees the latest text.
        await flushNote(selectedIdRef.current);
        await showQuickSearch();
        return;
      }

      // Browser preview opens a popup with window.open, which must stay inside
      // the click gesture. localStorage writes are synchronous, so start a
      // draft flush and open the window without awaiting it first.
      void flushNote(selectedIdRef.current);
      await showQuickSearch();
    } catch (error) {
      console.error("Failed to open quick search", error);
      setNotice({
        tone: "error",
        text: `Couldn't open Quick Search. ${toErrorMessage(error)}`,
      });
    }
  }

  function handleSearchInputChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.currentTarget.value;

    if (value === searchValueRef.current) {
      return;
    }

    // A filter change can switch the open note; flush the draft first.
    flushNote(selectedIdRef.current);
    applySearchValue(value);
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && searchValueRef.current !== "") {
      event.preventDefault();
      event.stopPropagation();
      flushNote(selectedIdRef.current);
      applySearchValue("");
    }
  }

  function handleClearSearchInput() {
    flushNote(selectedIdRef.current);
    applySearchValue("");
    searchInputRef.current?.focus();
  }

  function handleEmptyClear() {
    flushNote(selectedIdRef.current);
    applySearchValue("");
    applySelectedTags([]);
    searchInputRef.current?.focus();
  }

  function handleAllNotes() {
    flushNote(selectedIdRef.current);
    applySearchValue("");
    applySelectedTags([]);
    setNotice(null);
  }

  function handleToggleTag(tag: string) {
    flushNote(selectedIdRef.current);

    const current = selectedTagsRef.current;
    const next = current.includes(tag)
      ? current.filter((candidate) => candidate !== tag)
      : [...current, tag];

    applySelectedTags(next);
  }

  function handleRemoveTagFilter(tag: string) {
    flushNote(selectedIdRef.current);
    applySelectedTags(
      selectedTagsRef.current.filter((candidate) => candidate !== tag),
    );
  }

  function handleClearTagFilters() {
    flushNote(selectedIdRef.current);
    applySelectedTags([]);
  }

  function handleRetryLoad() {
    setDatabaseStatus("loading");
    flushNote(selectedIdRef.current);
    invalidateQueries();
    bumpRefresh();
  }

  function handleToggleSidebar() {
    setSidebarCollapsed((collapsed) => !collapsed);
  }

  function handleChangeViewMode(mode: EditorViewMode) {
    if (viewModeRef.current === mode) {
      return;
    }

    flushNote(selectedIdRef.current);
    applyViewMode(mode);
  }

  function handleContentChange(content: string) {
    const noteId = selectedIdRef.current;
    const current = selectedNoteRef.current;

    if (!noteId || !current || current.id !== noteId) {
      return;
    }

    if (current.content === content) {
      return;
    }

    const next: Note = { ...current, content, title: deriveTitle(content) };

    selectedNoteRef.current = next;
    setSelectedNote(next);
    applyNotes((currentNotes) =>
      currentNotes.map((note) => (note.id === noteId ? next : note)),
    );

    editVersionRef.current.set(
      noteId,
      (editVersionRef.current.get(noteId) ?? 0) + 1,
    );
    setNoteSavePhase(noteId, "saving");
    scheduleAutosave(noteId);
  }

  function handleTagsChange(rawTags: string[]) {
    const noteId = selectedIdRef.current;
    const current = selectedNoteRef.current;

    if (!noteId || !current || current.id !== noteId) {
      return;
    }

    const tags = normalizeTagList(rawTags);

    if (sameStringList(current.tags, tags)) {
      return;
    }

    const next: Note = { ...current, tags };

    selectedNoteRef.current = next;
    setSelectedNote(next);
    applyNotes((currentNotes) =>
      currentNotes.map((note) => (note.id === noteId ? next : note)),
    );

    editVersionRef.current.set(
      noteId,
      (editVersionRef.current.get(noteId) ?? 0) + 1,
    );

    // Optimistic sidebar tag tree update; the write refresh confirms it.
    pendingTagUsagesRef.current.set(noteId, [...tags]);
    applyTagUsagesForNote(noteId, tags);
    setNoteSavePhase(noteId, "saving");
    scheduleAutosave(noteId);
  }

  function handleEditorBlur() {
    flushNote(selectedIdRef.current);
  }

  function handleTagsBlur() {
    flushNote(selectedIdRef.current);
  }

  function handleSaveShortcut() {
    flushNote(selectedIdRef.current);
  }

  /**
   * Persist the given note's current draft (if any) through the serial write
   * queue. Safe to call repeatedly: an identical snapshot that is already
   * queued or in flight is not written twice. Resolves once the write settles
   * (errors are reported through save state and the storage banner).
   */
  function flushNote(noteId: string | null): Promise<void> {
    if (!noteId) {
      return Promise.resolve();
    }

    if (selectedIdRef.current === noteId) {
      clearDebounceTimer();
    }

    const note = findNoteById(noteId);

    if (!note || deadNoteIdsRef.current.has(noteId)) {
      return Promise.resolve();
    }

    const fields = pickFields(note);
    const queuedFields = pendingWriteFieldsRef.current.get(noteId);

    if (queuedFields && sameFields(queuedFields, fields)) {
      setNoteSavePhase(noteId, "saving");
      return pendingWritePromisesRef.current.get(noteId) ?? Promise.resolve();
    }

    const insertFields = insertSnapshotsRef.current.get(noteId);

    if (insertFields && sameFields(insertFields, fields)) {
      // The pending insert already carries this exact state.
      return pendingWritePromisesRef.current.get(noteId) ?? Promise.resolve();
    }

    const version = editVersionRef.current.get(noteId) ?? 0;
    const persisted = persistedVersionRef.current.get(noteId) ?? 0;
    const baseline = baselineRef.current.get(noteId);

    if (version <= persisted) {
      if (savePhaseRef.current.get(noteId) === "saving") {
        setNoteSavePhase(noteId, "saved");
      }

      return Promise.resolve();
    }

    if (baseline && sameFields(baseline, fields)) {
      // Edit → undo back to the persisted state: nothing to write.
      persistedVersionRef.current.set(noteId, version);
      setNoteSavePhase(noteId, "saved");
      return Promise.resolve();
    }

    const contentChanged =
      !baseline ||
      baseline.content !== fields.content ||
      baseline.title !== fields.title;
    const tagsChanged = !baseline || !sameStringList(baseline.tags, fields.tags);
    const reason: SaveReason = contentChanged
      ? "updated"
      : tagsChanged
        ? "tags"
        : "updated";

    const snapshot: Note = {
      ...note,
      tags: [...note.tags],
      updatedAt: new Date().toISOString(),
    };
    const snapshotFields = pickFields(snapshot);

    pendingWriteFieldsRef.current.set(noteId, snapshotFields);

    // Reflect the new timestamp immediately; the refresh after the write
    // re-sorts the list by updatedAt.
    if (selectedNoteRef.current?.id === noteId) {
      selectedNoteRef.current = snapshot;
      setSelectedNote(snapshot);
    }

    applyNotes((currentNotes) =>
      currentNotes.map((item) => (item.id === noteId ? snapshot : item)),
    );
    setNoteSavePhase(noteId, "saving");
    invalidateQueries();

    const write = enqueueWrite(async () => {
      if (deadNoteIdsRef.current.has(noteId)) {
        return false;
      }

      await updateStoredNote(snapshot);
      persistedVersionRef.current.set(
        noteId,
        Math.max(persistedVersionRef.current.get(noteId) ?? 0, version),
      );
      baselineRef.current.set(noteId, snapshotFields);

      const pendingTags = pendingTagUsagesRef.current.get(noteId);

      if (pendingTags && sameStringList(pendingTags, snapshot.tags)) {
        pendingTagUsagesRef.current.delete(noteId);
      }

      return true;
    });

    const settled = write
      .then((saved) => {
        const queued = pendingWriteFieldsRef.current.get(noteId);

        if (queued && sameFields(queued, snapshotFields)) {
          pendingWriteFieldsRef.current.delete(noteId);
        }

        if (!saved) {
          return;
        }

        const latestVersion = editVersionRef.current.get(noteId) ?? 0;
        const persistedNow = persistedVersionRef.current.get(noteId) ?? 0;
        const latestNote = findNoteById(noteId);
        const latestBaseline = baselineRef.current.get(noteId);

        if (latestVersion <= persistedNow) {
          setNoteSavePhase(noteId, "saved");
        } else if (
          latestNote &&
          latestBaseline &&
          sameFields(pickFields(latestNote), latestBaseline)
        ) {
          // Edits after this snapshot only reverted it; nothing left to write.
          persistedVersionRef.current.set(noteId, latestVersion);
          setNoteSavePhase(noteId, "saved");
        } else {
          setNoteSavePhase(noteId, "saving");

          if (
            selectedIdRef.current === noteId &&
            debounceTimerRef.current === null
          ) {
            scheduleAutosave(noteId);
          }
        }

        setDatabaseStatus((current) =>
          current === "error" ? "ready" : current,
        );
        void notifyNotesChanged({ noteId, reason }).catch(reportEventError);
        invalidateQueries();
        bumpRefresh();
      })
      .catch((error: unknown) => {
        console.error("Failed to save note", error);

        const queued = pendingWriteFieldsRef.current.get(noteId);

        if (queued && sameFields(queued, snapshotFields)) {
          pendingWriteFieldsRef.current.delete(noteId);
        }

        setNoteSavePhase(noteId, "error");
        setDatabaseStatus("error");
      });

    pendingWritePromisesRef.current.set(noteId, settled);
    void settled.then(() => {
      if (pendingWritePromisesRef.current.get(noteId) === settled) {
        pendingWritePromisesRef.current.delete(noteId);
      }
    });

    return settled;
  }

  function handleSelectNote(noteId: string) {
    if (selectedIdRef.current === noteId) {
      return;
    }

    const target = notesRef.current.find((note) => note.id === noteId) ?? null;

    if (!target) {
      return;
    }

    // Capture the draft being left before the editor switches underneath it.
    flushNote(selectedIdRef.current);
    setPendingEditorFocusId((current) => (current === noteId ? current : null));

    applySelected(target);
    setNotice(null);
  }

  function handleCreateNote() {
    const previousSearch = searchValueRef.current;
    const previousTags = [...selectedTagsRef.current];

    flushNote(selectedIdRef.current);

    const note = buildNewNote();
    const noteId = note.id;

    insertSnapshotsRef.current.set(noteId, pickFields(note));
    editVersionRef.current.set(noteId, 1);
    persistedVersionRef.current.set(noteId, 0);
    deadNoteIdsRef.current.delete(noteId);
    pendingDeleteIdsRef.current.delete(noteId);
    pendingInsertIdsRef.current.add(noteId);
    savePhaseRef.current.delete(noteId);

    // A new note must be visible, so clear the search and tag filters.
    applySearchValue("");
    applySelectedTags([]);

    applyNotes((currentNotes) => sortNotes([note, ...currentNotes]));
    applyTotalCount(totalCountRef.current + 1);
    applySelected(note);
    setNotice(null);

    if (viewModeRef.current === "preview") {
      applyViewMode("split");
    }

    setPendingEditorFocusId(noteId);
    invalidateQueries();

    const write = enqueueWrite(async () => {
      if (deadNoteIdsRef.current.has(noteId)) {
        return false;
      }

      await insertNote(note);
      insertSnapshotsRef.current.delete(noteId);
      baselineRef.current.set(noteId, pickFields(note));
      persistedVersionRef.current.set(
        noteId,
        Math.max(persistedVersionRef.current.get(noteId) ?? 0, 1),
      );

      return true;
    });

    const settled = write
      .then((created) => {
        pendingInsertIdsRef.current.delete(noteId);
        pendingWritePromisesRef.current.delete(noteId);

        if (!created) {
          return;
        }

        const latestVersion = editVersionRef.current.get(noteId) ?? 0;
        const persistedNow = persistedVersionRef.current.get(noteId) ?? 0;
        const latestNote = findNoteById(noteId);
        const baseline = baselineRef.current.get(noteId);

        if (latestVersion <= persistedNow) {
          setNoteSavePhase(noteId, "saved");
        } else if (
          latestNote &&
          baseline &&
          sameFields(pickFields(latestNote), baseline)
        ) {
          persistedVersionRef.current.set(noteId, latestVersion);
          setNoteSavePhase(noteId, "saved");
        } else {
          setNoteSavePhase(noteId, "saving");

          if (
            selectedIdRef.current === noteId &&
            debounceTimerRef.current === null
          ) {
            scheduleAutosave(noteId);
          }
        }

        void notifyNotesChanged({ noteId, reason: "created" }).catch(
          reportEventError,
        );
        invalidateQueries();
        bumpRefresh();
      })
      .catch((error: unknown) => {
        console.error("Failed to create note", error);

        pendingInsertIdsRef.current.delete(noteId);
        pendingWritePromisesRef.current.delete(noteId);
        deadNoteIdsRef.current.add(noteId);
        insertSnapshotsRef.current.delete(noteId);
        pendingWriteFieldsRef.current.delete(noteId);
        pendingTagUsagesRef.current.delete(noteId);
        editVersionRef.current.delete(noteId);
        persistedVersionRef.current.delete(noteId);
        baselineRef.current.delete(noteId);
        savePhaseRef.current.delete(noteId);

        applyNotes((currentNotes) =>
          currentNotes.filter((candidate) => candidate.id !== noteId),
        );
        applyTotalCount(totalCountRef.current - 1);

        if (selectedIdRef.current === noteId) {
          const fallback = notesRef.current[0] ?? null;

          applySelected(fallback);
          setSavePhase("idle");
        }

        setDatabaseStatus("error");
        setNotice({
          tone: "error",
          text: "Couldn't create a new note. Your other notes are unchanged.",
        });

        if (previousSearch !== "" || previousTags.length > 0) {
          applySearchValue(previousSearch);
          applySelectedTags(previousTags);
        }

        invalidateQueries();
        bumpRefresh();
      });

    pendingWritePromisesRef.current.set(noteId, settled);
  }

  function handleDeleteNote() {
    const noteId = selectedIdRef.current;

    if (!noteId) {
      return;
    }

    clearDebounceTimer();

    const currentList = notesRef.current;
    const removedIndex = Math.max(
      0,
      currentList.findIndex((note) => note.id === noteId),
    );
    const deletedTags =
      selectedNoteRef.current?.tags ??
      currentList.find((note) => note.id === noteId)?.tags ??
      [];
    const remaining = currentList.filter((note) => note.id !== noteId);
    const nextSelected =
      remaining[removedIndex] ?? remaining[removedIndex - 1] ?? null;

    // Optimistic removal: the list, tag tree, counts and selection move on
    // immediately; the delete is queued behind any in-flight save for the note.
    applyNotes(remaining);
    pendingDeleteIdsRef.current.add(noteId);
    insertSnapshotsRef.current.delete(noteId);
    pendingWriteFieldsRef.current.delete(noteId);
    pendingTagUsagesRef.current.delete(noteId);
    editVersionRef.current.delete(noteId);
    persistedVersionRef.current.delete(noteId);
    baselineRef.current.delete(noteId);
    savePhaseRef.current.delete(noteId);

    if (deletedTags.length > 0) {
      applyTagUsagesForNote(noteId, []);
    }

    applyTotalCount(totalCountRef.current - 1);
    applySelected(nextSelected);
    setNotice(null);
    invalidateQueries();

    const write = enqueueWrite(async () => {
      await deleteStoredNote(noteId);
      deadNoteIdsRef.current.add(noteId);
    });

    write
      .then(() => {
        pendingDeleteIdsRef.current.delete(noteId);
        deadNoteIdsRef.current.add(noteId);

        void notifyNotesChanged({ noteId, reason: "deleted" }).catch(
          reportEventError,
        );
        invalidateQueries();
        bumpRefresh();
      })
      .catch((error: unknown) => {
        console.error("Failed to delete note", error);

        pendingDeleteIdsRef.current.delete(noteId);
        deadNoteIdsRef.current.delete(noteId);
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
    // Save the draft being left before the editor switches to the target.
    await flushNote(selectedIdRef.current);

    let target: Note | null =
      notesRef.current.find((note) => note.id === noteId) ??
      (selectedNoteRef.current?.id === noteId ? selectedNoteRef.current : null);

    if (!target) {
      try {
        target = await getNoteById(noteId);
      } catch (error) {
        console.error("Failed to look up note", error);
        setNotice({
          tone: "error",
          text: "Couldn't open that note. Try selecting it from the list.",
        });
        return;
      }

      if (!target) {
        setNotice({
          tone: "error",
          text: "That note is no longer available. It may have been deleted.",
        });
        return;
      }
    }

    pendingSelectRef.current = noteId;

    if (initialNoteIdRef.current !== null) {
      initialNoteIdRef.current = null;
      clearInitialNoteId();
    }

    applySearchValue("");
    applySelectedTags([]);

    if (!notesRef.current.some((note) => note.id === target!.id)) {
      const targetNote = target;
      applyNotes((currentNotes) => sortNotes([targetNote, ...currentNotes]));
    }

    applySelected(target);
    setNotice(null);

    if (viewModeRef.current === "preview") {
      applyViewMode("split");
    }

    setPendingEditorFocusId(noteId);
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

  // Notes created in the separate quick-note window are written by that
  // window. Refresh the list, tag tree and counts when its saves arrive,
  // without reacting to this window's own notes-changed broadcasts.
  useAppEvent("notes-changed", (payload) => {
    if (payload.source !== "quick-note") {
      return;
    }

    invalidateQueries();
    bumpRefresh();
  });

  const hasActiveFilters = searchValue.trim() !== "" || selectedTags.length > 0;
  const listLoading =
    databaseStatus === "loading" && notes.length === 0 && !selectedNote;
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
  const editorTip =
    isDesktop && settings.shortcut
      ? `Tip: press ${formattedShortcut} anywhere to open Quick Search.`
      : null;
  const quickSearchTitle = settings.shortcut
    ? `Open Quick Search (${formattedShortcut})`
    : "Open Quick Search";
  const storageTitle = isDesktop
    ? "Notes are stored in a local SQLite database."
    : "Browser preview stores notes in localStorage.";
  const listEmptyMessage =
    listLoading
      ? "Loading notes…"
      : databaseStatus === "error" && notes.length === 0
        ? "Notes couldn't be loaded."
        : hasActiveFilters
          ? selectedTags.length > 0 && searchValue.trim() !== ""
            ? "No notes match your search and tags."
            : selectedTags.length > 0
              ? "No notes match the selected tags."
              : `No notes match “${searchValue.trim()}”.`
          : "No notes yet.";

  const emptyMode: "error" | "loading" | "no-results" | "no-notes" | "no-selection" | null =
    selectedNote
      ? null
      : databaseStatus === "error" && notes.length === 0
        ? "error"
        : listLoading
          ? "loading"
          : hasActiveFilters
            ? "no-results"
            : notes.length === 0
              ? "no-notes"
              : "no-selection";

  const countLabel = `${notes.length} ${
    notes.length === 1 ? "note" : "notes"
  } shown`;

  return (
    <>
      <div
        className={
          sidebarCollapsed ? "app-shell sidebar-collapsed" : "app-shell"
        }
        data-testid="app-shell"
        data-sidebar-collapsed={sidebarCollapsed ? "true" : "false"}
        inert={settingsOpen ? true : undefined}
        aria-hidden={settingsOpen ? true : undefined}
      >
        <div className="app-alerts">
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
                <p className="alert-title">
                  Local storage ran into a problem.
                </p>
                <p className="alert-text">
                  Your latest change may not be saved. Check that{" "}
                  {isDesktop ? "the database" : "browser storage"} is
                  available, then try again.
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
        </div>

        <AppSidebar
          appName={appInfo?.name ?? "Quick Note"}
          appVersion={appInfo?.version ?? null}
          totalCount={totalCount}
          tagUsages={tagUsages}
          selectedTags={selectedTags}
          onToggleTag={handleToggleTag}
          onAllNotes={handleAllNotes}
          onCreateNote={handleCreateNote}
          onOpenSettings={openSettings}
          onOpenQuickSearch={() => {
            void handleOpenQuickSearch();
          }}
          settingsButtonRef={settingsButtonRef}
          quickSearchTitle={quickSearchTitle}
          databaseStatus={databaseStatus}
          storageLabel={storageLabel}
          databaseLabel={databaseLabel}
          storageTitle={storageTitle}
        />

        <section
          className="note-column"
          data-testid="note-column"
          aria-label="Notes and search"
        >
          <div className="note-column-toolbar">
            <button
              ref={toggleSidebarRef}
              type="button"
              className="icon-button toolbar-icon-button"
              onClick={handleToggleSidebar}
              aria-expanded={!sidebarCollapsed}
              aria-controls="app-sidebar"
              aria-label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
              title={
                sidebarCollapsed ? "Show sidebar" : "Hide sidebar"
              }
              data-testid="toggle-sidebar"
            >
              <SidebarIcon size={18} />
            </button>

            <div className="note-search-field">
              <SearchIcon size={15} className="note-search-icon" />
              <input
                ref={searchInputRef}
                className="note-search-input"
                type="search"
                aria-label="Search notes"
                placeholder="Search notes or #tag"
                value={searchValue}
                onChange={handleSearchInputChange}
                onKeyDown={handleSearchKeyDown}
                autoComplete="off"
                spellCheck={false}
                data-testid="note-search"
              />
              {searchValue ? (
                <button
                  type="button"
                  className="note-search-clear"
                  aria-label="Clear search"
                  title="Clear search"
                  onClick={handleClearSearchInput}
                  data-testid="note-search-clear"
                >
                  <CloseIcon size={13} />
                </button>
              ) : null}
            </div>

            <span
              className="note-count"
              role="status"
              aria-live="polite"
              aria-label={countLabel}
              title={countLabel}
              data-testid="note-count"
            >
              {notes.length}
            </span>
          </div>

          {selectedTags.length > 0 ? (
            <div
              className="active-tag-filters"
              role="region"
              aria-label="Active tag filters (all must match)"
              data-testid="active-tag-filters"
            >
              <span className="active-tag-filters-label">Filtering by</span>
              <div className="active-tag-filters-list">
                {selectedTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="active-tag-filter"
                    data-testid="active-tag-filter"
                    data-tag={tag}
                    aria-label={`Remove tag filter ${tag}`}
                    title={`Remove tag filter #${tag}`}
                    onClick={() => handleRemoveTagFilter(tag)}
                  >
                    <span className="active-tag-filter-name">#{tag}</span>
                    <CloseIcon size={11} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="active-tag-filters-clear"
                onClick={handleClearTagFilters}
                title="Clear all tag filters"
                data-testid="clear-tag-filters"
              >
                Clear
              </button>
            </div>
          ) : null}

          <NoteList
            notes={notes}
            selectedNoteId={selectedNoteId}
            onSelectNote={handleSelectNote}
            loading={listLoading}
            emptyMessage={listEmptyMessage}
          />
        </section>

        <main
          className="workspace-pane"
          data-testid="workspace-pane"
          aria-label="Note workspace"
        >
          {selectedNote ? (
            <MarkdownWorkspace
              note={selectedNote}
              saveState={savePhase}
              viewMode={viewMode}
              suggestions={tagSuggestions}
              autoFocus={pendingEditorFocusId === selectedNote.id}
              onChangeViewMode={handleChangeViewMode}
              onContentChange={handleContentChange}
              onEditorBlur={handleEditorBlur}
              onSaveShortcut={handleSaveShortcut}
              onTagsChange={handleTagsChange}
              onTagsBlur={handleTagsBlur}
              onDeleteNote={handleDeleteNote}
            />
          ) : emptyMode === "error" ? (
            <EmptyState mode="error" onRetry={handleRetryLoad} />
          ) : emptyMode === "loading" ? (
            <EmptyState mode="loading" />
          ) : emptyMode === "no-results" ? (
            <EmptyState
              mode="no-results"
              query={searchValue}
              tags={selectedTags}
              onClearSearch={handleEmptyClear}
            />
          ) : emptyMode === "no-notes" ? (
            <EmptyState
              mode="no-notes"
              onCreateNote={handleCreateNote}
              tip={editorTip}
            />
          ) : (
            <EmptyState mode="no-selection" onCreateNote={handleCreateNote} />
          )}
        </main>
      </div>

      {settingsOpen ? <SettingsPanel onClose={closeSettings} /> : null}
    </>
  );
}
