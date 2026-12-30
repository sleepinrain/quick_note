import { useEffect, useRef, useState } from "react";
import { toErrorMessage } from "../components/AppSettingsProvider";
import { BrandMark } from "../components/BrandMark";
import {
  AlertIcon,
  ClockIcon,
  CloseIcon,
  EditIcon,
  NoteIcon,
} from "../components/icons";
import { getNoteById } from "../data/notes";
import { editNoteInMain, hideNotePreview } from "../desktop/commands";
import { useAppEvent } from "../desktop/events";
import { deriveTitle } from "../markdown/deriveTitle";
import { getInitialNoteId } from "../platform/runtime";
import type { Note } from "../types/note";
import { formatDateTime, formatUpdatedAt } from "../utils/formatDate";
import { MarkdownPreview } from "../components/MarkdownPreview";

type PreviewStatus = "empty" | "loading" | "ready" | "missing" | "error";

export function NotePreviewWindow() {
  const [initialNoteId] = useState<string | null>(() => getInitialNoteId());
  const [noteId, setNoteId] = useState<string | null>(initialNoteId);
  const [note, setNote] = useState<Note | null>(null);
  const [status, setStatus] = useState<PreviewStatus>(
    initialNoteId ? "loading" : "empty",
  );
  const [refreshToken, setRefreshToken] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);

  const noteIdRef = useRef<string | null>(initialNoteId);
  const noteRef = useRef<Note | null>(null);
  const requestRef = useRef(0);

  // Load the requested note. On a background refresh the visible card stays
  // on screen until the fresh copy arrives, so updates never flash empty.
  useEffect(() => {
    if (!noteId) {
      noteRef.current = null;
      setNote(null);
      setStatus("empty");
      return;
    }

    let cancelled = false;
    const requestId = ++requestRef.current;

    setStatus((current) =>
      noteRef.current?.id === noteId ? current : "loading",
    );

    getNoteById(noteId)
      .then((foundNote) => {
        if (cancelled || requestId !== requestRef.current) {
          return;
        }

        noteRef.current = foundNote;

        if (foundNote) {
          setNote(foundNote);
          setStatus("ready");
        } else {
          setNote(null);
          setStatus("missing");
        }
      })
      .catch((error: unknown) => {
        if (cancelled || requestId !== requestRef.current) {
          return;
        }

        console.error("Failed to load note for preview", error);
        setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [noteId, refreshToken]);

  // The main window emits notes-changed after every write; pick up edits,
  // tag changes and deletions for whichever note is on screen.
  useAppEvent("notes-changed", () => {
    if (noteIdRef.current === null) {
      return;
    }

    setRefreshToken((token) => token + 1);
  });

  // The desktop shell emits open-preview when reusing this window; browser
  // preview mode broadcasts the same event after focusing an existing popup.
  useAppEvent("open-preview", ({ noteId: requestedNoteId }) => {
    setActionError(null);

    if (noteIdRef.current === requestedNoteId) {
      setRefreshToken((token) => token + 1);
      return;
    }

    noteIdRef.current = requestedNoteId;
    setNoteId(requestedNoteId);
  });

  async function handleEditInMain() {
    const currentNoteId = noteIdRef.current;

    if (!currentNoteId) {
      return;
    }

    setActionError(null);

    try {
      await editNoteInMain(currentNoteId);
    } catch (error) {
      console.error("Failed to edit note in main window", error);
      setActionError(
        `Couldn't bring up the main window. ${toErrorMessage(error)}`,
      );
    }
  }

  async function handleClose() {
    setActionError(null);

    try {
      await hideNotePreview();
    } catch (error) {
      console.error("Failed to close note preview", error);
      setActionError(
        `Couldn't close this preview. ${toErrorMessage(error)}`,
      );
    }
  }

  function handleRetry() {
    setStatus("loading");
    setRefreshToken((token) => token + 1);
  }

  const canEdit = Boolean(noteId) && status === "ready";
  const displayTitle = note ? deriveTitle(note.content) : "";

  return (
    <main className="note-preview-shell" data-testid="note-preview-window">
      <header className="preview-toolbar">
        <div className="preview-brand">
          <BrandMark size={27} />
          <span className="preview-brand-label">Note Preview</span>
        </div>
        <div className="preview-toolbar-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              void handleEditInMain();
            }}
            disabled={!canEdit}
            data-testid="preview-edit"
          >
            <EditIcon size={15} />
            Edit in main window
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              void handleClose();
            }}
            data-testid="preview-close"
          >
            <CloseIcon size={15} />
            Close
          </button>
        </div>
      </header>

      {actionError ? (
        <div
          className="alert alert-error preview-action-error"
          role="alert"
          data-testid="preview-action-error"
        >
          <AlertIcon size={16} />
          <div className="alert-body">
            <p className="alert-text">{actionError}</p>
          </div>
        </div>
      ) : null}

      <div className="preview-scroll">
        {status === "loading" ? (
          <div className="preview-state-wrap">
            <div
              className="preview-state"
              data-testid="preview-loading"
              role="status"
            >
              <div className="preview-state-icon" aria-hidden="true">
                <span className="spinner spinner-large" />
              </div>
              <p className="eyebrow">Note Preview</p>
              <h2>Opening your note…</h2>
            </div>
          </div>
        ) : status === "error" ? (
          <div className="preview-state-wrap">
            <div
              className="preview-state"
              data-testid="preview-error"
              role="alert"
            >
              <div
                className="preview-state-icon preview-state-icon-error"
                aria-hidden="true"
              >
                <AlertIcon size={30} />
              </div>
              <p className="eyebrow">Something went wrong</p>
              <h2>Couldn&apos;t load this note.</h2>
              <p>Check that the note still exists, then try again.</p>
              <div className="preview-state-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleRetry}
                  data-testid="preview-retry"
                >
                  Try again
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    void handleClose();
                  }}
                >
                  Close preview
                </button>
              </div>
            </div>
          </div>
        ) : status === "missing" || status === "empty" ? (
          <div className="preview-state-wrap">
            <div
              className="preview-state"
              data-testid="preview-empty"
              data-empty-kind={status}
            >
              <div className="preview-state-icon" aria-hidden="true">
                <NoteIcon size={30} />
              </div>
              <p className="eyebrow">
                {status === "missing" ? "Note unavailable" : "Nothing open"}
              </p>
              <h2>
                {status === "missing"
                  ? "This note is no longer available."
                  : "No note selected."}
              </h2>
              <p>
                {status === "missing"
                  ? "It may have been deleted. Close this preview and pick another note from Quick Search."
                  : "Pick a note from Quick Search and it will open here."}
              </p>
              <div className="preview-state-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    void handleClose();
                  }}
                  data-testid="preview-empty-close"
                >
                  Close preview
                </button>
              </div>
            </div>
          </div>
        ) : note ? (
          <article className="preview-card" data-testid="preview-card">
            <header className="preview-header">
              <p className="eyebrow">Note</p>
              <h1 className="preview-title" data-testid="preview-title">
                {displayTitle}
              </h1>
              <div className="preview-meta" data-testid="preview-updated">
                <span className="preview-meta-item">
                  <ClockIcon size={14} />
                  <span className="preview-meta-label">Updated</span>
                  <time dateTime={note.updatedAt}>
                    {formatUpdatedAt(note.updatedAt)}
                  </time>
                  <span className="preview-meta-exact">
                    · {formatDateTime(note.updatedAt)}
                  </span>
                </span>
              </div>
              <div className="preview-tags" data-testid="preview-tags">
                {note.tags.length > 0 ? (
                  note.tags.map((tag) => (
                    <span key={tag} className="tag-chip">
                      #{tag}
                    </span>
                  ))
                ) : (
                  <span className="preview-no-tags">No tags</span>
                )}
              </div>
            </header>

            <div className="preview-content-wrap">
              <MarkdownPreview
                source={note.content}
                testId="preview-content"
                ariaLabel="Note content preview"
                hideLeadingTitle
              />
            </div>

            <footer className="preview-footnote">
              Created {formatDateTime(note.createdAt)}
            </footer>
          </article>
        ) : null}
      </div>
    </main>
  );
}
