export type ThemePreference = "system" | "light" | "dark";
export type CloseBehavior = "tray" | "quit";
export type SearchPositionMode = "center" | "remembered";

export type WindowPosition = {
  x: number;
  y: number;
};

export type AppSettings = {
  shortcut: string;
  theme: ThemePreference;
  closeBehavior: CloseBehavior;
  searchPositionMode: SearchPositionMode;
  searchWindowPosition: WindowPosition | null;
};

export type ShortcutStatus = {
  configured: string;
  registered: boolean;
  error: string | null;
};

export type UpdateSettingsResponse = {
  settings: AppSettings;
  shortcutStatus: ShortcutStatus;
};

export const DEFAULT_SETTINGS: AppSettings = {
  shortcut: "Ctrl+Alt+Space",
  theme: "system",
  closeBehavior: "tray",
  searchPositionMode: "center",
  searchWindowPosition: null,
};

export const DEFAULT_SHORTCUT = DEFAULT_SETTINGS.shortcut;
