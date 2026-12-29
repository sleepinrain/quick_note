import { useLayoutEffect } from "react";
import type { ThemePreference } from "../types/settings";
import { applyTheme } from "./applyTheme";

/**
 * Apply the theme before the browser paints so switching themes never flashes
 * the previous palette. `applyTheme` writes `data-theme` on <html>; the
 * stylesheet resolves "system" through `prefers-color-scheme`.
 */
export function useAppTheme(theme: ThemePreference): void {
  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);
}
