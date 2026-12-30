import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../platform/runtime";
import * as browser from "../platform/browserDesktop";
import type {
  AppSettings,
  ShortcutStatus,
  UpdateSettingsResponse,
} from "../types/settings";

/**
 * Desktop command facade. Every function keeps the same signature in the
 * Tauri app and in browser preview mode.
 */
export function getSettings(): Promise<AppSettings> {
  return isTauriRuntime()
    ? invoke<AppSettings>("get_settings")
    : browser.getBrowserSettings();
}

export function updateSettings(
  settings: AppSettings,
): Promise<UpdateSettingsResponse> {
  return isTauriRuntime()
    ? invoke<UpdateSettingsResponse>("update_settings", { settings })
    : browser.updateBrowserSettings(settings);
}

export function getShortcutStatus(): Promise<ShortcutStatus> {
  return isTauriRuntime()
    ? invoke<ShortcutStatus>("get_shortcut_status")
    : browser.getBrowserShortcutStatus();
}

export function showQuickSearch(): Promise<void> {
  return isTauriRuntime()
    ? invoke<void>("show_quick_search")
    : browser.showBrowserQuickSearch();
}

export function hideQuickSearch(): Promise<void> {
  return isTauriRuntime()
    ? invoke<void>("hide_quick_search")
    : browser.hideBrowserQuickSearch();
}

export function openNotePreview(noteId: string): Promise<void> {
  return isTauriRuntime()
    ? invoke<void>("open_note_preview", { noteId })
    : browser.openBrowserNotePreview(noteId);
}

export function openQuickNote(): Promise<void> {
  return isTauriRuntime()
    ? invoke<void>("open_quick_note")
    : browser.openBrowserQuickNote();
}

export function hideQuickNote(): Promise<void> {
  return isTauriRuntime()
    ? invoke<void>("hide_quick_note")
    : browser.hideBrowserQuickNote();
}

export function editNoteInMain(noteId: string): Promise<void> {
  return isTauriRuntime()
    ? invoke<void>("edit_note_in_main", { noteId })
    : browser.editBrowserNoteInMain(noteId);
}

export function hideNotePreview(): Promise<void> {
  return isTauriRuntime()
    ? invoke<void>("hide_note_preview")
    : browser.hideBrowserNotePreview();
}
