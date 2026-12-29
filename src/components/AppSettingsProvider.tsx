import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSettings, getShortcutStatus } from "../desktop/commands";
import { useAppEvent } from "../desktop/events";
import { isTauriRuntime } from "../platform/runtime";
import { useAppTheme } from "../settings/useAppTheme";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type ShortcutStatus,
  type UpdateSettingsResponse,
} from "../types/settings";

export type AppSettingsContextValue = {
  /** Latest known settings (defaults until the first successful load). */
  settings: AppSettings;
  shortcutStatus: ShortcutStatus | null;
  settingsLoaded: boolean;
  settingsError: string | null;
  /** True inside the Tauri desktop app, false in browser preview mode. */
  isDesktop: boolean;
  /** Merge an `updateSettings` response into the shared state immediately. */
  applySettingsResponse: (response: UpdateSettingsResponse) => void;
  reloadSettings: () => void;
};

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

/** Normalise thrown values (Error, string or unknown) into readable text. */
export function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  return "Something went wrong. Please try again.";
}

type AppSettingsProviderProps = {
  children: ReactNode;
};

const STARTUP_LOAD_ATTEMPTS = 10;
const STARTUP_LOAD_RETRY_MS = 200;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Load settings and shortcut status after startup.
 *
 * Tauri creates the webviews before the Rust setup hook has necessarily
 * finished registering the global shortcut. The first status read can
 * therefore be empty (error=null, registered=false) or fail while the backend
 * state is still being installed. In the desktop app we retry briefly until
 * the registration attempt has settled; without this a startup shortcut
 * conflict would stay invisible until the window was reloaded.
 */
async function loadInitialSettings(
  isDesktop: boolean,
  isCancelled: () => boolean,
): Promise<{ settings: AppSettings; status: ShortcutStatus | null }> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt < STARTUP_LOAD_ATTEMPTS; attempt += 1) {
    if (isCancelled()) {
      throw new Error("Settings load cancelled");
    }

    try {
      const settings = await getSettings();
      let status: ShortcutStatus | null = null;

      try {
        status = await getShortcutStatus();
      } catch (error) {
        console.error("Failed to read shortcut status", error);
      }

      if (isCancelled()) {
        throw new Error("Settings load cancelled");
      }

      const registrationPending =
        isDesktop &&
        settings.shortcut !== "" &&
        status !== null &&
        !status.registered &&
        !status.error;
      const statusMissing = isDesktop && status === null;

      if ((registrationPending || statusMissing) && attempt < STARTUP_LOAD_ATTEMPTS - 1) {
        await wait(STARTUP_LOAD_RETRY_MS);
        continue;
      }

      return { settings, status };
    } catch (error) {
      if (isCancelled()) {
        throw error;
      }

      lastError = error;

      if (attempt < STARTUP_LOAD_ATTEMPTS - 1) {
        await wait(STARTUP_LOAD_RETRY_MS);
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Settings could not be loaded");
}

/**
 * Loads settings once per window, applies the theme, keeps every open window
 * in sync through the `settings-changed` event and exposes the shortcut status
 * used by the header warning and the settings panel.
 */
export function AppSettingsProvider({ children }: AppSettingsProviderProps) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [shortcutStatus, setShortcutStatus] = useState<ShortcutStatus | null>(
    null,
  );
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const externalUpdateRef = useRef(0);
  const isDesktop = useMemo(() => isTauriRuntime(), []);

  // Theme is applied in a layout effect inside the hook, so all three theme
  // values (including "system") take effect before paint.
  useAppTheme(settings.theme);

  useEffect(() => {
    let cancelled = false;
    const updateVersionAtStart = externalUpdateRef.current;

    loadInitialSettings(isDesktop, () => cancelled)
      .then(({ settings: loadedSettings, status: loadedStatus }) => {
        if (cancelled) {
          return;
        }

        // A settings-changed event or an update response may have arrived
        // while we were loading; in that case the newer value wins.
        if (externalUpdateRef.current === updateVersionAtStart) {
          setSettings(loadedSettings);
        }

        if (loadedStatus) {
          setShortcutStatus(loadedStatus);
        }

        setSettingsLoaded(true);
        setSettingsError(null);
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }

        console.error("Failed to load settings", error);
        setSettingsError(toErrorMessage(error));
        setSettingsLoaded(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken, isDesktop]);

  useAppEvent("settings-changed", (nextSettings) => {
    if (!nextSettings) {
      return;
    }

    externalUpdateRef.current += 1;
    setSettings(nextSettings);
    setSettingsLoaded(true);
    setSettingsError(null);
  });

  const applySettingsResponse = useCallback(
    (response: UpdateSettingsResponse) => {
      externalUpdateRef.current += 1;
      setSettings(response.settings);
      setShortcutStatus(response.shortcutStatus);
      setSettingsLoaded(true);
      setSettingsError(null);
    },
    [],
  );

  const reloadSettings = useCallback(() => {
    setSettingsError(null);
    setSettingsLoaded(false);
    setReloadToken((token) => token + 1);
  }, []);

  const value = useMemo<AppSettingsContextValue>(
    () => ({
      settings,
      shortcutStatus,
      settingsLoaded,
      settingsError,
      isDesktop,
      applySettingsResponse,
      reloadSettings,
    }),
    [
      settings,
      shortcutStatus,
      settingsLoaded,
      settingsError,
      isDesktop,
      applySettingsResponse,
      reloadSettings,
    ],
  );

  return (
    <AppSettingsContext.Provider value={value}>
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings(): AppSettingsContextValue {
  const context = useContext(AppSettingsContext);

  if (!context) {
    throw new Error("useAppSettings must be used within AppSettingsProvider");
  }

  return context;
}
