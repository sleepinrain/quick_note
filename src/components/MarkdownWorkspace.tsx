import { deriveTitle } from "../markdown/deriveTitle";
import { markdownToPlainText } from "../markdown/plainText";
import type { TagFrequency } from "../tags/tagTree";
import type { Note } from "../types/note";
import { formatUpdatedAt } from "../utils/formatDate";
import { AlertIcon, CheckIcon, ClockIcon, EditIcon, TrashIcon } from "./icons";
import { EyeIcon, SplitIcon } from "./LayoutIcons";
import { MarkdownEditor } from "./MarkdownEditor";
import { MarkdownPreview } from "./MarkdownPreview";
import { TagInput } from "./TagInput";

export type EditorSaveState = "idle" | "saving" | "saved" | "error";
export type EditorViewMode = "edit" | "split" | "preview";

type MarkdownWorkspaceProps = {
  note: Note;
  saveState: EditorSaveState;
  viewMode: EditorViewMode;
  suggestions: TagFrequency[];
  autoFocus: boolean;
  onChangeViewMode: (mode: EditorViewMode) => void;
  onContentChange: (content: string) => void;
  onEditorBlur: () => void;
  onSaveShortcut: () => void;
  onTagsChange: (tags: string[]) => void;
  onTagsBlur: () => void;
  onDeleteNote: () => void;
};

const CJK_PATTERN =
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/g;

/**
 * Human-friendly word count: whitespace-delimited words for Latin scripts
 * plus one count per CJK character, computed on the plain-text conversion so
 * Markdown syntax (`#`, `**`, fences) is not counted as words.
 */
export function countWords(markdown: string): number {
  const text = markdownToPlainText(markdown);

  if (!text.trim()) {
    return 0;
  }

  const cjkCount = (text.match(CJK_PATTERN) ?? []).length;
  const latinWords = text
    .replace(CJK_PATTERN, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return cjkCount + latinWords;
}

const VIEW_OPTIONS: {
  mode: EditorViewMode;
  label: string;
  title: string;
  testId: string;
}[] = [
  {
    mode: "edit",
    label: "Edit",
    title: "Edit Markdown source only",
    testId: "editor-view-edit",
  },
  {
    mode: "split",
    label: "Split",
    title: "Markdown source and live preview side by side",
    testId: "editor-view-split",
  },
  {
    mode: "preview",
    label: "Preview",
    title: "Rendered preview only",
    testId: "editor-view-preview",
  },
];

function ViewModeIcon({ mode }: { mode: EditorViewMode }) {
  if (mode === "edit") {
    return <EditIcon size={14} />;
  }

  if (mode === "preview") {
    return <EyeIcon size={15} />;
  }

  return <SplitIcon size={14} />;
}

function SaveIndicator({ state }: { state: EditorSaveState }) {
  return (
    <span
      className={`save-indicator ${state}`}
      data-testid="editor-save-status"
      data-state={state}
      role="status"
      aria-live="polite"
    >
      {state === "saving" ? (
        <>
          <span className="spinner spinner-small" aria-hidden="true" />
          Saving…
        </>
      ) : state === "error" ? (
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
  );
}

/**
 * Right-hand Joplin-style workspace: a derived (never edited) title, save
 * state, view switch, Joplin-style tag editor and the Markdown source /
 * rendered preview split. The title field from v0.1 is intentionally gone —
 * the first line of the Markdown document *is* the title.
 */
export function MarkdownWorkspace({
  note,
  saveState,
  viewMode,
  suggestions,
  autoFocus,
  onChangeViewMode,
  onContentChange,
  onEditorBlur,
  onSaveShortcut,
  onTagsChange,
  onTagsBlur,
  onDeleteNote,
}: MarkdownWorkspaceProps) {
  const displayTitle = deriveTitle(note.content);
  const words = countWords(note.content);
  const wordLabel = `${words} ${words === 1 ? "word" : "words"}`;
  const isSaving = saveState === "saving";

  return (
    <div
      className="markdown-workspace note-editor"
      data-testid="note-editor"
      data-view={viewMode}
      data-save-state={saveState}
      aria-label="Note workspace"
    >
      <header className="workspace-header">
        <div className="workspace-header-top">
          <h2
            className="workspace-title"
            data-testid="workspace-title"
            title={displayTitle}
          >
            {displayTitle}
          </h2>

          <div className="workspace-actions">
            <div
              className="view-switch"
              role="group"
              aria-label="Editor view"
            >
              {VIEW_OPTIONS.map((option) => {
                const isActive = viewMode === option.mode;

                return (
                  <button
                    key={option.mode}
                    type="button"
                    className={
                      isActive ? "view-switch-button is-active" : "view-switch-button"
                    }
                    aria-pressed={isActive}
                    title={option.title}
                    onClick={() => onChangeViewMode(option.mode)}
                    data-testid={option.testId}
                  >
                    <ViewModeIcon mode={option.mode} />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="danger-ghost-button workspace-delete"
              onClick={onDeleteNote}
              title="Delete this note"
              aria-label="Delete note"
              data-testid="delete-note"
            >
              <TrashIcon size={15} />
              <span>Delete</span>
            </button>
          </div>
        </div>

        <div className="workspace-header-meta">
          <div className="workspace-meta">
            <span className="workspace-meta-item">
              <ClockIcon size={13} />
              <span>Updated {formatUpdatedAt(note.updatedAt)}</span>
            </span>
            <span className="workspace-meta-dot" aria-hidden="true">
              ·
            </span>
            <span
              className="workspace-meta-item"
              data-testid="workspace-word-count"
            >
              {wordLabel}
            </span>
          </div>
          <SaveIndicator state={saveState} />
        </div>

        <TagInput
          key={`tags-${note.id}`}
          tags={note.tags}
          suggestions={suggestions}
          onChange={onTagsChange}
          onBlur={onTagsBlur}
        />
      </header>

      <div
        className={`editor-stage is-${viewMode}`}
        data-saving={isSaving ? "true" : undefined}
      >
        {viewMode !== "preview" ? (
          <div className="editor-pane" data-testid="editor-pane">
            <MarkdownEditor
              key={note.id}
              value={note.content}
              onChange={onContentChange}
              onBlur={onEditorBlur}
              onSaveShortcut={onSaveShortcut}
              placeholder="Start writing in Markdown…"
              ariaLabel="Markdown editor"
              autoFocus={autoFocus}
            />
          </div>
        ) : null}

        {viewMode !== "edit" ? (
          <div className="preview-pane" data-testid="preview-pane">
            <MarkdownPreview
              source={note.content}
              testId="markdown-preview"
              ariaLabel="Markdown preview"
              hideLeadingTitle
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
