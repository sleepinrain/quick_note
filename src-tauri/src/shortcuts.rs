//! Global shortcut validation, registration and failure recovery.
//!
//! Only one shortcut is registered at a time. The plugin-level handler in
//! `lib.rs` reacts to any registered shortcut, so changing the shortcut is just
//! "unregister the old one, register the new one" plus bookkeeping in
//! [`AppState`].
//!
//! Failure policy (see the team contract):
//! * An invalid or conflicting shortcut never panics and never blocks saving
//!   the remaining settings.
//! * The previous shortcut is kept and re-registered when possible; the
//!   returned status describes what is actually active afterwards.
//! * An empty string disables the shortcut and is never an error.

use std::str::FromStr;

use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

use crate::settings::{AppSettings, ShortcutStatus, UpdateSettingsResponse};
use crate::state::AppState;

/// Parses and validates a shortcut string coming from the frontend or disk.
///
/// * `Ok(None)` – empty input, meaning "shortcut disabled".
/// * `Ok(Some(shortcut))` – a valid combination with at least one modifier.
/// * `Err(message)` – a human readable validation error.
///
/// Requiring a modifier prevents a global hotkey from hijacking normal typing
/// (for example a bare `Space` would swallow every space in every application).
pub fn parse_shortcut(input: &str) -> Result<Option<Shortcut>, String> {
    let trimmed = input.trim();

    if trimmed.is_empty() {
        return Ok(None);
    }

    let shortcut = Shortcut::from_str(trimmed)
        .map_err(|error| format!("Invalid shortcut \"{trimmed}\": {error}"))?;

    if shortcut.mods.is_empty() {
        return Err(format!(
            "Invalid shortcut \"{trimmed}\": include at least one modifier (Ctrl, Alt, Shift, or Super) so it does not hijack normal typing"
        ));
    }

    Ok(Some(shortcut))
}

/// Registers `shortcut` with the operating system through the plugin.
fn register_shortcut(app: &AppHandle, shortcut: &str) -> Result<(), String> {
    let trimmed = shortcut.trim();
    let parsed =
        parse_shortcut(trimmed)?.ok_or_else(|| "Cannot register an empty shortcut".to_string())?;

    app.global_shortcut()
        .register(parsed)
        .map_err(|error| format!("Could not register shortcut \"{trimmed}\": {error}"))
}

/// Unregisters `shortcut` from the operating system through the plugin.
fn unregister_shortcut(app: &AppHandle, shortcut: &str) -> Result<(), String> {
    let trimmed = shortcut.trim();
    let parsed = parse_shortcut(trimmed)?
        .ok_or_else(|| "Cannot unregister an empty shortcut".to_string())?;

    app.global_shortcut()
        .unregister(parsed)
        .map_err(|error| format!("Could not unregister shortcut \"{trimmed}\": {error}"))
}

/// Registers the shortcut loaded from disk during application startup.
///
/// A failure only updates [`ShortcutStatus`]; it never stops the app from
/// starting. The tray icon remains available as a fallback entry point.
pub fn register_startup_shortcut(app: &AppHandle, state: &AppState) {
    let settings = state.settings();
    let configured = settings.shortcut.trim().to_string();

    if configured.is_empty() {
        state.set_shortcut_status(ShortcutStatus {
            configured,
            registered: false,
            error: None,
        });
        return;
    }

    let status = match register_shortcut(app, &configured) {
        Ok(()) => ShortcutStatus {
            configured,
            registered: true,
            error: None,
        },
        Err(error) => ShortcutStatus {
            error: Some(format!(
                "{error}. The tray icon and Settings are still available."
            )),
            configured,
            registered: false,
        },
    };

    state.set_shortcut_status(status);
}

/// Attempts to switch the active shortcut to `requested`.
///
/// Returns the status that is actually in effect afterwards. When the new
/// shortcut cannot be registered, the previous shortcut is kept (and restored
/// when it was active before), so `status.configured` is the previous value
/// and `status.error` explains what went wrong.
pub fn apply_shortcut_change(
    app: &AppHandle,
    current: &ShortcutStatus,
    requested: &str,
) -> ShortcutStatus {
    let requested = requested.trim();

    // Empty string = disabled. Disabling never reports an error.
    if requested.is_empty() {
        if current.registered && !current.configured.is_empty() {
            // Best effort: even if the OS refuses to release the hotkey, the
            // user asked for it to be disabled and the setting should stick.
            if let Err(error) = unregister_shortcut(app, &current.configured) {
                eprintln!("{error}");
            }
        }

        return ShortcutStatus {
            configured: String::new(),
            registered: false,
            error: None,
        };
    }

    // Validate before releasing the old shortcut so a typo never leaves the
    // user without a working hotkey.
    if let Err(error) = parse_shortcut(requested) {
        return ShortcutStatus {
            configured: current.configured.clone(),
            registered: current.registered,
            error: Some(error),
        };
    }

    // Same shortcut as the one already active: nothing to do.
    if requested == current.configured && current.registered {
        return ShortcutStatus {
            configured: current.configured.clone(),
            registered: true,
            error: None,
        };
    }

    // Same shortcut as configured but currently inactive (for example the
    // previous registration failed). Retry it so saving Settings can fix it
    // without changing the shortcut string.
    if requested == current.configured {
        return match register_shortcut(app, requested) {
            Ok(()) => ShortcutStatus {
                configured: requested.to_string(),
                registered: true,
                error: None,
            },
            Err(error) => ShortcutStatus {
                configured: requested.to_string(),
                registered: false,
                error: Some(error),
            },
        };
    }

    // A different shortcut was requested. Release the old one first.
    let had_old_registration = current.registered && !current.configured.is_empty();
    if had_old_registration {
        if let Err(error) = unregister_shortcut(app, &current.configured) {
            // Without releasing the old hotkey we would end up with two
            // shortcuts firing the same action, so keep the old state.
            return ShortcutStatus {
                configured: current.configured.clone(),
                registered: current.registered,
                error: Some(error),
            };
        }
    }

    match register_shortcut(app, requested) {
        Ok(()) => ShortcutStatus {
            configured: requested.to_string(),
            registered: true,
            error: None,
        },
        Err(error) => {
            // Registering the new shortcut failed. Try to bring the old one
            // back so the user keeps a working hotkey.
            if had_old_registration {
                match register_shortcut(app, &current.configured) {
                    Ok(()) => ShortcutStatus {
                        configured: current.configured.clone(),
                        registered: true,
                        error: Some(format!(
                            "{error}. Kept the previous shortcut \"{}\".",
                            current.configured
                        )),
                    },
                    Err(restore_error) => ShortcutStatus {
                        configured: current.configured.clone(),
                        registered: false,
                        error: Some(format!(
                            "{error}. Could not restore the previous shortcut \"{}\": {restore_error}",
                            current.configured
                        )),
                    },
                }
            } else {
                // The previous state was "disabled" or already not registered:
                // keep the old configured value and report the failure.
                ShortcutStatus {
                    configured: current.configured.clone(),
                    registered: false,
                    error: Some(error),
                }
            }
        }
    }
}

/// Rolls the operating-system registration back to `previous` after the new
/// settings could not be written to disk.
fn rollback_registration(
    app: &AppHandle,
    previous: &ShortcutStatus,
    attempted: &ShortcutStatus,
) -> ShortcutStatus {
    let same_active = previous.registered && previous.configured == attempted.configured;
    if same_active {
        return previous.clone();
    }

    if attempted.registered && !attempted.configured.is_empty() {
        if let Err(error) = unregister_shortcut(app, &attempted.configured) {
            eprintln!("Failed to roll back shortcut registration: {error}");
        }
    }

    if previous.registered && !previous.configured.is_empty() {
        if let Err(error) = register_shortcut(app, &previous.configured) {
            return ShortcutStatus {
                configured: previous.configured.clone(),
                registered: false,
                error: Some(format!(
                    "Could not restore shortcut \"{}\" after failing to save settings: {error}",
                    previous.configured
                )),
            };
        }
    }

    previous.clone()
}

/// Applies a settings update from the frontend.
///
/// * The frontend's `searchWindowPosition` is ignored; the Rust-tracked value
///   always wins so a stale Settings panel cannot overwrite a dragged position.
/// * Shortcut failures are reported through `shortcut_status` while the other
///   settings are still saved and the command returns `Ok`.
/// * Failing to write the file returns `Err` and rolls the shortcut back.
/// * On success the new settings are broadcast to all windows via
///   `settings-changed`.
pub fn update_settings(
    app: &AppHandle,
    state: &AppState,
    incoming: AppSettings,
) -> Result<UpdateSettingsResponse, String> {
    let current = state.settings();
    let current_status = state.shortcut_status();

    let requested_shortcut = incoming.shortcut.trim().to_string();
    let next_status = apply_shortcut_change(app, &current_status, &requested_shortcut);

    // `shortcut` mirrors what is actually active, and `searchWindowPosition`
    // comes from Rust's tracked value instead of the frontend payload.
    let next_settings = AppSettings {
        shortcut: next_status.configured.clone(),
        theme: incoming.theme,
        close_behavior: incoming.close_behavior,
        search_position_mode: incoming.search_position_mode,
        search_window_position: current.search_window_position,
    };

    if let Err(error) = state.save(&next_settings) {
        // The settings on disk (and in memory) stay unchanged, so the hotkey
        // registration must be rolled back to match them.
        let rolled_back = rollback_registration(app, &current_status, &next_status);
        state.set_shortcut_status(rolled_back);
        return Err(error);
    }

    state.set_settings(next_settings.clone());
    state.set_shortcut_status(next_status.clone());

    if let Err(error) = app.emit("settings-changed", &next_settings) {
        eprintln!("Failed to broadcast settings-changed: {error}");
    }

    Ok(UpdateSettingsResponse {
        settings: next_settings,
        shortcut_status: next_status,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri_plugin_global_shortcut::{Code, Modifiers};

    #[test]
    fn parses_the_default_shortcut() {
        let parsed = parse_shortcut("Ctrl+Alt+Space")
            .expect("default shortcut should parse")
            .expect("default shortcut is not empty");

        assert_eq!(parsed.key, Code::Space);
        assert!(parsed.mods.contains(Modifiers::CONTROL));
        assert!(parsed.mods.contains(Modifiers::ALT));
        assert!(!parsed.mods.contains(Modifiers::SHIFT));
    }

    #[test]
    fn trims_whitespace_and_accepts_spaces_around_plus() {
        let parsed = parse_shortcut("  Ctrl + Shift + K  ")
            .expect("shortcut with spaces should parse")
            .expect("shortcut is not empty");

        assert_eq!(parsed.key, Code::KeyK);
        assert!(parsed.mods.contains(Modifiers::CONTROL));
        assert!(parsed.mods.contains(Modifiers::SHIFT));
        assert!(!parsed.mods.contains(Modifiers::ALT));
    }

    #[test]
    fn empty_and_whitespace_mean_disabled() {
        assert_eq!(parse_shortcut("").unwrap(), None);
        assert_eq!(parse_shortcut("   ").unwrap(), None);
    }

    #[test]
    fn rejects_unknown_keys() {
        let error = parse_shortcut("Ctrl+Alt+NotARealKey").unwrap_err();

        assert!(error.contains("Invalid shortcut"));
        assert!(error.contains("NotARealKey"));
    }

    #[test]
    fn rejects_modifiers_without_a_main_key() {
        let error = parse_shortcut("Ctrl+Alt").unwrap_err();

        assert!(error.contains("Invalid shortcut"));
    }

    #[test]
    fn rejects_shortcuts_without_modifiers() {
        let error = parse_shortcut("Space").unwrap_err();

        assert!(error.contains("modifier"));
    }

    #[test]
    fn rejects_multiple_main_keys() {
        assert!(parse_shortcut("Ctrl+A+B").is_err());
    }

    #[test]
    fn rejects_dangling_plus_signs() {
        assert!(parse_shortcut("Ctrl++Space").is_err());
        assert!(parse_shortcut("Ctrl+").is_err());
    }
}
