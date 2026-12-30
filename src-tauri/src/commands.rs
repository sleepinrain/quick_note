//! Tauri commands exposed to the frontend.
//!
//! Command names and parameter names are part of the frontend contract. Tauri
//! maps JavaScript camelCase arguments (for example `{ noteId }`) onto the
//! snake_case parameters below automatically.

use tauri::{AppHandle, State};

use crate::desktop;
use crate::settings::{AppSettings, ShortcutStatus, UpdateSettingsResponse};
use crate::shortcuts;
use crate::state::AppState;

/// Basic application metadata shown in the UI.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AppInfo {
    name: String,
    version: String,
}

/// Returns the product name and version baked into the binary.
#[tauri::command]
pub fn get_app_info() -> AppInfo {
    AppInfo {
        name: "Quick Note".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

/// Trims a tag, removes a leading `#` and lowercases it.
#[tauri::command]
pub fn normalize_tag(tag: String) -> Result<String, String> {
    let normalized = tag.trim().trim_start_matches('#').trim().to_lowercase();

    if normalized.is_empty() {
        Err("Tag cannot be empty".to_string())
    } else {
        Ok(normalized)
    }
}

/// Returns the current settings, including the Rust-tracked search position.
#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> AppSettings {
    state.settings()
}

/// Validates, persists and applies new settings.
///
/// The frontend's `searchWindowPosition` is ignored in favour of Rust's
/// tracked value. Shortcut registration failures are reported in
/// `shortcutStatus`; the command only returns `Err` when saving fails.
#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<UpdateSettingsResponse, String> {
    shortcuts::update_settings(&app, &state, settings)
}

/// Returns the configured shortcut and whether it is currently registered.
#[tauri::command]
pub fn get_shortcut_status(state: State<'_, AppState>) -> ShortcutStatus {
    state.shortcut_status()
}

/// Shows/focuses the quick search bar and asks it to focus its input.
#[tauri::command]
pub fn show_quick_search(app: AppHandle) -> Result<(), String> {
    desktop::show_quick_search(&app)
}

/// Saves the quick search position and hides the search bar.
#[tauri::command]
pub fn hide_quick_search(app: AppHandle) -> Result<(), String> {
    desktop::hide_quick_search(&app)
}

/// Hides quick search and opens the single reusable preview window for a note.
#[tauri::command]
pub fn open_note_preview(app: AppHandle, note_id: String) -> Result<(), String> {
    desktop::open_note_preview(&app, &note_id)
}

/// Brings the main window forward and asks it to edit a note.
#[tauri::command]
pub fn edit_note_in_main(app: AppHandle, note_id: String) -> Result<(), String> {
    desktop::edit_note_in_main(&app, &note_id)
}

/// Hides the reusable preview window.
#[tauri::command]
pub fn hide_note_preview(app: AppHandle) -> Result<(), String> {
    desktop::hide_note_preview(&app)
}

/// Hides quick search and opens the reusable quick note window with a blank draft.
#[tauri::command]
pub fn open_quick_note(app: AppHandle) -> Result<(), String> {
    desktop::open_quick_note(&app)
}

/// Hides the reusable quick note window.
#[tauri::command]
pub fn hide_quick_note(app: AppHandle) -> Result<(), String> {
    desktop::hide_quick_note(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_tag() {
        let result = normalize_tag(" #Work ".to_string());

        assert_eq!(result, Ok("work".to_string()));
    }

    #[test]
    fn rejects_empty_tag() {
        let result = normalize_tag(" # ".to_string());

        assert_eq!(result, Err("Tag cannot be empty".to_string()));
    }

    #[test]
    fn app_info_serializes_camel_case() {
        let info = get_app_info();
        let value = serde_json::to_value(&info).unwrap();

        assert_eq!(value["name"], "Quick Note");
        assert_eq!(value["version"], env!("CARGO_PKG_VERSION"));
    }
}
