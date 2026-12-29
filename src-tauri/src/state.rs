//! Thread-safe in-memory state shared by commands, tray handlers and window
//! events. Tauri exposes it to commands via `State<'_, AppState>`.

use std::{
    path::PathBuf,
    sync::{Mutex, MutexGuard},
};

use crate::settings::{AppSettings, ShortcutStatus, WindowPosition};

/// Locks a mutex, recovering the data if a previous holder panicked. The app
/// has no panicking critical sections, but avoiding `unwrap` here keeps one
/// poisoned lock from taking the whole desktop app down.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// State managed by Tauri (`app.state::<AppState>()`).
pub struct AppState {
    settings: Mutex<AppSettings>,
    shortcut_status: Mutex<ShortcutStatus>,
    settings_path: PathBuf,
}

impl AppState {
    /// Loads settings from disk and prepares the initial shortcut status.
    pub fn load(settings_path: PathBuf) -> Self {
        let settings = AppSettings::load(&settings_path);
        let shortcut_status = ShortcutStatus::pending(&settings);

        Self {
            settings: Mutex::new(settings),
            shortcut_status: Mutex::new(shortcut_status),
            settings_path,
        }
    }

    /// Returns a snapshot of the current settings.
    pub fn settings(&self) -> AppSettings {
        lock(&self.settings).clone()
    }

    /// Replaces the in-memory settings. Callers persist first via [`Self::save`].
    pub fn set_settings(&self, settings: AppSettings) {
        *lock(&self.settings) = settings;
    }

    /// Updates the tracked quick search position without touching the disk.
    /// The position is only written when the search window is hidden, when
    /// settings are updated, or when the app exits.
    pub fn set_search_window_position(&self, position: WindowPosition) {
        lock(&self.settings).search_window_position = Some(position);
    }

    /// Returns a snapshot of the current shortcut status.
    pub fn shortcut_status(&self) -> ShortcutStatus {
        lock(&self.shortcut_status).clone()
    }

    /// Replaces the shortcut status after a registration attempt.
    pub fn set_shortcut_status(&self, status: ShortcutStatus) {
        *lock(&self.shortcut_status) = status;
    }

    /// Writes `settings` to the configured settings file.
    pub fn save(&self, settings: &AppSettings) -> Result<(), String> {
        settings.save(&self.settings_path)
    }

    /// Writes the current in-memory settings to disk.
    pub fn persist(&self) -> Result<(), String> {
        let settings = self.settings();
        settings.save(&self.settings_path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::{CloseBehavior, SETTINGS_FILE_NAME};

    fn temp_path(test_name: &str) -> PathBuf {
        let dir = std::env::temp_dir()
            .join(format!("quick-note-state-tests-{}", std::process::id()))
            .join(test_name);
        let _ = std::fs::remove_dir_all(&dir);
        dir.join(SETTINGS_FILE_NAME)
    }

    #[test]
    fn loads_defaults_when_no_settings_file_exists() {
        let path = temp_path("missing");
        let state = AppState::load(path.clone());

        assert_eq!(state.settings(), AppSettings::default());
        assert_eq!(state.shortcut_status().configured, "Ctrl+Alt+Space");
        assert!(!state.shortcut_status().registered);
        assert_eq!(state.shortcut_status().error, None);

        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn tracked_position_stays_in_memory_until_persist_is_called() {
        let path = temp_path("tracking");
        let state = AppState::load(path.clone());

        state.set_search_window_position(WindowPosition::new(420, 260));

        // Nothing is written while the window is being dragged.
        assert!(!path.exists());
        assert_eq!(
            state.settings().search_window_position,
            Some(WindowPosition::new(420, 260))
        );

        state.persist().unwrap();

        let reloaded = AppSettings::load(&path);
        assert_eq!(
            reloaded.search_window_position,
            Some(WindowPosition::new(420, 260))
        );

        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn set_settings_and_persist_round_trip() {
        let path = temp_path("set-settings");
        let state = AppState::load(path.clone());
        let mut next = state.settings();
        next.close_behavior = CloseBehavior::Quit;
        next.shortcut = "Ctrl+Shift+K".to_string();

        state.save(&next).unwrap();
        state.set_settings(next.clone());

        assert_eq!(state.settings(), next);
        assert_eq!(AppSettings::load(&path), next);

        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
}
