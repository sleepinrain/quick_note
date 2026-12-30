//! Quick Note desktop backend.
//!
//! `lib.rs` wires plugins, managed state, the tray icon, the global shortcut
//! and window events together. The behaviour itself lives in small modules:
//!
//! * [`settings`] – settings model and `settings.json` persistence
//! * [`state`] – thread-safe in-memory state shared by all callbacks
//! * [`shortcuts`] – global shortcut validation, registration and recovery
//! * [`desktop`] – window commands, positioning and close-to-tray behaviour
//! * [`tray`] – tray icon and menu
//! * [`commands`] – the `#[tauri::command]` functions called from the frontend

mod commands;
mod desktop;
mod settings;
mod shortcuts;
mod state;
mod tray;

use tauri::Manager;
use tauri_plugin_global_shortcut::ShortcutState;

use crate::settings::SETTINGS_FILE_NAME;
use crate::state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                // A single handler covers every shortcut we register. Only one
                // shortcut is active at a time; swapping it is handled in
                // `shortcuts::apply_shortcut_change`.
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        if let Err(error) = desktop::show_quick_search(app) {
                            eprintln!("Global shortcut could not open quick search: {error}");
                        }
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::normalize_tag,
            commands::get_settings,
            commands::update_settings,
            commands::get_shortcut_status,
            commands::show_quick_search,
            commands::hide_quick_search,
            commands::open_note_preview,
            commands::edit_note_in_main,
            commands::hide_note_preview,
            commands::open_quick_note,
            commands::hide_quick_note,
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            // Settings live in the app config directory, e.g.
            // %APPDATA%\com.sleepinrain.quicknote\settings.json on Windows.
            // If it cannot be resolved, keep running with an in-memory config
            // in the temp directory rather than refusing to start.
            let config_dir = handle.path().app_config_dir().unwrap_or_else(|error| {
                eprintln!("Could not resolve the app config directory: {error}");
                std::env::temp_dir().join("com.sleepinrain.quicknote")
            });
            let state = AppState::load(config_dir.join(SETTINGS_FILE_NAME));

            // Manage the state before registering the shortcut so frontend
            // commands that run while the webviews are still loading can always
            // read settings/status. While registration is in flight they see
            // the pending status (registered=false, error=None); the frontend
            // retries until it settles.
            app.manage(state);
            let state = app.state::<AppState>();

            // Register the persisted shortcut. A missing/conflicting hotkey is
            // recorded in AppState and never prevents the app from starting.
            shortcuts::register_startup_shortcut(&handle, &state);

            // Likewise, a tray failure is logged and the app keeps working;
            // the global shortcut and main window remain usable.
            if let Err(error) = tray::setup(&handle) {
                eprintln!("Failed to create the system tray icon: {error}");
            }

            Ok(())
        })
        .on_window_event(desktop::handle_window_event);

    // Log a startup failure instead of panicking (for example if the global
    // shortcut plugin cannot initialize). There is nothing to run without an
    // application instance, so exit with a non-zero status.
    let app = match builder.build(tauri::generate_context!()) {
        Ok(app) => app,
        Err(error) => {
            eprintln!("Failed to start Quick Note: {error}");
            std::process::exit(1);
        }
    };

    app.run(|app_handle, event| match event {
        // Save the latest search window position on every exit path, including
        // the tray "Quit" item and CloseBehavior::Quit.
        tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit => {
            desktop::persist_state(app_handle);
        }
        _ => {}
    });
}
