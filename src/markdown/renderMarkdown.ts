/**
 * Markdown → sanitized HTML for the live preview and the note preview window.
 *
 * Pipeline: markdown-it (raw HTML disabled, GFM-ish defaults, linkify, breaks,
 * typographer) → markdown-it-task-lists (read-only checkboxes) → highlight.js
 * for fenced/indented code → DOMPurify with a tight tag/attribute allowlist →
 * KaTeX math slots injected after sanitization (KaTeX runs with trust off).
 *
 * The exported function is synchronous and DOM-free at the call site so it can
 * also run in unit tests: in a browser/Tauri WebView DOMPurify sanitizes the
 * HTML, while in a non-DOM environment (Node unit tests) a conservative
 * allowlist fallback sanitizer takes over. Raw HTML from the note source is
 * already escaped by markdown-it because `html: false`.
 */
import MarkdownIt from "markdown-it";
import type { RendererRule, Token } from "markdown-it";
import taskLists from "markdown-it-task-lists";
import hljs from "highlight.js/lib/common";
import DOMPurify from "dompurify";
import {
  createMathRenderEnv,
  injectMathSlots,
  markdownMathPlugin,
} from "./markdownMath";

const ALLOWED_TAGS = [
  "a",
  "b",
  "blockquote",
  "br",
  "code",
  "del",
  "div",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "input",
  "li",
  "ol",
  "p",
  "pre",
  "s",
  "span",
  "strong",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
] as const;

const ALLOWED_ATTR = [
  "alt",
  "checked",
  "class",
  "colspan",
  "decoding",
  "disabled",
  "href",
  "id",
  "loading",
  "referrerpolicy",
  "rel",
  "rowspan",
  "src",
  "start",
  "target",
  "title",
  "type",
] as const;

const ALLOWED_TAG_SET = new Set<string>(ALLOWED_TAGS);
const ALLOWED_ATTR_SET = new Set<string>(ALLOWED_ATTR);

const SANITIZE_CONFIG: Record<string, unknown> = {
  ALLOWED_TAGS: [...ALLOWED_TAGS],
  ALLOWED_ATTR: [...ALLOWED_ATTR],
  ALLOW_DATA_ATTR: false,
  FORBID_ATTR: ["style"],
  KEEP_CONTENT: true,
};

type PurifyLike = {
  sanitize?: (dirty: string, config?: Record<string, unknown>) => string;
};

const purifier = DOMPurify as unknown as PurifyLike;

/* -------------------------------------------------------------------------- */
/* Highlighting                                                               */
/* -------------------------------------------------------------------------- */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeLanguageName(language: string): string {
  return language.trim().toLowerCase().replace(/[^a-z0-9_+#.-]/g, "");
}

function renderCodeBlockHtml(languageClass: string, highlightedBody: string): string {
  return `<pre class="md-code-block"><code class="hljs ${languageClass}">${highlightedBody}</code></pre>`;
}

/**
 * markdown-it `highlight` hook. Known highlight.js languages are tokenized;
 * unknown or missing info strings fall back to escaped plain text while still
 * getting the shared code-block wrapper.
 */
function highlightCode(code: string, language: string): string {
  const candidate = normalizeLanguageName(language);

  if (candidate && hljs.getLanguage(candidate)) {
    try {
      const { value } = hljs.highlight(code, {
        language: candidate,
        ignoreIllegals: true,
      });
      return renderCodeBlockHtml(`language-${escapeHtml(candidate)}`, value);
    } catch {
      // Fall through to escaped plain text below.
    }
  }

  return renderCodeBlockHtml("language-plaintext", escapeHtml(code));
}

/* -------------------------------------------------------------------------- */
/* Heading ids (for in-document #anchors)                                     */
/* -------------------------------------------------------------------------- */

function inlineText(token: Token): string {
  let text = "";
  for (const child of token.children ?? []) {
    if (
      child.type === "text" ||
      child.type === "code_inline" ||
      child.type === "image" ||
      child.type === "math_inline"
    ) {
      text += child.content;
    } else if (child.type === "softbreak" || child.type === "hardbreak") {
      text += " ";
    }
  }
  return text;
}

function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000]+/g, "-")
    .replace(/[^\p{L}\p{N}\-_]+/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* -------------------------------------------------------------------------- */
/* Markdown-it instance                                                       */
/* -------------------------------------------------------------------------- */

const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  typographer: true,
  highlight: highlightCode,
});

md.use(taskLists, { enabled: false, label: false, labelAfter: false });
md.use(markdownMathPlugin);

// Stable, unique ids on headings so `#anchor` links can scroll within a note.
md.core.ruler.push("quick-note-heading-ids", (state) => {
  const used = new Map<string, number>();
  for (let i = 0; i < state.tokens.length; i += 1) {
    const token = state.tokens[i];
    if (token.type !== "heading_open") continue;
    const inline = state.tokens[i + 1];
    if (!inline || inline.type !== "inline") continue;
    const base = slugifyHeading(inlineText(inline));
    if (!base) continue;
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    token.attrSet("id", count === 0 ? base : `${base}-${count + 1}`);
  }
});

// markdown-it emits table alignment as inline `style="text-align:…"`. Convert
// it to classes so the sanitizer can forbid the `style` attribute entirely.
md.core.ruler.push("quick-note-table-alignment", (state) => {
  for (const token of state.tokens) {
    if (token.type !== "th_open" && token.type !== "td_open") continue;
    const style = token.attrGet("style");
    if (typeof style !== "string") continue;
    const match = /text-align\s*:\s*(left|center|right)/i.exec(style);
    if (!match) continue;
    const remaining = (token.attrs ?? []).filter(([name]) => name !== "style");
    token.attrs = remaining.length > 0 ? remaining : null;
    token.attrJoin("class", `md-align-${match[1].toLowerCase()}`);
  }
});

// External links open through the OS browser (handled in MarkdownPreview);
// target/rel are added as a fallback for middle-click / context menu opens.
const defaultLinkOpen: RendererRule | undefined = md.renderer.rules.link_open;
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const href = String(token.attrGet("href") ?? "");
  if (/^(?:https?:|mailto:)/i.test(href.trim())) {
    token.attrSet("target", "_blank");
    token.attrSet("rel", "noopener noreferrer nofollow");
  }
  return defaultLinkOpen
    ? defaultLinkOpen(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
};

// Let remote images load lazily and without leaking the app referrer.
const defaultImageRule: RendererRule | undefined = md.renderer.rules.image;
if (defaultImageRule) {
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    token.attrSet("loading", "lazy");
    token.attrSet("decoding", "async");
    token.attrSet("referrerpolicy", "no-referrer");
    return defaultImageRule(tokens, idx, options, env, self);
  };
}

// Tables scroll horizontally inside their own wrapper instead of widening the
// preview pane (important in the split view).
const defaultTableOpen: RendererRule | undefined = md.renderer.rules.table_open;
md.renderer.rules.table_open = (tokens, idx, options, env, self) => {
  const rendered = defaultTableOpen
    ? defaultTableOpen(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
  return `<div class="md-table-scroll">${rendered}`;
};

const defaultTableClose: RendererRule | undefined = md.renderer.rules.table_close;
md.renderer.rules.table_close = (tokens, idx, options, env, self) => {
  const rendered = defaultTableClose
    ? defaultTableClose(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
  return `${rendered}</div>\n`;
};

/* -------------------------------------------------------------------------- */
/* Sanitization                                                               */
/* -------------------------------------------------------------------------- */

function isSafeFallbackUrl(value: string): boolean {
  const normalized = value.replace(/[\u0000-\u0020\u007f]+/g, "").toLowerCase();
  if (
    normalized.startsWith("#") ||
    normalized.startsWith("/") ||
    normalized.startsWith("./") ||
    normalized.startsWith("../")
  ) {
    return true;
  }
  return /^(?:https?:|mailto:|data:image\/(?:png|gif|jpeg|jpg|webp);)/.test(
    normalized,
  );
}

/**
 * Non-DOM fallback used only when DOMPurify is unavailable (Node unit tests).
 * It mirrors the browser allowlist closely enough to keep the renderer safe
 * outside a WebView; production always goes through DOMPurify.
 */
function sanitizeHtmlFallback(html: string): string {
  let result = html;

  result = result.replace(/<!--[\s\S]*?-->/g, "");
  result = result.replace(
    /<(script|style|iframe|object|embed|template|svg|math|form|noscript|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    "",
  );
  result = result.replace(
    /<\/?(?:script|style|iframe|object|embed|template|svg|math|form|noscript|textarea|title|base|link|meta)\b[^>]*>/gi,
    "",
  );

  result = result.replace(
    /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g,
    (match, rawName: string, rawAttrs: string) => {
      const name = rawName.toLowerCase();
      if (!ALLOWED_TAG_SET.has(name)) return "";
      if (match.startsWith("</")) return `</${name}>`;

      const attrs: string[] = [];
      const attrPattern =
        /\s+([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
      let attrMatch: RegExpExecArray | null;
      while ((attrMatch = attrPattern.exec(rawAttrs)) !== null) {
        const attrName = attrMatch[1].toLowerCase();
        if (!ALLOWED_ATTR_SET.has(attrName)) continue;
        const value = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
        if (
          (attrName === "href" || attrName === "src") &&
          !isSafeFallbackUrl(value)
        ) {
          continue;
        }
        attrs.push(`${attrName}="${value.replace(/"/g, "&quot;")}"`);
      }

      const serializedAttrs = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
      return `<${name}${serializedAttrs}>`;
    },
  );

  return result;
}

function sanitizeRenderedHtml(html: string): string {
  if (typeof purifier.sanitize === "function") {
    try {
      return purifier.sanitize(html, SANITIZE_CONFIG) ?? "";
    } catch {
      // Fall back to the allowlist sanitizer if DOMPurify cannot run.
    }
  }
  return sanitizeHtmlFallback(html);
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Renders Markdown source to sanitized HTML for the live preview.
 *
 * Supports headings, paragraphs, emphasis, strikethrough, lists, task lists
 * (read-only checkboxes), blockquotes, tables, fenced/indented code with
 * highlight.js, inline code, links, autolinks, images, horizontal rules and
 * KaTeX math (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`).
 * Empty or whitespace-only input returns an empty string.
 */
export function renderMarkdownToHtml(source: string): string {
  if (typeof source !== "string" || source.trim().length === 0) return "";
  const env = createMathRenderEnv(source);
  const sanitized = sanitizeRenderedHtml(md.render(source, env));

  return injectMathSlots(sanitized, env);
}
