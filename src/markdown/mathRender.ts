import katex from "katex";

export type MathRenderResult =
  | { ok: true; html: string }
  | { ok: false; error: string };

const CACHE_LIMIT = 500;
const renderCache = new Map<string, MathRenderResult>();

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Renders TeX with KaTeX. User input is never trusted: `trust` stays disabled,
 * so commands such as `\href` / `\htmlStyle` cannot inject attributes or
 * links. Invalid TeX returns an error instead of throwing into the editor.
 */
export function renderMathToHtml(
  tex: string,
  displayMode: boolean,
): MathRenderResult {
  const normalized = tex.trim();
  const cacheKey = `${displayMode ? "display" : "inline"}\u0000${normalized}`;
  const cached = renderCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  let result: MathRenderResult;

  try {
    result = {
      ok: true,
      html: katex.renderToString(normalized, {
        displayMode,
        throwOnError: true,
        trust: false,
        strict: "ignore",
      }),
    };
  } catch (error) {
    result = {
      ok: false,
      error: error instanceof Error ? error.message : "Invalid formula",
    };
  }

  renderCache.set(cacheKey, result);

  if (renderCache.size > CACHE_LIMIT) {
    const oldestKey = renderCache.keys().next().value;

    if (oldestKey !== undefined) {
      renderCache.delete(oldestKey);
    }
  }

  return result;
}

/**
 * Safe fallback used by Markdown preview when TeX is invalid: show the source
 * as escaped text with the KaTeX message in the title attribute.
 */
export function renderMathErrorFallback(
  tex: string,
  error: string,
  displayMode: boolean,
): string {
  const className = displayMode
    ? "md-math-error md-math-error-display"
    : "md-math-error";
  const title = escapeHtml(`Invalid formula: ${error}`);

  return `<span class="${className}" title="${title}">${escapeHtml(tex.trim())}</span>`;
}
