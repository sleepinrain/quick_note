import type { ThemePreference } from "../types/settings";

/**
 * Theme is applied with a data attribute; the stylesheet resolves "system"
 * through `prefers-color-scheme` so a running app also follows OS theme changes.
 */
export function applyTheme(theme: ThemePreference): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme =
    theme === "system" ? "light dark" : theme;
}
