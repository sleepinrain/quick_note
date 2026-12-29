import { Fragment, useEffect, useRef, useState } from "react";
import {
  DEFAULT_SHORTCUT,
  type ShortcutStatus,
} from "../types/settings";
import {
  eventHasModifier,
  formatShortcut,
  isModifierOnlyEvent,
  normalizeShortcut,
  shortcutFromKeyboardEvent,
  shortcutToParts,
} from "../settings/shortcut";
import { AlertIcon } from "./icons";

type ShortcutSectionProps = {
  shortcut: string;
  status: ShortcutStatus | null;
  /** Shortcut the user just tried to save, kept for a helpful error message. */
  attemptedShortcut: string | null;
  isDesktop: boolean;
  disabled: boolean;
  onShortcutChange: (shortcut: string) => void;
  onRecordingChange: (recording: boolean) => void;
};

type BadgeTone = "success" | "error" | "warning" | "neutral";

function getShortcutBadge(
  shortcut: string,
  status: ShortcutStatus | null,
  isDesktop: boolean,
): { tone: BadgeTone; label: string } {
  if (status?.error?.trim()) {
    return { tone: "error", label: "Registration failed" };
  }

  if (!shortcut) {
    return { tone: "neutral", label: "Disabled" };
  }

  if (!isDesktop) {
    return { tone: "neutral", label: "Desktop only" };
  }

  if (!status) {
    return { tone: "neutral", label: "Checking…" };
  }

  // A shortcut change is still in flight; the status belongs to the old one.
  if (normalizeShortcut(status.configured) !== normalizeShortcut(shortcut)) {
    return { tone: "neutral", label: "Checking…" };
  }

  return status.registered
    ? { tone: "success", label: "Active" }
    : { tone: "warning", label: "Not registered" };
}

/**
 * Global shortcut section of the settings dialog: live recording, reset and
 * disable controls, registration status and readable error reporting.
 */
export function ShortcutSection({
  shortcut,
  status,
  attemptedShortcut,
  isDesktop,
  disabled,
  onShortcutChange,
  onRecordingChange,
}: ShortcutSectionProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const recorderRef = useRef<HTMLDivElement>(null);
  const recordingRef = useRef(false);
  const onShortcutChangeRef = useRef(onShortcutChange);
  const onRecordingChangeRef = useRef(onRecordingChange);

  useEffect(() => {
    onShortcutChangeRef.current = onShortcutChange;
    onRecordingChangeRef.current = onRecordingChange;
  });

  function setRecording(next: boolean) {
    if (recordingRef.current === next) {
      return;
    }

    recordingRef.current = next;
    onRecordingChangeRef.current(next);
    setIsRecording(next);
  }

  function beginRecording() {
    if (disabled) {
      return;
    }

    setHint(null);
    setRecording(true);
  }

  function stopRecording() {
    setRecording(false);
  }

  // While recording, capture every key before it reaches the dialog or page.
  useEffect(() => {
    if (!isRecording) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (!recordingRef.current) {
        return;
      }

      // Escape cancels recording and must not close the settings dialog.
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setHint(null);
        setRecording(false);
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (isModifierOnlyEvent({ key: event.key, code: event.code })) {
        return;
      }

      const captured = shortcutFromKeyboardEvent({
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey,
      });

      if (!captured) {
        setHint(
          eventHasModifier(event)
            ? "That key can't be used. Try a letter, number, F-key, Space, Enter, Tab, arrow or punctuation key."
            : "Hold Ctrl, Alt, Shift or Super and press a key.",
        );
        return;
      }

      event.stopImmediatePropagation();
      setHint(null);
      setRecording(false);
      onShortcutChangeRef.current(captured);
    }

    // Clicking a control outside the recorder cancels listening instead of
    // recording that control's keyboard interaction.
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;

      if (target instanceof Node && recorderRef.current?.contains(target)) {
        return;
      }

      setHint(null);
      setRecording(false);
    }

    function handleWindowBlur() {
      // Alt+Tab or a click on another app abandons the recording cleanly.
      setHint(null);
      setRecording(false);
    }

    window.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("blur", handleWindowBlur);
    const recorder = recorderRef.current;

    recorder?.focus({ preventScroll: true });

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [isRecording]);

  // Leaving the dialog while listening must not leave the parent thinking a
  // recording is still active.
  useEffect(() => {
    return () => {
      if (recordingRef.current) {
        recordingRef.current = false;
        onRecordingChangeRef.current(false);
      }
    };
  }, []);

  const formattedShortcut = formatShortcut(shortcut);
  const displayParts = shortcutToParts(shortcut);
  const badge = getShortcutBadge(shortcut, status, isDesktop);
  const errorMessage = status?.error?.trim() ?? "";
  const attemptedFormatted =
    attemptedShortcut !== null ? formatShortcut(attemptedShortcut) : "";
  const attemptedChanged =
    attemptedShortcut !== null &&
    normalizeShortcut(attemptedShortcut) !== normalizeShortcut(shortcut);
  const isDefaultShortcut =
    normalizeShortcut(shortcut) === normalizeShortcut(DEFAULT_SHORTCUT);

  let keptNote = "";

  if (attemptedChanged) {
    if (attemptedShortcut) {
      keptNote = shortcut
        ? `Kept ${formattedShortcut}. `
        : "Kept the shortcut disabled. ";
    } else {
      keptNote = "The shortcut was kept. ";
    }
  }

  const canReset = !disabled && !isRecording && (!isDefaultShortcut || Boolean(errorMessage));

  return (
    <section
      className="settings-section"
      aria-labelledby="shortcut-section-title"
    >
      <div className="settings-section-head">
        <div>
          <h3 className="settings-section-title" id="shortcut-section-title">
            Global shortcut
          </h3>
          <p className="settings-help">
            Summon Quick Search without leaving the app you are in.
          </p>
        </div>
        <span
          className={`status-badge ${badge.tone}`}
          data-testid="shortcut-status"
          data-shortcut-state={badge.tone}
        >
          <span className="status-badge-dot" aria-hidden="true" />
          {badge.label}
        </span>
      </div>

      <div
        className={`shortcut-recorder${isRecording ? " recording" : ""}`}
        role="group"
        aria-label="Shortcut recorder"
        data-testid="shortcut-recorder"
        ref={recorderRef}
        tabIndex={-1}
      >
        <div
          className="shortcut-display"
          data-testid="current-shortcut"
          aria-live="polite"
        >
          {isRecording ? (
            <span className="shortcut-listening">
              <span className="recording-dot" aria-hidden="true" />
              Listening for keys…
            </span>
          ) : displayParts.length > 0 ? (
            <span className="shortcut-value">
              {displayParts.map((part, index) => (
                <Fragment key={`${part}-${index}`}>
                  {index > 0 ? (
                    <span className="shortcut-plus"> + </span>
                  ) : null}
                  <kbd className="shortcut-key">{part}</kbd>
                </Fragment>
              ))}
            </span>
          ) : (
            <span className="shortcut-placeholder">Not set</span>
          )}
        </div>

        <div className="shortcut-actions">
          <button
            type="button"
            className="secondary-button small"
            onClick={() => {
              if (isRecording) {
                setHint(null);
                stopRecording();
              } else {
                beginRecording();
              }
            }}
            disabled={disabled}
            aria-pressed={isRecording}
            data-testid="record-shortcut"
          >
            {isRecording ? "Cancel recording" : "Record shortcut"}
          </button>
          <button
            type="button"
            className="ghost-button small"
            onClick={() => {
              setHint(null);
              onShortcutChange(DEFAULT_SHORTCUT);
            }}
            disabled={!canReset}
            data-testid="reset-shortcut"
          >
            Reset to default
          </button>
          <button
            type="button"
            className="ghost-button small"
            onClick={() => {
              setHint(null);
              onShortcutChange("");
            }}
            disabled={disabled || isRecording || shortcut === ""}
            data-testid="disable-shortcut"
          >
            Disable
          </button>
        </div>
      </div>

      {isRecording ? (
        <p className="shortcut-hint" role="status" data-testid="shortcut-recording-hint">
          Press a key combination with Ctrl, Alt, Shift or Super. Press Esc to
          cancel.
        </p>
      ) : null}

      {hint ? (
        <p
          className="shortcut-hint shortcut-hint-warning"
          role="status"
          data-testid="shortcut-input-hint"
        >
          {hint}
        </p>
      ) : null}

      {errorMessage ? (
        <div
          className="alert alert-error shortcut-error"
          role="alert"
          data-testid="shortcut-error"
        >
          <AlertIcon size={17} />
          <div className="alert-body">
            <p className="alert-title">
              {attemptedShortcut !== null
                ? attemptedShortcut
                  ? `Couldn't register ${attemptedFormatted}.`
                  : "Couldn't disable the shortcut."
                : "The global shortcut isn't registered."}
            </p>
            <p className="alert-text">{errorMessage}</p>
            <p className="alert-text subtle">
              {keptNote}
              Try another combination, or disable the shortcut and open Quick
              Search from the tray.
            </p>
          </div>
        </div>
      ) : (
        <p
          className="shortcut-summary"
          data-testid="shortcut-summary"
        >
          {shortcut ? (
            isDesktop ? (
              status?.registered &&
              normalizeShortcut(status.configured) ===
                normalizeShortcut(shortcut) ? (
                <>
                  Ready. Press <strong>{formattedShortcut}</strong> anywhere to
                  open Quick Search.
                </>
              ) : (
                <>
                  When registered, <strong>{formattedShortcut}</strong> opens
                  Quick Search from anywhere.
                </>
              )
            ) : (
              <>
                Saved for the desktop app. Global shortcuts are not registered
                in the browser preview.
              </>
            )
          ) : (
            <>
              No shortcut is set. Open Quick Search from the header button or,
              on desktop, from the tray.
            </>
          )}
        </p>
      )}
    </section>
  );
}
