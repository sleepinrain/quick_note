import { getCurrentWindow } from "@tauri-apps/api/window";

export type WindowKind =
  | "main"
  | "quick-search"
  | "note-preview"
  | "quick-note";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in window
  );
}

export function getWindowKind(): WindowKind {
  if (isTauriRuntime()) {
    const label = getCurrentWindow().label;

    if (
      label === "quick-search" ||
      label === "note-preview" ||
      label === "quick-note"
    ) {
      return label;
    }

    return "main";
  }

  if (typeof window === "undefined") {
    return "main";
  }

  const requestedWindow = new URLSearchParams(window.location.search).get(
    "window",
  );

  if (
    requestedWindow === "quick-search" ||
    requestedWindow === "note-preview" ||
    requestedWindow === "quick-note"
  ) {
    return requestedWindow;
  }

  return "main";
}

/**
 * Browser preview mode passes the note to show through the URL. Tauri windows
 * receive the same information through desktop events instead.
 */
export function getInitialNoteId(): string | null {
  if (isTauriRuntime() || typeof window === "undefined") {
    return null;
  }

  const params = new URLSearchParams(window.location.search);

  return params.get("editNote") ?? params.get("noteId");
}

export function clearInitialNoteId(): void {
  if (isTauriRuntime() || typeof window === "undefined") {
    return;
  }

  const url = new URL(window.location.href);

  if (!url.searchParams.has("editNote") && !url.searchParams.has("noteId")) {
    return;
  }

  url.searchParams.delete("editNote");
  url.searchParams.delete("noteId");
  window.history.replaceState(null, "", url.toString());
}
