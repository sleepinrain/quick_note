//! Application settings model and disk persistence.
//!
//! [`AppSettings`] is the single source of truth shared with the frontend. Its
//! JSON representation uses camelCase field names so it can be handed to the
//! webview as-is. Everything in this module is plain Rust (no Tauri runtime),
//! which keeps it easy to unit test.

use std::{fs, path::Path};

use serde::{Deserialize, Serialize};

/// Name of the file stored inside Tauri's app config directory.
pub const SETTINGS_FILE_NAME: &str = "settings.json";

/// Default global shortcut. An empty shortcut string disables the hotkey.
pub const DEFAULT_SHORTCUT: &str = "Ctrl+Alt+Space";

/// Theme selected in Settings.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ThemePreference {
    #[default]
    System,
    Light,
    Dark,
}

/// What closing the main window does.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CloseBehavior {
    /// Hide the main window and keep the app running in the tray.
    #[default]
    Tray,
    /// Quit the whole application, including hidden windows.
    Quit,
}

/// How the quick search window is positioned when it is shown.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SearchPositionMode {
    /// Center on the active monitor every time.
    #[default]
    Center,
    /// Restore the last known position, clamped to a visible monitor.
    Remembered,
}

/// Window position in physical pixels, matching Tauri's window coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct WindowPosition {
    pub x: i32,
    pub y: i32,
}

impl WindowPosition {
    pub const fn new(x: i32, y: i32) -> Self {
        Self { x, y }
    }
}

/// User-configurable settings persisted to `settings.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    /// Global shortcut string, or an empty string when disabled.
    pub shortcut: String,
    pub theme: ThemePreference,
    pub close_behavior: CloseBehavior,
    pub search_position_mode: SearchPositionMode,
    /// Last known quick search position (physical pixels). Tracked by Rust and
    /// ignored when the frontend sends it back in `update_settings`.
    pub search_window_position: Option<WindowPosition>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            shortcut: DEFAULT_SHORTCUT.to_string(),
            theme: ThemePreference::System,
            close_behavior: CloseBehavior::Tray,
            search_position_mode: SearchPositionMode::Center,
            search_window_position: None,
        }
    }
}

impl AppSettings {
    /// Reads settings from `path`.
    ///
    /// A missing file, unreadable file or invalid JSON is not an error: the
    /// defaults are returned so the application can always start. Missing
    /// individual fields also fall back to their defaults through serde.
    pub fn load(path: &Path) -> Self {
        let Ok(contents) = fs::read_to_string(path) else {
            return Self::default();
        };

        match serde_json::from_str::<Self>(&contents) {
            Ok(mut settings) => {
                settings.normalize();
                settings
            }
            Err(error) => {
                eprintln!("Ignoring invalid settings file {}: {error}", path.display());
                Self::default()
            }
        }
    }

    /// Trims the shortcut and turns whitespace into the "disabled" value.
    pub fn normalize(&mut self) {
        self.shortcut = self.shortcut.trim().to_string();
    }

    /// Persists the settings as pretty-printed JSON, creating the parent
    /// directory when needed.
    pub fn save(&self, path: &Path) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|error| {
                format!(
                    "Failed to create settings directory {}: {error}",
                    parent.display()
                )
            })?;
        }

        let json = serde_json::to_string_pretty(self)
            .map_err(|error| format!("Failed to serialize settings: {error}"))?;

        fs::write(path, json)
            .map_err(|error| format!("Failed to write settings to {}: {error}", path.display()))
    }
}

/// Result of trying to register the configured global shortcut.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutStatus {
    /// Shortcut currently in effect. Always equals `AppSettings::shortcut`.
    pub configured: String,
    /// Whether `configured` is actually registered with the operating system.
    pub registered: bool,
    /// Human readable reason when registration failed.
    pub error: Option<String>,
}

impl ShortcutStatus {
    /// State right after loading settings, before registration has run.
    pub fn pending(settings: &AppSettings) -> Self {
        Self {
            configured: settings.shortcut.clone(),
            registered: false,
            error: None,
        }
    }
}

/// Response returned by the `update_settings` command.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettingsResponse {
    pub settings: AppSettings,
    pub shortcut_status: ShortcutStatus,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_settings_dir(test_name: &str) -> std::path::PathBuf {
        std::env::temp_dir()
            .join(format!("quick-note-tests-{}", std::process::id()))
            .join(test_name)
    }

    #[test]
    fn defaults_match_the_contract() {
        let settings = AppSettings::default();

        assert_eq!(settings.shortcut, "Ctrl+Alt+Space");
        assert_eq!(settings.theme, ThemePreference::System);
        assert_eq!(settings.close_behavior, CloseBehavior::Tray);
        assert_eq!(settings.search_position_mode, SearchPositionMode::Center);
        assert_eq!(settings.search_window_position, None);
    }

    #[test]
    fn serializes_with_camel_case_fields_and_string_enums() {
        let settings = AppSettings {
            shortcut: "Ctrl+Shift+K".to_string(),
            theme: ThemePreference::Dark,
            close_behavior: CloseBehavior::Quit,
            search_position_mode: SearchPositionMode::Remembered,
            search_window_position: Some(WindowPosition::new(120, 80)),
        };

        let value = serde_json::to_value(&settings).unwrap();

        assert_eq!(value["shortcut"], "Ctrl+Shift+K");
        assert_eq!(value["theme"], "dark");
        assert_eq!(value["closeBehavior"], "quit");
        assert_eq!(value["searchPositionMode"], "remembered");
        assert_eq!(value["searchWindowPosition"]["x"], 120);
        assert_eq!(value["searchWindowPosition"]["y"], 80);
        assert!(value.get("close_behavior").is_none());
        assert!(value.get("searchWindowPosition").is_some());
    }

    #[test]
    fn update_response_serializes_camel_case_shortcut_status() {
        let response = UpdateSettingsResponse {
            settings: AppSettings::default(),
            shortcut_status: ShortcutStatus {
                configured: "Ctrl+Alt+Space".to_string(),
                registered: true,
                error: None,
            },
        };

        let value = serde_json::to_value(&response).unwrap();

        assert!(value.get("shortcutStatus").is_some());
        assert!(value.get("shortcut_status").is_none());
        assert_eq!(value["shortcutStatus"]["configured"], "Ctrl+Alt+Space");
        assert_eq!(value["shortcutStatus"]["registered"], true);
        assert!(value["shortcutStatus"]["error"].is_null());
        assert_eq!(value["settings"]["shortcut"], "Ctrl+Alt+Space");
        assert_eq!(value["settings"]["closeBehavior"], "tray");
    }

    #[test]
    fn deserializes_a_complete_payload() {
        let json = r#"{
            "shortcut": "Ctrl+Shift+K",
            "theme": "light",
            "closeBehavior": "quit",
            "searchPositionMode": "remembered",
            "searchWindowPosition": { "x": -40, "y": 200 }
        }"#;

        let settings: AppSettings = serde_json::from_str(json).unwrap();

        assert_eq!(settings.shortcut, "Ctrl+Shift+K");
        assert_eq!(settings.theme, ThemePreference::Light);
        assert_eq!(settings.close_behavior, CloseBehavior::Quit);
        assert_eq!(
            settings.search_position_mode,
            SearchPositionMode::Remembered
        );
        assert_eq!(
            settings.search_window_position,
            Some(WindowPosition::new(-40, 200))
        );
    }

    #[test]
    fn missing_fields_fall_back_to_defaults_individually() {
        let settings: AppSettings = serde_json::from_str(r#"{ "theme": "dark" }"#).unwrap();

        assert_eq!(settings.theme, ThemePreference::Dark);
        assert_eq!(settings.shortcut, DEFAULT_SHORTCUT);
        assert_eq!(settings.close_behavior, CloseBehavior::Tray);
        assert_eq!(settings.search_position_mode, SearchPositionMode::Center);
        assert_eq!(settings.search_window_position, None);
    }

    #[test]
    fn rejects_unknown_enum_values_and_invalid_json() {
        let invalid_theme: Result<AppSettings, _> = serde_json::from_str(r#"{ "theme": "neon" }"#);
        assert!(invalid_theme.is_err());

        let invalid_json: Result<AppSettings, _> = serde_json::from_str("{ not json");
        assert!(invalid_json.is_err());
    }

    #[test]
    fn missing_file_loads_defaults() {
        let dir = temp_settings_dir("missing-file");
        let _ = fs::remove_dir_all(&dir);
        let path = dir.join(SETTINGS_FILE_NAME);

        let settings = AppSettings::load(&path);

        assert_eq!(settings, AppSettings::default());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn corrupt_file_loads_defaults() {
        let dir = temp_settings_dir("corrupt-file");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join(SETTINGS_FILE_NAME);
        fs::write(&path, "{ this is not valid json").unwrap();

        let settings = AppSettings::load(&path);
        let _ = fs::remove_dir_all(&dir);

        assert_eq!(settings, AppSettings::default());
    }

    #[test]
    fn save_and_load_round_trip() {
        let dir = temp_settings_dir("round-trip");
        let _ = fs::remove_dir_all(&dir);
        let path = dir.join(SETTINGS_FILE_NAME);
        let settings = AppSettings {
            shortcut: "  Ctrl+Shift+Space  ".to_string(),
            theme: ThemePreference::Light,
            close_behavior: CloseBehavior::Quit,
            search_position_mode: SearchPositionMode::Remembered,
            search_window_position: Some(WindowPosition::new(300, 180)),
        };

        settings.save(&path).unwrap();
        let loaded = AppSettings::load(&path);
        let _ = fs::remove_dir_all(&dir);

        assert_eq!(loaded.shortcut, "Ctrl+Shift+Space");
        assert_eq!(loaded.theme, ThemePreference::Light);
        assert_eq!(loaded.close_behavior, CloseBehavior::Quit);
        assert_eq!(loaded.search_position_mode, SearchPositionMode::Remembered);
        assert_eq!(
            loaded.search_window_position,
            Some(WindowPosition::new(300, 180))
        );
    }

    #[test]
    fn save_reports_errors_for_unwritable_locations() {
        // A directory path cannot be overwritten with a file. This exercises
        // the error branch without relying on OS-specific permissions.
        let dir = temp_settings_dir("unwritable");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join(SETTINGS_FILE_NAME)).unwrap();

        let result = AppSettings::default().save(&dir.join(SETTINGS_FILE_NAME));
        let _ = fs::remove_dir_all(&dir);

        assert!(result.is_err());
    }
}
