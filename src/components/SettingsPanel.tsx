import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { updateSettings } from "../desktop/commands";
import type {
  AppSettings,
  CloseBehavior,
  SearchPositionMode,
  ThemePreference,
} from "../types/settings";
import { toErrorMessage, useAppSettings } from "./AppSettingsProvider";
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  InfoIcon,
} from "./icons";
import { ShortcutSection } from "./ShortcutSection";

type SettingsPanelProps = {
  onClose: () => void;
};

type SaveState = "idle" | "saving" | "saved" | "error";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Modal settings dialog opened from the main window.
 *
 * Every change is persisted immediately through `updateSettings`. Saves are
 * queued so fast successive changes (e.g. clicking through themes) are applied
 * in order and only the newest response updates the visible form. A shortcut
 * registration conflict comes back as `shortcutStatus.error` plus the retained
 * old shortcut in `settings`; the form is reset to that retained value and the
 * error is explained in the shortcut section.
 */
export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const {
    settings,
    shortcutStatus,
    settingsLoaded,
    settingsError,
    isDesktop,
    applySettingsResponse,
    reloadSettings,
  } = useAppSettings();

  const [form, setForm] = useState<AppSettings>(settings);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [attemptedShortcut, setAttemptedShortcut] = useState<string | null>(
    null,
  );

  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const formRef = useRef(settings);
  const confirmedRef = useRef(settings);
  const settingsRef = useRef(settings);
  const isRecordingRef = useRef(false);
  const pendingSavesRef = useRef(0);
  const saveSequenceRef = useRef(0);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Keep the latest context settings available to callbacks without making
  // them depend on every render.
  useEffect(() => {
    settingsRef.current = settings;

    // While our own saves are in flight the optimistic form is authoritative;
    // while recording we must not overwrite an in-progress shortcut capture.
    if (pendingSavesRef.current > 0 || isRecordingRef.current) {
      return;
    }

    formRef.current = settings;
    confirmedRef.current = settings;
    setForm(settings);
  }, [settings]);

  // Initial focus, scroll lock and focus restoration.
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    dialog?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;

      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, []);

  // Escape closes the dialog unless the shortcut recorder consumed the key.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }

      if (isRecordingRef.current) {
        return;
      }

      event.preventDefault();
      onCloseRef.current();
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const runSave = useCallback(
    (
      nextSettings: AppSettings,
      options?: { shortcutAttempt?: string },
    ): Promise<void> => {
      formRef.current = nextSettings;
      setForm(nextSettings);

      if (options?.shortcutAttempt !== undefined) {
        setAttemptedShortcut(options.shortcutAttempt);
      }

      pendingSavesRef.current += 1;
      setSaveState("saving");
      setSaveError(null);

      const requestId = ++saveSequenceRef.current;
      const task = saveQueueRef.current.then(async () => {
        try {
          const response = await updateSettings(nextSettings);

          applySettingsResponse(response);
          confirmedRef.current = response.settings;

          if (requestId === saveSequenceRef.current) {
            if (!isRecordingRef.current) {
              formRef.current = response.settings;
              setForm(response.settings);
            }

            // A shortcut conflict is reported through shortcutStatus.error;
            // the settings were still persisted (with the old shortcut kept).
            setSaveState("saved");
            setSaveError(null);

            if (
              options?.shortcutAttempt !== undefined &&
              !response.shortcutStatus.error
            ) {
              setAttemptedShortcut(null);
            }
          }
        } catch (error) {
          if (requestId === saveSequenceRef.current) {
            setSaveState("error");
            setSaveError(toErrorMessage(error));

            if (!isRecordingRef.current) {
              formRef.current = confirmedRef.current;
              setForm(confirmedRef.current);
            }
          }
        } finally {
          pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
        }
      });

      saveQueueRef.current = task;
      return task;
    },
    [applySettingsResponse],
  );

  function handleRecordingChange(recording: boolean) {
    isRecordingRef.current = recording;

    // If external settings changed while we were listening, catch up now that
    // it is safe to touch the form again — unless queued saves are pending.
    if (!recording && pendingSavesRef.current === 0) {
      const latest = settingsRef.current;

      formRef.current = latest;
      confirmedRef.current = latest;
      setForm(latest);
    }
  }

  function handleShortcutChange(nextShortcut: string) {
    if (!settingsLoaded || settingsError) {
      return;
    }

    void runSave(
      { ...formRef.current, shortcut: nextShortcut },
      { shortcutAttempt: nextShortcut },
    );
  }

  function handleThemeChange(theme: ThemePreference) {
    if (!settingsLoaded || settingsError) {
      return;
    }

    void runSave({ ...formRef.current, theme });
  }

  function handleCloseBehaviorChange(closeBehavior: CloseBehavior) {
    if (!settingsLoaded || settingsError) {
      return;
    }

    void runSave({ ...formRef.current, closeBehavior });
  }

  function handleSearchPositionChange(searchPositionMode: SearchPositionMode) {
    if (!settingsLoaded || settingsError) {
      return;
    }

    void runSave({ ...formRef.current, searchPositionMode });
  }

  function handleOverlayMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      // Prevent the browser's default mousedown focus shift so focus lands
      // back on the Settings button after the dialog unmounts.
      event.preventDefault();
      onCloseRef.current();
    }
  }

  function handleDialogKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") {
      return;
    }

    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((element) => element.getClientRects().length > 0);

    if (focusable.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (!dialog.contains(active) || active === dialog) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const controlsEnabled = settingsLoaded && !settingsError;
  const position = form.searchWindowPosition;
  const closeBehaviorDescription =
    form.closeBehavior === "quit"
      ? "Closing the main window quits Quick Note completely, including the tray icon."
      : "Closing the main window hides it in the system tray. Quick Note keeps running, and the tray icon brings it back.";
  const searchPositionDescription =
    form.searchPositionMode === "remembered"
      ? "Quick Search reopens where you last moved it, falling back to the center if that spot is no longer on screen."
      : "Quick Search opens in the center of the screen every time.";

  const saveStatusContent =
    saveState === "saving" ? (
      <>
        <span className="spinner spinner-small" aria-hidden="true" />
        Saving…
      </>
    ) : saveState === "error" ? (
      <>
        <AlertIcon size={15} />
        Couldn&apos;t save
      </>
    ) : saveState === "saved" ? (
      <>
        <CheckIcon size={15} />
        Saved
      </>
    ) : settingsError ? (
      <>
        <AlertIcon size={15} />
        Settings unavailable
      </>
    ) : (
      <>
        <InfoIcon size={15} />
        Changes save automatically
      </>
    );

  return createPortal(
    <div
      className="modal-overlay"
      data-testid="settings-overlay"
      onMouseDown={handleOverlayMouseDown}
    >
      <div
        ref={dialogRef}
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        aria-describedby="settings-description"
        aria-busy={saveState === "saving"}
        data-testid="settings-dialog"
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <header className="settings-header">
          <div className="settings-header-text">
            <p className="eyebrow">Preferences</p>
            <h2 id="settings-title" className="settings-title">
              Settings
            </h2>
            <p className="settings-subtitle" id="settings-description">
              Shortcuts, appearance and window behavior — saved as you go.
            </p>
          </div>
          <button
            type="button"
            className="icon-button settings-close"
            aria-label="Close settings"
            title="Close settings (Esc)"
            onClick={() => onCloseRef.current()}
            data-testid="settings-close"
          >
            <CloseIcon size={18} />
          </button>
        </header>

        <div className="settings-body">
          {!isDesktop ? (
            <div
              className="settings-callout"
              role="note"
              data-testid="browser-mode-note"
            >
              <InfoIcon size={18} />
              <p>
                <strong>Browser preview.</strong> Global shortcuts and the
                system tray are available only in the desktop app. Everything
                else is saved in this browser.
              </p>
            </div>
          ) : null}

          {saveError ? (
            <div
              className="alert alert-error"
              role="alert"
              data-testid="settings-save-error"
            >
              <AlertIcon size={17} />
              <div className="alert-body">
                <p className="alert-title">Your settings weren&apos;t saved.</p>
                <p className="alert-text">{saveError}</p>
              </div>
            </div>
          ) : null}

          {settingsError ? (
            <div
              className="alert alert-error"
              role="alert"
              data-testid="settings-load-error"
            >
              <AlertIcon size={17} />
              <div className="alert-body">
                <p className="alert-title">Settings couldn&apos;t be loaded.</p>
                <p className="alert-text">{settingsError}</p>
                <div className="alert-actions">
                  <button
                    type="button"
                    className="secondary-button small"
                    onClick={reloadSettings}
                    data-testid="retry-settings"
                  >
                    Try again
                  </button>
                </div>
              </div>
            </div>
          ) : !settingsLoaded ? (
            <div className="settings-loading" role="status">
              <span className="spinner" aria-hidden="true" />
              Loading settings…
            </div>
          ) : (
            <>
              <ShortcutSection
                shortcut={form.shortcut}
                status={shortcutStatus}
                attemptedShortcut={attemptedShortcut}
                isDesktop={isDesktop}
                disabled={!controlsEnabled}
                onShortcutChange={handleShortcutChange}
                onRecordingChange={handleRecordingChange}
              />

              <section
                className="settings-section"
                aria-labelledby="preferences-section-title"
              >
                <div className="settings-section-head">
                  <div>
                    <h3
                      className="settings-section-title"
                      id="preferences-section-title"
                    >
                      Appearance &amp; behavior
                    </h3>
                    <p className="settings-help">
                      These apply to every Quick Note window right away.
                    </p>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-row-text">
                    <label className="setting-label" htmlFor="settings-theme">
                      Theme
                    </label>
                    <p className="setting-description" id="settings-theme-help">
                      Choose Light or Dark, or follow your operating system.
                    </p>
                  </div>
                  <div className="setting-control">
                    <div className="select-wrap">
                      <select
                        id="settings-theme"
                        className="select-input"
                        aria-label="Theme"
                        aria-describedby="settings-theme-help"
                        value={form.theme}
                        disabled={!controlsEnabled}
                        onChange={(event) =>
                          handleThemeChange(
                            event.currentTarget.value as ThemePreference,
                          )
                        }
                        data-testid="settings-theme"
                      >
                        <option value="system">System (follow OS)</option>
                        <option value="light">Light</option>
                        <option value="dark">Dark</option>
                      </select>
                      <ChevronDownIcon
                        size={15}
                        className="select-chevron"
                      />
                    </div>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-row-text">
                    <label
                      className="setting-label"
                      htmlFor="settings-close-behavior"
                    >
                      Close behavior
                    </label>
                    <p
                      className="setting-description"
                      id="settings-close-behavior-help"
                    >
                      {closeBehaviorDescription}
                    </p>
                  </div>
                  <div className="setting-control">
                    <div className="select-wrap">
                      <select
                        id="settings-close-behavior"
                        className="select-input"
                        aria-label="Close behavior"
                        aria-describedby="settings-close-behavior-help"
                        value={form.closeBehavior}
                        disabled={!controlsEnabled}
                        onChange={(event) =>
                          handleCloseBehaviorChange(
                            event.currentTarget.value as CloseBehavior,
                          )
                        }
                        data-testid="settings-close-behavior"
                      >
                        <option value="tray">Hide to system tray</option>
                        <option value="quit">Quit Quick Note</option>
                      </select>
                      <ChevronDownIcon
                        size={15}
                        className="select-chevron"
                      />
                    </div>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-row-text">
                    <label
                      className="setting-label"
                      htmlFor="settings-search-position"
                    >
                      Search bar position
                    </label>
                    <p
                      className="setting-description"
                      id="settings-search-position-help"
                    >
                      {searchPositionDescription}
                    </p>
                  </div>
                  <div className="setting-control">
                    <div className="select-wrap">
                      <select
                        id="settings-search-position"
                        className="select-input"
                        aria-label="Search bar position"
                        aria-describedby="settings-search-position-help"
                        value={form.searchPositionMode}
                        disabled={!controlsEnabled}
                        onChange={(event) =>
                          handleSearchPositionChange(
                            event.currentTarget.value as SearchPositionMode,
                          )
                        }
                        data-testid="settings-search-position"
                      >
                        <option value="center">Center every time</option>
                        <option value="remembered">
                          Remember last position
                        </option>
                      </select>
                      <ChevronDownIcon
                        size={15}
                        className="select-chevron"
                      />
                    </div>
                  </div>
                </div>

                <div className="setting-extra">
                  <p
                    className="position-meta"
                    data-testid="search-position-meta"
                    data-has-position={position ? "true" : "false"}
                  >
                    {position ? (
                      <>
                        <strong>Last position:</strong> {position.x},{" "}
                        {position.y} — used when &ldquo;Remember last
                        position&rdquo; is selected.
                      </>
                    ) : (
                      <>
                        <strong>Last position:</strong> not recorded yet —
                        Quick Search opens centered until you move it.
                      </>
                    )}
                  </p>
                  <p className="setting-footnote">
                    Tracked automatically by the desktop app as you move the
                    Quick Search window; nothing to reset here.
                  </p>
                </div>
              </section>
            </>
          )}
        </div>

        <footer className="settings-footer">
          <div
            className={`settings-save-status${
              saveState === "error" || settingsError
                ? " is-error"
                : saveState === "saved"
                  ? " is-saved"
                  : ""
            }`}
            role="status"
            aria-live="polite"
            data-testid="settings-save-status"
            data-save-state={saveState}
          >
            {saveStatusContent}
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={() => onCloseRef.current()}
            data-testid="settings-done"
          >
            Done
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
