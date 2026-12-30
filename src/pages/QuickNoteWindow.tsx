import { useEffect, useRef, useState } from "react";
import { toErrorMessage } from "../components/AppSettingsProvider";
import { BrandMark } from "../components/BrandMark";
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  EditIcon,
} from "../components/icons";
import { MarkdownEditor } from "../components/MarkdownEditor";
import type { EditorSaveState } from "../components/MarkdownWorkspace";
import { buildNewNote } from "../data/newNote";
import { insertNote, updateNoteContent } from "../data/notes";
import { editNoteInMain, hideQuickNote } from "../desktop/commands";
import { notifyNotesChanged, useAppEvent } from "../desktop/events";

/** Quiet period before autosave writes the quick note. Blur/close flush sooner. */
const AUTOSAVE_DEBOUNCE_MS = 600;

type QuickNoteError = { kind: "save" | "action"; message: string };

function reportEventError(error: unknown): void {
  console.error("Failed to notify other windows", error);
}

function QuickNoteSaveStatus({ state }: { state: EditorSaveState }) {
  return (
    <span
      className={`save-indicator quick-note-save ${state}`}
      data-testid="quick-note-save-status"
      data-state={state}
      role="status"
      aria-live="polite"
      title={
        state === "idle"
          ? "Nothing is stored until you start typing"
          : state === "error"
            ? "The draft is still here; retry saving"
            : undefined
      }
    >
      {state === "saving" ? (
        <>
          <span className="spinner spinner-small" aria-hidden="true" />
          Saving…
        </>
      ) : state === "saved" ? (
        <>
          <CheckIcon size={13} />
          Saved
        </>
      ) : state === "error" ? (
        <>
          <AlertIcon size={13} />
          Couldn&apos;t save
        </>
      ) : (
        <>
          <EditIcon size={13} />
          Draft
        </>
      )}
    </span>
  );
}

/**
 * Compact quick-capture window. It opens empty, creates the note only when the
 * first non-whitespace text is written, autosaves while typing and flushes
 * before closing so drafts are never dropped silently. Unlike Quick Search it
 * owns a dedicated capability with SQL write access.
 */
export function QuickNoteWindow() {
  const [content, setContent] = useState("");
  const [saveState, setSaveState] = useState<EditorSaveState>("idle");
  const [error, setError] = useState<QuickNoteError | null>(null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [sessionKey, setSessionKey] = useState(0);
  const [openingMain, setOpeningMain] = useState(false);
  const [resetting, setResetting] = useState(false);

  const contentRef = useRef("");
  const noteIdRef = useRef<string | null>(null);
  const savedContentRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const debounceRef = useRef<number | null>(null);
  const saveLoopRef = useRef<Promise<boolean> | null>(null);
  const sessionRef = useRef(0);
  const resettingRef = useRef(false);
  const startingNewRef = useRef(false);
  const closingRef = useRef(false);
  const openingMainRef = useRef(false);

  function clearDebounce(): void {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }

  function scheduleDebounce(): void {
    clearDebounce();
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void flush();
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  async function persistContent(
    targetContent: string,
    generation: number,
  ): Promise<void> {
    const now = new Date().toISOString();

    if (noteIdRef.current === null) {
      const note = buildNewNote(targetContent);

      await insertNote(note);
      void notifyNotesChanged({
        noteId: note.id,
        reason: "created",
        source: "quick-note",
      }).catch(reportEventError);

      // A reset won the race while the insert was in flight. The old row may
      // exist, but this window must never bind the new session to it.
      if (generation !== sessionRef.current) {
        return;
      }

      noteIdRef.current = note.id;
      savedContentRef.current = targetContent;
      setNoteId(note.id);
      return;
    }

    const noteId = noteIdRef.current;

    await updateNoteContent(noteId, targetContent, now);
    void notifyNotesChanged({
      noteId,
      reason: "updated",
      source: "quick-note",
    }).catch(reportEventError);

    if (generation !== sessionRef.current) {
      return;
    }

    savedContentRef.current = targetContent;
  }

  /**
   * Runs a single serial save loop. Edits made while a write is in flight set
   * `dirtyRef` again, so the loop immediately persists the newest snapshot
   * instead of queueing stale writes. A failed write keeps the draft dirty.
   */
  function ensureSaveLoop(): Promise<boolean> {
    if (saveLoopRef.current) {
      return saveLoopRef.current;
    }

    const generation = sessionRef.current;
    const loop = (async () => {
      while (dirtyRef.current && sessionRef.current === generation) {
        dirtyRef.current = false;
        const targetContent = contentRef.current;

        if (noteIdRef.current === null && targetContent.trim() === "") {
          continue;
        }

        try {
          await persistContent(targetContent, generation);
        } catch (saveError) {
          if (sessionRef.current !== generation) {
            return true;
          }

          console.error("Failed to save quick note", saveError);
          dirtyRef.current = true;
          setSaveState("error");
          setError({
            kind: "save",
            message: "Couldn't save this note. Your draft is still here.",
          });
          return false;
        }

        if (sessionRef.current !== generation) {
          return true;
        }

        if (
          contentRef.current === targetContent &&
          savedContentRef.current === targetContent
        ) {
          dirtyRef.current = false;
          setSaveState("saved");
          setError((currentError) =>
            currentError?.kind === "save" ? null : currentError,
          );
        }
      }

      return true;
    })();

    saveLoopRef.current = loop;
    // Clear only this loop's slot. A stale loop from an abandoned session must
    // never clear the reference owned by a newer save loop.
    void loop.then(
      () => {
        if (saveLoopRef.current === loop) {
          saveLoopRef.current = null;
        }
      },
      () => {
        if (saveLoopRef.current === loop) {
          saveLoopRef.current = null;
        }
      },
    );
    return loop;
  }

  /**
   * Cancels the debounce and resolves once the newest text is stored. A blank
   * never-touched draft succeeds immediately without creating a note.
   */
  async function flush(): Promise<boolean> {
    clearDebounce();

    // If no write is running, both a blank never-created draft and content that
    // already matches the stored snapshot are complete. The latter also covers
    // reverting a failed edit back to the last saved text.
    if (!saveLoopRef.current) {
      if (noteIdRef.current === null && contentRef.current.trim() === "") {
        dirtyRef.current = false;
        setSaveState("idle");
        setError((currentError) =>
          currentError?.kind === "save" ? null : currentError,
        );
        return true;
      }

      if (
        noteIdRef.current !== null &&
        savedContentRef.current === contentRef.current
      ) {
        dirtyRef.current = false;
        setSaveState("saved");
        setError((currentError) =>
          currentError?.kind === "save" ? null : currentError,
        );
        return true;
      }
    }

    const generation = sessionRef.current;

    while (true) {
      if (sessionRef.current !== generation) {
        return true;
      }

      // An in-flight save may have created a note and then been emptied again;
      // wait for that loop to settle before deciding that nothing is stored.
      if (
        !saveLoopRef.current &&
        noteIdRef.current === null &&
        contentRef.current.trim() === ""
      ) {
        dirtyRef.current = false;
        setSaveState("idle");
        setError((currentError) =>
          currentError?.kind === "save" ? null : currentError,
        );
        return true;
      }

      dirtyRef.current = true;
      setSaveState("saving");

      const saved = await ensureSaveLoop();

      if (!saved) {
        return false;
      }

      if (sessionRef.current !== generation) {
        return true;
      }

      if (
        noteIdRef.current === null &&
        contentRef.current.trim() === "" &&
        !saveLoopRef.current
      ) {
        dirtyRef.current = false;
        setSaveState("idle");
        setError((currentError) =>
          currentError?.kind === "save" ? null : currentError,
        );
        return true;
      }

      if (
        savedContentRef.current === contentRef.current &&
        !saveLoopRef.current
      ) {
        dirtyRef.current = false;
        setSaveState("saved");
        setError((currentError) =>
          currentError?.kind === "save" ? null : currentError,
        );
        return true;
      }
    }
  }

  function handleContentChange(nextContent: string): void {
    // The old session is being flushed before a new quick note is shown. The
    // editor is inert during that brief window; ignore any late echo.
    if (resettingRef.current) {
      return;
    }

    contentRef.current = nextContent;
    setContent(nextContent);
    setError(null);

    if (
      noteIdRef.current === null &&
      nextContent.trim() === "" &&
      !saveLoopRef.current
    ) {
      clearDebounce();
      dirtyRef.current = false;
      setSaveState("idle");
      return;
    }

    dirtyRef.current = true;
    setSaveState("saving");
    scheduleDebounce();
  }

  function resetSession(): void {
    clearDebounce();
    sessionRef.current += 1;
    contentRef.current = "";
    noteIdRef.current = null;
    savedContentRef.current = null;
    dirtyRef.current = false;
    setContent("");
    setNoteId(null);
    setSaveState("idle");
    setError(null);
    setSessionKey((currentKey) => currentKey + 1);
  }

  async function startNewSession(): Promise<void> {
    if (startingNewRef.current) {
      return;
    }

    const needsSave =
      saveLoopRef.current !== null ||
      dirtyRef.current ||
      (noteIdRef.current === null
        ? contentRef.current.trim() !== ""
        : savedContentRef.current !== contentRef.current);

    if (!needsSave) {
      resetSession();
      return;
    }

    startingNewRef.current = true;
    resettingRef.current = true;
    setResetting(true);

    try {
      const saved = await flush();

      if (!saved) {
        return;
      }

      resetSession();
    } finally {
      resettingRef.current = false;
      setResetting(false);
      startingNewRef.current = false;
    }
  }

  async function handleClose(): Promise<void> {
    if (closingRef.current || resettingRef.current || startingNewRef.current) {
      return;
    }

    closingRef.current = true;
    setError(null);

    try {
      const saved = await flush();

      if (!saved) {
        return;
      }

      await hideQuickNote();
    } catch (closeError) {
      console.error("Failed to close quick note", closeError);
      setError({
        kind: "action",
        message: `Couldn't close this note. ${toErrorMessage(closeError)}`,
      });
    } finally {
      closingRef.current = false;
    }
  }

  async function handleRetrySave(): Promise<void> {
    setError(null);
    await flush();
  }

  async function handleOpenInMain(): Promise<void> {
    if (
      openingMainRef.current ||
      resettingRef.current ||
      startingNewRef.current
    ) {
      return;
    }

    if (noteIdRef.current === null && contentRef.current.trim() === "") {
      return;
    }

    openingMainRef.current = true;
    setOpeningMain(true);
    setError(null);

    try {
      const saved = await flush();
      const currentNoteId = noteIdRef.current;

      if (!saved || currentNoteId === null) {
        return;
      }

      await editNoteInMain(currentNoteId);
      // The main window now owns this note. Detach the capture session before
      // hiding so even a failed hide cannot leave two editors bound to it.
      resetSession();
      await hideQuickNote();
    } catch (openError) {
      console.error("Failed to open the note in the main window", openError);
      setError({
        kind: "action",
        message: `Couldn't open the main window. ${toErrorMessage(openError)}`,
      });
    } finally {
      openingMainRef.current = false;
      setOpeningMain(false);
    }
  }

  useAppEvent("new-quick-note", () => {
    void startNewSession();
  });

  // The native shell intercepts Alt+F4 / WM_CLOSE and asks us to flush first,
  // so a failed save can keep the window open with its Retry affordance.
  useAppEvent("quick-note-close-requested", () => {
    void handleClose();
  });

  // Esc closes after flushing; the CodeMirror find panel keeps its own Esc.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing
      ) {
        return;
      }

      const target = event.target;

      if (target instanceof HTMLElement && target.closest(".cm-panel")) {
        return;
      }

      event.preventDefault();
      void handleClose();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
    // handleClose only reads refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Losing focus (Alt+Tab, the tray) should commit the draft even if the 600 ms
  // timer has not fired yet. Hiding the Tauri window keeps this page alive,
  // but flushing early makes the save deterministic.
  useEffect(() => {
    function flushOnFocusLoss() {
      if (noteIdRef.current === null && contentRef.current.trim() === "") {
        return;
      }

      void flush();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        flushOnFocusLoss();
      }
    }

    window.addEventListener("blur", flushOnFocusLoss);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("blur", flushOnFocusLoss);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearDebounce();
    };
    // flush reads refs and stable setters; the mount-time closure stays valid.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canOpenInMain =
    !resetting && (noteId !== null || content.trim() !== "");
  const openMainTitle = resetting
    ? "Saving the current note before starting a new one…"
    : openingMain
      ? "Opening in the main window…"
      : canOpenInMain
        ? "Open this note in the main window"
        : "Start typing to create a note first";

  return (
    <main
      className="quick-note-shell"
      data-testid="quick-note-window"
      data-save-state={saveState}
    >
      <header className="quick-note-toolbar" data-tauri-drag-region>
        <div className="quick-note-brand" data-tauri-drag-region>
          <BrandMark size={22} />
          <div className="quick-note-brand-text" data-tauri-drag-region>
            <strong data-tauri-drag-region>New note</strong>
            <span data-tauri-drag-region>Quick capture</span>
          </div>
        </div>

        <div className="quick-note-actions">
          <QuickNoteSaveStatus state={saveState} />
          <button
            type="button"
            className="secondary-button small quick-note-open-main"
            onClick={() => {
              void handleOpenInMain();
            }}
            disabled={!canOpenInMain || openingMain || resetting}
            title={openMainTitle}
            data-testid="quick-note-open-main"
          >
            <EditIcon size={14} />
            <span>{openingMain ? "Opening…" : "Open in main"}</span>
          </button>
          <button
            type="button"
            className="icon-button small window-close-button quick-note-close"
            aria-label="Close quick note"
            title="Close (Esc)"
            onClick={() => {
              void handleClose();
            }}
            disabled={resetting}
            data-testid="quick-note-close"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      </header>

      <div className="quick-note-body">
        {error ? (
          <div
            className="alert alert-error quick-note-error"
            role="alert"
            data-testid="quick-note-error"
          >
            <AlertIcon size={16} />
            <div className="alert-body">
              <p className="alert-text">{error.message}</p>
            </div>
            {error.kind === "save" ? (
              <button
                type="button"
                className="secondary-button small"
                onClick={() => {
                  void handleRetrySave();
                }}
                data-testid="quick-note-retry"
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}

        <div
          className={
            resetting
              ? "quick-note-editor-wrap is-resetting"
              : "quick-note-editor-wrap"
          }
          inert={resetting ? true : undefined}
          aria-busy={resetting ? true : undefined}
        >
          <MarkdownEditor
            key={sessionKey}
            value={content}
            onChange={handleContentChange}
            onBlur={() => {
              void flush();
            }}
            onSaveShortcut={() => {
              void flush();
            }}
            placeholder="Start writing in Markdown…"
            ariaLabel="Quick note Markdown editor"
            testId="quick-note-editor"
            autoFocus
            showToolbar={false}
          />
        </div>
      </div>

      <footer className="quick-note-footer">
        <span className="quick-note-tip">First line becomes the title</span>
        <div
          className="quick-note-keys"
          role="group"
          aria-label="Keyboard shortcuts"
        >
          <span>
            <kbd>Ctrl</kbd>+<kbd>S</kbd> Save
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </div>
      </footer>
    </main>
  );
}
