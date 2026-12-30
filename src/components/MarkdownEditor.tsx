import { useCallback, useEffect, useId, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import type { Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  dropCursor,
  keymap,
  placeholder as placeholderExtension,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  redo,
} from "@codemirror/commands";
import {
  markdown,
  markdownKeymap,
  markdownLanguage,
} from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import {
  highlightSelectionMatches,
  search,
  searchKeymap,
} from "@codemirror/search";
import { tags as t } from "@lezer/highlight";
import {
  applyMarkdownFormat,
  indentMarkdownSelection,
  outdentMarkdownSelection,
} from "../markdown/formatMarkdown";
import type {
  MarkdownFormatAction,
  MarkdownFormatResult,
} from "../markdown/formatMarkdown";
import { mathWidgets } from "../markdown/mathWidgets";
import "../markdown/markdown.css";

export type MarkdownEditorProps = {
  /** Markdown source (controlled). */
  value: string;
  /** Called with the full document text after every user edit. */
  onChange: (value: string) => void;
  /** Called when the editor loses focus (used for immediate saves). */
  onBlur?: () => void;
  /** Called on Mod-s / Ctrl-s; the browser's save dialog is suppressed. */
  onSaveShortcut?: () => void;
  /** Placeholder shown when the note is empty. */
  placeholder?: string;
  /** Accessible name for the editor region and textbox. */
  ariaLabel?: string;
  /** `data-testid` for the editor root. Defaults to `markdown-editor`. */
  testId?: string;
  /** Extra class names appended to the root. */
  className?: string;
  /** Focus the editor on mount (used for freshly created notes). */
  autoFocus?: boolean;
  /** Show the formatting toolbar above the source. Defaults to true. */
  showToolbar?: boolean;
};

const DEFAULT_ARIA_LABEL = "Markdown editor";
const DEFAULT_PLACEHOLDER = "Write Markdown…";
const DEFAULT_TEST_ID = "markdown-editor";

/** Dynamic editor props that can be reconfigured without recreating the view. */
const propsCompartment = new Compartment();

const MOD_KEY_LABEL =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform ?? "")
    ? "⌘"
    : "Ctrl";

/**
 * Syntax palette for the Markdown source view. Colors are CSS variables from
 * App.css with sensible fallbacks so light/dark/system themes apply live.
 */
const markdownEditorHighlightStyle = HighlightStyle.define([
  {
    tag: t.heading,
    color: "var(--md-heading, var(--text, #1b2a2b))",
    fontWeight: "700",
  },
  { tag: t.heading1, fontSize: "1.55em", lineHeight: "1.38" },
  { tag: t.heading2, fontSize: "1.32em", lineHeight: "1.42" },
  { tag: t.heading3, fontSize: "1.16em", lineHeight: "1.48" },
  { tag: t.heading4, fontSize: "1.06em" },
  {
    tag: t.strong,
    color: "var(--md-strong, var(--text, #1b2a2b))",
    fontWeight: "700",
  },
  { tag: t.emphasis, fontStyle: "italic" },
  {
    tag: t.strikethrough,
    color: "var(--md-strike, var(--muted, #536768))",
    textDecoration: "line-through",
  },
  {
    tag: t.monospace,
    color: "var(--md-code, var(--terracotta, #9c4730))",
    fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Consolas, monospace)",
    fontSize: "0.93em",
  },
  {
    tag: t.quote,
    color: "var(--md-quote, var(--text-secondary, #3b5052))",
  },
  {
    tag: t.link,
    color: "var(--md-link, var(--accent, #286a67))",
    textDecoration: "underline",
    textDecorationColor: "var(--accent-border, #b9d8d1)",
    textUnderlineOffset: "2px",
  },
  { tag: t.url, color: "var(--md-url, var(--accent-strong, #1e5552))" },
  {
    tag: t.processingInstruction,
    color: "var(--md-mark, var(--muted, #536768))",
    fontWeight: "500",
  },
  {
    tag: t.contentSeparator,
    color: "var(--md-mark, var(--muted, #536768))",
  },
  {
    tag: t.meta,
    color: "var(--md-mark, var(--muted, #536768))",
  },
  {
    tag: t.escape,
    color: "var(--md-escape, var(--terracotta, #9c4730))",
  },
  {
    tag: t.list,
    color: "var(--md-list, var(--text, #1b2a2b))",
  },
]);

/* -------------------------------------------------------------------------- */
/* Toolbar icons                                                              */
/* -------------------------------------------------------------------------- */

function IconFrame({ children }: { children: ReactNode }) {
  return (
    <svg
      className="md-toolbar-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

function ToolbarGlyph({
  children,
  variant,
}: {
  children: ReactNode;
  variant?: string;
}) {
  return (
    <span
      className={`md-toolbar-glyph${variant ? ` md-toolbar-glyph-${variant}` : ""}`}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

function InlineCodeIcon() {
  return (
    <IconFrame>
      <path d="m9 8-4 4 4 4M15 8l4 4-4 4" />
    </IconFrame>
  );
}

function CodeBlockIcon() {
  return (
    <IconFrame>
      <rect x="3" y="4.5" width="18" height="15" rx="2.4" />
      <path d="m9 9.6-2.2 2.4L9 14.4M15 9.6l2.2 2.4L15 14.4" />
    </IconFrame>
  );
}

function QuoteIcon() {
  return (
    <IconFrame>
      <path d="M9.6 7H5.2v5.2h3.5V7Z" />
      <path d="M9.6 12.2c0 2.2-1.1 3.7-3.3 4.5" />
      <path d="M19 7h-4.4v5.2h3.5V7Z" />
      <path d="M19 12.2c0 2.2-1.1 3.7-3.3 4.5" />
    </IconFrame>
  );
}

function BulletListIcon() {
  return (
    <IconFrame>
      <circle cx="4.6" cy="7" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="4.6" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="4.6" cy="17" r="1.15" fill="currentColor" stroke="none" />
      <path d="M8.6 7h11M8.6 12h11M8.6 17h11" />
    </IconFrame>
  );
}

function OrderedListIcon() {
  return (
    <IconFrame>
      <text
        x="2.6"
        y="9.2"
        fontSize="7.2"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        1
      </text>
      <text
        x="2.6"
        y="14.6"
        fontSize="7.2"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        2
      </text>
      <text
        x="2.6"
        y="20"
        fontSize="7.2"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        3
      </text>
      <path d="M10.4 7h10M10.4 12h10M10.4 17h10" />
    </IconFrame>
  );
}

function TaskListIcon() {
  return (
    <IconFrame>
      <rect x="3" y="4.2" width="7" height="7" rx="1.8" />
      <path d="m4.8 7.7 1.5 1.5 2.3-2.8" />
      <path d="M13.4 7.7H21" />
      <rect x="3" y="13.2" width="7" height="7" rx="1.8" />
      <path d="M13.4 16.7H21" />
    </IconFrame>
  );
}

function LinkIcon() {
  return (
    <IconFrame>
      <path d="M10.6 13.4a4.2 4.2 0 0 0 5.9 0l2-2a4.2 4.2 0 0 0-5.9-5.9l-1.1 1.1" />
      <path d="M13.4 10.6a4.2 4.2 0 0 0-5.9 0l-2 2a4.2 4.2 0 0 0 5.9 5.9l1.1-1.1" />
    </IconFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Toolbar model                                                              */
/* -------------------------------------------------------------------------- */

type ToolbarItem = {
  action: MarkdownFormatAction;
  label: string;
  testId: string;
  shortcut?: string;
  glyph: ReactNode;
};

type ToolbarGroup = {
  label: string;
  items: readonly ToolbarItem[];
};

const TOOLBAR_GROUPS: readonly ToolbarGroup[] = [
  {
    label: "Headings",
    items: [
      {
        action: "h1",
        label: "Heading 1",
        testId: "format-h1",
        glyph: <ToolbarGlyph variant="heading">H1</ToolbarGlyph>,
      },
      {
        action: "h2",
        label: "Heading 2",
        testId: "format-h2",
        glyph: <ToolbarGlyph variant="heading">H2</ToolbarGlyph>,
      },
      {
        action: "h3",
        label: "Heading 3",
        testId: "format-h3",
        glyph: <ToolbarGlyph variant="heading">H3</ToolbarGlyph>,
      },
    ],
  },
  {
    label: "Inline formatting",
    items: [
      {
        action: "bold",
        label: "Bold",
        testId: "format-bold",
        shortcut: `${MOD_KEY_LABEL}+B`,
        glyph: <ToolbarGlyph variant="bold">B</ToolbarGlyph>,
      },
      {
        action: "italic",
        label: "Italic",
        testId: "format-italic",
        shortcut: `${MOD_KEY_LABEL}+I`,
        glyph: <ToolbarGlyph variant="italic">I</ToolbarGlyph>,
      },
      {
        action: "strike",
        label: "Strikethrough",
        testId: "format-strike",
        glyph: <ToolbarGlyph variant="strike">S</ToolbarGlyph>,
      },
      {
        action: "inline-code",
        label: "Inline code",
        testId: "format-inline-code",
        glyph: <InlineCodeIcon />,
      },
    ],
  },
  {
    label: "Blocks",
    items: [
      {
        action: "code-block",
        label: "Code block",
        testId: "format-code-block",
        glyph: <CodeBlockIcon />,
      },
      {
        action: "quote",
        label: "Quote",
        testId: "format-quote",
        glyph: <QuoteIcon />,
      },
      {
        action: "bullet-list",
        label: "Bullet list",
        testId: "format-bullet-list",
        glyph: <BulletListIcon />,
      },
      {
        action: "ordered-list",
        label: "Numbered list",
        testId: "format-ordered-list",
        glyph: <OrderedListIcon />,
      },
      {
        action: "task-list",
        label: "Task list",
        testId: "format-task-list",
        glyph: <TaskListIcon />,
      },
    ],
  },
  {
    label: "Insert",
    items: [
      {
        action: "link",
        label: "Link",
        testId: "format-link",
        shortcut: `${MOD_KEY_LABEL}+K`,
        glyph: <LinkIcon />,
      },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* CodeMirror helpers                                                         */
/* -------------------------------------------------------------------------- */

type EditorSettings = {
  ariaLabel: string;
  placeholder: string;
  domId: string;
};

function normalizeEditorValue(value: string): string {
  return value.replace(/\r\n?/g, "\n");
}

function buildPropsExtensions(settings: EditorSettings): Extension[] {
  const extensions: Extension[] = [
    EditorView.contentAttributes.of({
      id: settings.domId,
      "data-testid": "markdown-editor-input",
      "aria-label": settings.ariaLabel,
      spellcheck: "true",
      autocorrect: "off",
      autocapitalize: "off",
    }),
  ];
  if (settings.placeholder.length > 0) {
    extensions.push(placeholderExtension(settings.placeholder));
  }
  return extensions;
}

function applyResultToView(
  view: EditorView,
  result: MarkdownFormatResult,
  userEvent: string,
): void {
  const currentText = view.state.doc.toString();

  if (result.text !== currentText) {
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: result.text },
      selection: { anchor: result.from, head: result.to },
      scrollIntoView: true,
      userEvent,
    });
  } else {
    const selection = view.state.selection.main;
    if (selection.anchor !== result.from || selection.head !== result.to) {
      view.dispatch({
        selection: { anchor: result.from, head: result.to },
        scrollIntoView: true,
        userEvent,
      });
    }
  }

  view.focus();
}

function applyFormatToView(
  view: EditorView,
  action: MarkdownFormatAction,
): void {
  const { from, to } = view.state.selection.main;
  const result = applyMarkdownFormat(
    view.state.doc.toString(),
    from,
    to,
    action,
  );
  applyResultToView(view, result, "input.format");
}

function indentSelection(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const result = indentMarkdownSelection(
    view.state.doc.toString(),
    from,
    to,
  );
  applyResultToView(view, result, "input.indent");
  return true;
}

function outdentSelection(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const result = outdentMarkdownSelection(
    view.state.doc.toString(),
    from,
    to,
  );
  applyResultToView(view, result, "input.indent");
  return true;
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Markdown source editor built on CodeMirror 6 with a formatting toolbar.
 *
 * The source stays real Markdown (no WYSIWYG rewriting); syntax is highlighted
 * in place while markers remain editable. The CodeMirror view is created once
 * per mount and never recreated on keystrokes. External `value` changes
 * (switching notes, programmatic resets) replace the document via
 * `EditorView.setState` with a clamped selection, keeping the DOM/view intact
 * and avoiding undo history bleed between notes.
 */
export function MarkdownEditor({
  value,
  onChange,
  onBlur,
  onSaveShortcut,
  placeholder = DEFAULT_PLACEHOLDER,
  ariaLabel = DEFAULT_ARIA_LABEL,
  testId = DEFAULT_TEST_ID,
  className,
  autoFocus = false,
  showToolbar = true,
}: MarkdownEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  // Latest props for CodeMirror extensions that live across renders.
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;
  const onSaveShortcutRef = useRef(onSaveShortcut);
  onSaveShortcutRef.current = onSaveShortcut;

  const rawId = useId();
  const domId = useMemo(
    () => `markdown-editor-${rawId.replace(/[^a-zA-Z0-9_-]/g, "") || "input"}`,
    [rawId],
  );

  const buildExtensions = useCallback(
    (settings: EditorSettings): Extension[] => [
      history(),
      drawSelection(),
      dropCursor(),
      EditorView.lineWrapping,
      search({ top: true }),
      highlightSelectionMatches(),
      markdown({ base: markdownLanguage }),
      syntaxHighlighting(markdownEditorHighlightStyle),
      mathWidgets(),
      propsCompartment.of(buildPropsExtensions(settings)),
      keymap.of([
        {
          key: "Mod-b",
          run: (view) => {
            applyFormatToView(view, "bold");
            return true;
          },
          preventDefault: true,
        },
        {
          key: "Mod-i",
          run: (view) => {
            applyFormatToView(view, "italic");
            return true;
          },
          preventDefault: true,
        },
        {
          key: "Mod-k",
          run: (view) => {
            applyFormatToView(view, "link");
            return true;
          },
          preventDefault: true,
        },
        {
          key: "Mod-s",
          run: () => {
            onSaveShortcutRef.current?.();
            return true;
          },
          preventDefault: true,
        },
        { key: "Tab", run: indentSelection, preventDefault: true },
        { key: "Shift-Tab", run: outdentSelection, preventDefault: true },
        // Windows/Linux apps commonly accept Ctrl+Shift+Z as redo in addition
        // to CodeMirror's default Ctrl+Y (historyKeymap covers macOS ⌘⇧Z).
        { key: "Mod-Shift-z", run: redo, preventDefault: true },
        // Enter → insertNewlineContinueMarkup, Backspace → deleteMarkupBackward.
        ...markdownKeymap,
        ...historyKeymap,
        ...defaultKeymap,
        ...searchKeymap,
      ]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChangeRef.current(update.state.doc.toString());
        }
        if (update.focusChanged && !update.view.hasFocus) {
          onBlurRef.current?.();
        }
      }),
    ],
    [],
  );

  // Create the EditorView exactly once per mount. StrictMode double-invokes
  // this effect in development; cleanup fully destroys the view and clears any
  // DOM left in the host so the second run starts from a clean container.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const state = EditorState.create({
      doc: normalizeEditorValue(valueRef.current),
      extensions: buildExtensions({ ariaLabel, placeholder, domId }),
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    return () => {
      if (viewRef.current === view) viewRef.current = null;
      view.destroy();
      host.replaceChildren();
    };
    // Settings changes are applied through the compartment; initial values are
    // read from the first render. buildExtensions only touches refs + constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconfigure placeholder / accessible labels without recreating the view.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: propsCompartment.reconfigure(
        buildPropsExtensions({ ariaLabel, placeholder, domId }),
      ),
    });
  }, [ariaLabel, placeholder, domId, buildExtensions]);

  // Focus on mount/prop change when asked (e.g. a freshly created note).
  useEffect(() => {
    if (!autoFocus) return;
    viewRef.current?.focus();
  }, [autoFocus]);

  // Sync external value changes (note switch / programmatic reset). Keystroke
  // echoes from the parent match the current doc and are ignored. A mismatch
  // replaces the state in place, preserving a clamped selection and resetting
  // undo history so one note's undo stack can never leak into another note.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const nextText = normalizeEditorValue(value);
    if (view.state.doc.toString() === nextText) return;

    const previousSelection = view.state.selection.main;
    const clampOffset = (offset: number) =>
      Math.min(Math.max(offset, 0), nextText.length);
    const nextState = EditorState.create({
      doc: nextText,
      selection: {
        anchor: clampOffset(previousSelection.anchor),
        head: clampOffset(previousSelection.head),
      },
      extensions: buildExtensions({ ariaLabel, placeholder, domId }),
    });
    view.setState(nextState);
    // Only an incoming `value` change should trigger a document sync. The
    // latest ariaLabel/placeholder/domId are still read from this render's
    // closure; label/placeholder-only changes are handled by the compartment
    // effect above (never overwriting user edits with a stale value prop).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, buildExtensions]);

  const handleToolbarAction = useCallback((action: MarkdownFormatAction) => {
    const view = viewRef.current;
    if (!view) return;
    applyFormatToView(view, action);
  }, []);

  const rootClassName = ["markdown-editor", "markdown-editor-root", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={rootClassName}
      data-testid={testId}
      role="group"
      aria-label={ariaLabel}
    >
      {showToolbar ? (
        <div
          className="md-toolbar"
          role="toolbar"
          aria-label="Markdown formatting"
          aria-controls={domId}
        >
          {TOOLBAR_GROUPS.map((group) => (
            <div
              className="md-toolbar-group"
              role="group"
              aria-label={group.label}
              key={group.label}
            >
              {group.items.map((item) => (
                <button
                  key={item.action}
                  type="button"
                  className="md-toolbar-button"
                  data-testid={item.testId}
                  data-format-action={item.action}
                  aria-label={item.label}
                  title={
                    item.shortcut
                      ? `${item.label} (${item.shortcut})`
                      : item.label
                  }
                  // Keep focus (and the selection) in the editor while clicking.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleToolbarAction(item.action)}
                >
                  {item.glyph}
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      <div className="markdown-editor-surface" ref={hostRef} />
    </div>
  );
}

export default MarkdownEditor;
