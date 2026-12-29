import {
  hideNotePreview,
  hideQuickSearch,
  openNotePreview,
  showQuickSearch,
} from "../desktop/commands";

/**
 * Compatibility wrappers around the desktop commands. Window visibility is
 * owned by the Rust backend so position, focus events, and the "close to tray"
 * rules stay consistent no matter which window triggered the change.
 */
export function showQuickSearchWindow(): Promise<void> {
  return showQuickSearch();
}

export function hideCurrentWindow(): Promise<void> {
  return hideQuickSearch();
}

export function hideQuickSearchWindow(): Promise<void> {
  return hideQuickSearch();
}

export function showNotePreview(noteId: string): Promise<void> {
  return openNotePreview(noteId);
}

export function hideNotePreviewWindow(): Promise<void> {
  return hideNotePreview();
}
