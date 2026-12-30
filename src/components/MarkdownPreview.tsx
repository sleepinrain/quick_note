import { useCallback, useMemo, useRef } from "react";
import type { MouseEvent } from "react";
import { openExternalUrl } from "../platform/openExternal";
import { stripLeadingTitleHeading } from "../markdown/deriveTitle";
import { renderMarkdownToHtml } from "../markdown/renderMarkdown";
import "../markdown/markdown.css";

export type MarkdownPreviewProps = {
  /** Markdown source to render. Empty/whitespace shows the empty placeholder. */
  source: string;
  /** Extra class names appended to the preview root. */
  className?: string;
  /** `data-testid` for the preview root. Defaults to `markdown-preview`. */
  testId?: string;
  /** Accessible name for the preview region. Defaults to `Markdown preview`. */
  ariaLabel?: string;
  /**
   * When true, a leading H1 that matches the derived note title is removed
   * before rendering so a preview shown under the derived-title header does
   * not repeat the title. Empty-state detection uses the stripped source.
   */
  hideLeadingTitle?: boolean;
};

const EXTERNAL_URL_PATTERN = /^(?:https?:|mailto:)/i;

function findAnchor(
  target: EventTarget | null,
  root: HTMLElement,
): HTMLAnchorElement | null {
  if (!(target instanceof Element)) return null;
  const anchor = target.closest("a");
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  if (!root.contains(anchor)) return null;
  return anchor;
}

function findAnchorTarget(
  root: HTMLElement,
  rawId: string,
): HTMLElement | null {
  let decoded = rawId;
  try {
    decoded = decodeURIComponent(rawId);
  } catch {
    // Malformed percent escapes: fall back to the raw fragment.
  }
  const candidates = root.querySelectorAll<HTMLElement>("[id]");
  for (const element of candidates) {
    if (element.id === decoded || element.id === rawId) return element;
  }
  return null;
}

/**
 * Renders Markdown as sanitized, syntax-highlighted HTML and handles link
 * activation safely inside both the Tauri WebView and browser fallback mode:
 *
 * - every anchor click inside the preview is intercepted so the WebView never
 *   navigates away from the app;
 * - `http(s):` and `mailto:` links are handed to `openExternalUrl`;
 * - `#fragment` links scroll to the matching heading id;
 * - every other scheme (relative paths, `javascript:`, `data:`, …) is ignored.
 */
export function MarkdownPreview({
  source,
  className,
  testId = "markdown-preview",
  ariaLabel = "Markdown preview",
  hideLeadingTitle = false,
}: MarkdownPreviewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const renderedSource = useMemo(
    () => (hideLeadingTitle ? stripLeadingTitleHeading(source) : source),
    [source, hideLeadingTitle],
  );
  const isEmpty = renderedSource.trim().length === 0;
  const html = useMemo(
    () => (isEmpty ? "" : renderMarkdownToHtml(renderedSource)),
    [renderedSource, isEmpty],
  );

  const handleLinkActivation = useCallback(
    (event: MouseEvent<HTMLDivElement>, auxiliary: boolean) => {
      const root = rootRef.current;
      if (!root) return;
      // Only primary clicks and middle-clicks are link activations.
      if (auxiliary && event.button !== 1) return;
      const anchor = findAnchor(event.target, root);
      if (!anchor) return;

      // Always stop WebView navigation, even for unsupported link targets.
      event.preventDefault();

      const href = (anchor.getAttribute("href") ?? "").trim();
      if (!href) return;

      if (href.startsWith("#")) {
        const fragment = href.slice(1);
        if (!fragment) return;
        const target = findAnchorTarget(root, fragment);
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      if (EXTERNAL_URL_PATTERN.test(href)) {
        void openExternalUrl(href).catch(() => {
          // Opening the system browser can fail (blocked popup, missing
          // handler, …). There is nowhere safe to navigate inside the app, so
          // silently ignore the failure.
        });
      }
    },
    [],
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => handleLinkActivation(event, false),
    [handleLinkActivation],
  );

  const handleAuxClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => handleLinkActivation(event, true),
    [handleLinkActivation],
  );

  const rootClassName = ["markdown-preview", "markdown-preview-root", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      ref={rootRef}
      className={rootClassName}
      data-testid={testId}
      data-empty={isEmpty ? "true" : "false"}
      role="region"
      aria-label={ariaLabel}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
    >
      {isEmpty ? (
        <div
          className="markdown-preview-empty"
          data-testid="markdown-preview-empty"
        >
          <svg
            className="markdown-preview-empty-icon"
            width="34"
            height="34"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M6.5 3.5h7.2l3.8 3.8v13.2H6.5V3.5Z" />
            <path d="M13.5 3.5v4h4" />
            <path d="M9.5 12h5M9.5 15.5h3.2" />
          </svg>
          <p>Nothing to preview yet.</p>
        </div>
      ) : (
        <article
          className="markdown-body"
          // HTML is rendered by renderMarkdownToHtml: markdown-it (html:false)
          // + DOMPurify with an explicit tag/attribute allowlist.
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </div>
  );
}

export default MarkdownPreview;
