import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type CloseBehavior,
  type SearchPositionMode,
  type ShortcutStatus,
  type ThemePreference,
  type UpdateSettingsResponse,
  type WindowPosition,
} from "../types/settings";
import { broadcastBrowserEvent } from "./browserEvents";

/**
 * Browser preview implementations of the desktop settings/window commands.
 * They keep the same contract as the Tauri commands so the UI does not need to
 * know which runtime it runs in.
 */
const SETTINGS_STORAGE_KEY = "quick-note.settings.v1";

export const MAIN_WINDOW_NAME = "quick-note-main";
export const QUICK_SEARCH_WINDOW_NAME = "quick-note-quick-search";
export const NOTE_PREVIEW_WINDOW_NAME = "quick-note-preview";
export const QUICK_NOTE_WINDOW_NAME = "quick-note-capture";

const QUICK_SEARCH_WIDTH = 560;
const QUICK_SEARCH_HEIGHT = 420;
const PREVIEW_WIDTH = 660;
const PREVIEW_HEIGHT = 720;
const MAIN_WIDTH = 1200;
const MAIN_HEIGHT = 760;
const QUICK_NOTE_WIDTH = 640;
const QUICK_NOTE_HEIGHT = 480;

let quickSearchPopup: Window | null = null;

const THEMES: ThemePreference[] = ["system", "light", "dark"];
const CLOSE_BEHAVIORS: CloseBehavior[] = ["tray", "quit"];
const POSITION_MODES: SearchPositionMode[] = ["center", "remembered"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parsePosition(value: unknown): WindowPosition | null {
  if (!isRecord(value)) {
    return null;
  }

  const { x, y } = value;

  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return null;
  }

  return { x: Math.round(x), y: Math.round(y) };
}

export function normalizeBrowserSettings(value: unknown): AppSettings {
  const source = isRecord(value) ? value : {};
  const shortcut =
    typeof source.shortcut === "string"
      ? source.shortcut.trim()
      : DEFAULT_SETTINGS.shortcut;
  const theme = THEMES.includes(source.theme as ThemePreference)
    ? (source.theme as ThemePreference)
    : DEFAULT_SETTINGS.theme;
  const closeBehavior = CLOSE_BEHAVIORS.includes(
    source.closeBehavior as CloseBehavior,
  )
    ? (source.closeBehavior as CloseBehavior)
    : DEFAULT_SETTINGS.closeBehavior;
  const searchPositionMode = POSITION_MODES.includes(
    source.searchPositionMode as SearchPositionMode,
  )
    ? (source.searchPositionMode as SearchPositionMode)
    : DEFAULT_SETTINGS.searchPositionMode;

  return {
    shortcut,
    theme,
    closeBehavior,
    searchPositionMode,
    searchWindowPosition: parsePosition(source.searchWindowPosition),
  };
}

export function readBrowserSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);

    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }

    return normalizeBrowserSettings(JSON.parse(raw));
  } catch (error) {
    console.error("Failed to read browser settings", error);
    return { ...DEFAULT_SETTINGS };
  }
}

function writeBrowserSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error("Failed to save browser settings", error);
    throw new Error("Browser storage is unavailable or full");
  }
}

export async function getBrowserSettings(): Promise<AppSettings> {
  return readBrowserSettings();
}

export async function getBrowserShortcutStatus(): Promise<ShortcutStatus> {
  return {
    configured: readBrowserSettings().shortcut,
    registered: false,
    error: null,
  };
}

export async function updateBrowserSettings(
  settings: AppSettings,
): Promise<UpdateSettingsResponse> {
  const current = readBrowserSettings();
  const next = normalizeBrowserSettings({
    ...settings,
    searchWindowPosition: current.searchWindowPosition,
  });

  writeBrowserSettings(next);
  broadcastBrowserEvent("settings-changed", next);

  return {
    settings: next,
    shortcutStatus: {
      configured: next.shortcut,
      registered: false,
      error: null,
    },
  };
}

function appUrl(params: Record<string, string>): string {
  const url = new URL("/", window.location.origin);

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  return url.toString();
}

function centeredPosition(width: number, height: number): WindowPosition {
  const screen = window.screen as Screen & {
    availLeft?: number;
    availTop?: number;
  };
  const availLeft = screen.availLeft ?? 0;
  const availTop = screen.availTop ?? 0;
  const availWidth = screen.availWidth || width;
  const availHeight = screen.availHeight || height;

  return {
    x: Math.round(availLeft + Math.max(0, (availWidth - width) / 2)),
    y: Math.round(availTop + Math.max(0, (availHeight - height) / 2)),
  };
}

function clampPosition(
  position: WindowPosition,
  width: number,
  height: number,
): WindowPosition {
  const screen = window.screen as Screen & {
    availLeft?: number;
    availTop?: number;
  };
  const minX = screen.availLeft ?? 0;
  const minY = screen.availTop ?? 0;
  const maxX = Math.max(minX, minX + (screen.availWidth || width) - width);
  const maxY = Math.max(minY, minY + (screen.availHeight || height) - height);

  return {
    x: Math.min(Math.max(minX, position.x), maxX),
    y: Math.min(Math.max(minY, position.y), maxY),
  };
}

function popupFeatures(
  width: number,
  height: number,
  position: WindowPosition,
  resizable = false,
): string {
  return [
    "popup=yes",
    `width=${width}`,
    `height=${height}`,
    `left=${position.x}`,
    `top=${position.y}`,
    `resizable=${resizable ? "yes" : "no"}`,
    "scrollbars=no",
  ].join(",");
}

function openPopup(
  url: string,
  name: string,
  width: number,
  height: number,
  position: WindowPosition,
): Window {
  const popup = window.open(url, name, popupFeatures(width, height, position));

  if (!popup) {
    throw new Error(
      "The browser blocked the popup window. Allow popups for this site and try again.",
    );
  }

  popup.focus();

  return popup;
}

function quickSearchPosition(settings: AppSettings): WindowPosition {
  if (
    settings.searchPositionMode === "remembered" &&
    settings.searchWindowPosition
  ) {
    return clampPosition(
      settings.searchWindowPosition,
      QUICK_SEARCH_WIDTH,
      QUICK_SEARCH_HEIGHT,
    );
  }

  return centeredPosition(QUICK_SEARCH_WIDTH, QUICK_SEARCH_HEIGHT);
}

export async function showBrowserQuickSearch(): Promise<void> {
  const settings = readBrowserSettings();
  const position = quickSearchPosition(settings);

  // The desktop app keeps the hidden quick-search window alive, so summoning
  // it again only focuses it. A named window.open(url, name) would navigate
  // (and reload) an existing popup, losing the query; focus the stored handle
  // instead and only create a new popup when the previous one was closed.
  if (!quickSearchPopup || quickSearchPopup.closed) {
    quickSearchPopup = openPopup(
      appUrl({ window: "quick-search" }),
      QUICK_SEARCH_WINDOW_NAME,
      QUICK_SEARCH_WIDTH,
      QUICK_SEARCH_HEIGHT,
      position,
    );
  } else {
    quickSearchPopup.focus();
  }

  // If the named popup was already open, it is focused instead of reloaded;
  // tell it to focus the input once the browser has activated it.
  window.setTimeout(() => {
    broadcastBrowserEvent("focus-search-input", null);
  }, 120);
}

export async function hideBrowserQuickSearch(): Promise<void> {
  window.close();
}

export async function openBrowserQuickNote(): Promise<void> {
  const position = centeredPosition(QUICK_NOTE_WIDTH, QUICK_NOTE_HEIGHT);
  const features = popupFeatures(
    QUICK_NOTE_WIDTH,
    QUICK_NOTE_HEIGHT,
    position,
    true,
  );

  // A named popup is reused across quick-search popups (each search popup
  // closes itself after opening this window). Opening an empty URL returns the
  // existing window without navigating it; only a newly created blank popup
  // gets pointed at the quick-note app route.
  const popup = window.open("", QUICK_NOTE_WINDOW_NAME, features);

  if (!popup) {
    throw new Error(
      "The browser blocked the popup window. Allow popups for this site and try again.",
    );
  }

  let created = false;

  try {
    created = popup.location.href === "about:blank";
  } catch {
    created = false;
  }

  if (created) {
    popup.location.href = appUrl({ window: "quick-note" });
    popup.focus();

    if (window.opener) {
      window.setTimeout(() => window.close(), 0);
    }
    return;
  }

  popup.focus();

  // An existing editor gets a fresh blank session through the same event the
  // Tauri command emits. Send it while this popup is still alive, then leave a
  // short window for BroadcastChannel delivery before closing Quick Search.
  broadcastBrowserEvent("new-quick-note", null);

  if (window.opener) {
    window.setTimeout(() => window.close(), 150);
  }
}

export async function hideBrowserQuickNote(): Promise<void> {
  window.close();
}

export async function openBrowserNotePreview(noteId: string): Promise<void> {
  const position = centeredPosition(PREVIEW_WIDTH, PREVIEW_HEIGHT);

  openPopup(
    appUrl({ window: "note-preview", noteId }),
    NOTE_PREVIEW_WINDOW_NAME,
    PREVIEW_WIDTH,
    PREVIEW_HEIGHT,
    position,
  );

  // Covers the case where the existing preview window was refreshed without
  // navigating (same note id): the event still selects the requested note.
  window.setTimeout(() => {
    broadcastBrowserEvent("open-preview", { noteId });
  }, 120);

  // Mirror the Tauri command, which hides the quick search window while a
  // preview is open. Only script-opened popups can close themselves.
  if (window.opener) {
    window.setTimeout(() => window.close(), 0);
  }
}

export async function editBrowserNoteInMain(noteId: string): Promise<void> {
  openPopup(
    appUrl({ window: "main", editNote: noteId }),
    MAIN_WINDOW_NAME,
    MAIN_WIDTH,
    MAIN_HEIGHT,
    centeredPosition(MAIN_WIDTH, MAIN_HEIGHT),
  );

  // If the main window is already open, the browser focuses it instead of
  // reloading the URL. The event makes the already loaded main window select
  // the requested note; a freshly loaded main window also reads ?editNote=.
  window.setTimeout(() => {
    broadcastBrowserEvent("edit-note", { noteId });
  }, 120);
}

export async function hideBrowserNotePreview(): Promise<void> {
  window.close();
}
